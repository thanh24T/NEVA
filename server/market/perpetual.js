const { WebSocket } = require("ws");
const contractId = /^[A-Z0-9][A-Za-z0-9._-]*$/;
const intervals = ["1m", "30m", "2h", "1d", "1d"];
function bar(x) {
  return {
    t: new Date(x.t).toISOString(),
    o: +x.o,
    h: +x.h,
    l: +x.l,
    c: +x.c,
    v: +x.v,
  };
}
async function candles(id, r) {
  if (!contractId.test(id) || !intervals[r])
    throw Error("Unsupported contract");
  const endTime = Date.now();
  const response = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      type: "candleSnapshot",
      req: {
        coin: "xyz:" + id,
        interval: intervals[r],
        endTime,
        startTime: endTime - [1, 7, 31, 93, 366][r] * 86400000,
      },
    }),
  });
  if (!response.ok) throw Error("XYZ candles " + response.status);
  const data = (await response.json()).map(bar);
  if (!data.length) throw Error("Empty candles");
  return data;
}
function ingestPerp(quotes, { channel, data }, now = Date.now()) {
  if (channel === "trades" && Array.isArray(data)) {
    for (const trade of data) {
      const id = trade.coin?.startsWith("xyz:") && trade.coin.slice(4);
      if (
        !id ||
        !Object.hasOwn(quotes, id) ||
        !(+trade.px > 0) ||
        !Number.isFinite(trade.time)
      )
        continue;
      const q = quotes[id];
      if (trade.time < (q.lastTime || 0)) continue;
      q.last = +trade.px;
      q.lastTime = trade.time;
    }
    return;
  }
  const coin = data?.coin || data?.s;
  if (typeof coin !== "string" || !coin.startsWith("xyz:")) return;
  const id = coin.slice(4);
  if (!contractId.test(id)) return;
  const q = (quotes[id] ??= { perp: true });
  if (channel === "activeAssetCtx") {
    const c = data.ctx;
    if (!(c.markPx > 0 && c.prevDayPx > 0 && c.oraclePx > 0)) return;
    Object.assign(q, {
      p: +c.markPx,
      prev: +c.prevDayPx,
      change: (c.markPx / c.prevDayPx - 1) * 100,
      funding: +c.funding,
      oracle: +c.oraclePx,
      oi: +c.openInterest,
      time: new Date(now).toISOString(),
    });
  } else if (channel === "bbo" && !(Date.parse(q.quoteTime) > data.time)) {
    const levels = data.bbo.map((l) => ({ price: +l?.px, size: +l?.sz }));
    const [bid, ask] = levels.map((l) => l.price);
    if (!(bid > 0 && ask >= bid && levels.every((l) => l.size > 0))) {
      delete q.bid;
      delete q.ask;
      delete q.book;
      q.quoteTime = new Date(data.time).toISOString();
      return;
    }
    // Only the inside prices are authoritative on this channel.
    q.bid = bid;
    q.ask = ask;
    q.quoteTime = new Date(data.time).toISOString();
    q.book = levels.map((top, i) => [
      top,
      ...(q.book?.[i] || [])
        .filter((l) => (i ? l.price > top.price : l.price < top.price))
        .slice(0, 5),
    ]);
  } else if (channel === "l2Book" && !(q.bookTime > data.time)) {
    q.bookTime = data.time;
    const newer = Date.parse(q.quoteTime) > data.time;
    const inside = newer && q.book?.map((side) => side[0]);
    if (newer && !inside) return;
    const time = Date.parse(q.quoteTime);
    const [bid, ask] = data.levels.map((row) => Number(row[0]?.px) || 0);
    Object.assign(q, {
      bid,
      ask,
      book: data.levels.map((side) =>
        side
          .slice(0, 6)
          .map(({ px, sz }) => ({ price: +px, size: +sz }))
          .filter((level) => level.price > 0 && level.size > 0),
      ),
      quoteTime: new Date(data.time).toISOString(),
    });
    if (inside)
      ingestPerp(quotes, {
        channel: "bbo",
        data: {
          coin,
          time,
          bbo: inside.map((l) => ({ px: l.price, sz: l.size })),
        },
      });
  } else if (
    channel === "candle" &&
    data.i === "1m" &&
    !(Date.parse(q.candle?.t) > data.t)
  ) {
    q.candle = bar(data);
  }
}
// Metadata defines membership. Market packets can update existing members only.
function activeUniverse(payload) {
  const [meta, contexts] = payload;
  if (
    !Array.isArray(meta?.universe) ||
    !Array.isArray(contexts) ||
    contexts.length !== meta.universe.length
  )
    throw Error("Invalid XYZ universe");
  const active = new Map();
  meta.universe.forEach((asset, index) => {
    if (asset.isDelisted || !asset.name.startsWith("xyz:")) return;
    const id = asset.name.slice(4);
    if (contractId.test(id)) active.set(id, contexts[index]);
  });
  return active;
}
function startPerps(onTick) {
  const quotes = Object.create(null);
  let viewers = [],
    held = [],
    subscribed = new Set();
  let notify;
  let ws,
    retry,
    refreshTimer,
    stopped = false,
    lastSync = 0,
    backoff = 1000;
  function syncSubscriptions() {
    if (ws?.readyState !== WebSocket.OPEN) return;
    const wanted = new Set(
      [...viewers, ...held].filter((id) => Object.hasOwn(quotes, id)),
    );
    function change(id, method) {
      for (const type of [
        "activeAssetCtx",
        "l2Book",
        "candle",
        "trades",
        "bbo",
      ]) {
        ws.send(
          JSON.stringify({
            method,
            subscription: {
              type,
              coin: "xyz:" + id,
              ...(type === "candle" ? { interval: "1m" } : {}),
            },
          }),
        );
      }
    }
    for (const id of subscribed) if (!wanted.has(id)) change(id, "unsubscribe");
    for (const id of wanted) if (!subscribed.has(id)) change(id, "subscribe");
    subscribed = wanted;
  }
  async function refresh() {
    const started = Date.now();
    try {
      const response = await fetch("https://api.hyperliquid.xyz/info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "metaAndAssetCtxs", dex: "xyz" }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw Error("XYZ metadata HTTP " + response.status);
      const active = activeUniverse(await response.json());
      if (stopped) return;
      for (const id of Object.keys(quotes))
        if (!active.has(id)) delete quotes[id];
      for (const [id, ctx] of active) {
        const q = (quotes[id] ??= { perp: true });
        if (ctx && !(Date.parse(q.time) >= started))
          ingestPerp(
            quotes,
            { channel: "activeAssetCtx", data: { coin: "xyz:" + id, ctx } },
            started,
          );
      }
      lastSync = started;
      syncSubscriptions();
    } catch (error) {
      if (!stopped) console.warn("XYZ catalog:", error.message);
    }
    if (!stopped)
      refreshTimer = setTimeout(
        refresh,
        Date.now() - lastSync < 60000 ? 60000 : 10000,
      );
  }
  function connect() {
    ws = new WebSocket("wss://api.hyperliquid.xyz/ws", {
      handshakeTimeout: 10000,
    });
    let received = Date.now();
    const heartbeat = setInterval(() => {
      if (Date.now() - received > 55000) ws.terminate();
      else if (ws.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ method: "ping" }));
    }, 25000);
    ws.on("open", syncSubscriptions);
    ws.on("message", (raw) => {
      try {
        const packet = JSON.parse(raw);
        received = Date.now();
        backoff = 1000;
        const coin =
          packet.data?.coin || packet.data?.s || packet.data?.[0]?.coin;
        if (typeof coin === "string" && subscribed.has(coin.slice(4))) {
          ingestPerp(quotes, packet);
          onTick?.(coin.slice(4), quotes[coin.slice(4)]);
          notify?.(coin.slice(4));
        }
        if (packet.channel === "error")
          console.warn(
            "XYZ rejected subscription:",
            String(packet.data).slice(0, 160),
          );
      } catch {
        ws.terminate();
      }
    });
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearInterval(heartbeat);
      for (const id of subscribed)
        if (quotes[id]) {
          delete quotes[id].quoteTime;
          delete quotes[id].book;
          delete quotes[id].bookTime;
          delete quotes[id].bid;
          delete quotes[id].ask;
        }
      subscribed.clear();
      if (!stopped) {
        retry = setTimeout(connect, backoff);
        backoff = Math.min(30000, backoff * 2);
      }
    });
  }
  refresh();
  connect();
  return {
    onQuote(fn) {
      notify = fn;
    },
    current: () => quotes,
    ready: () => Date.now() - lastSync < 180000,
    setViewers(ids) {
      viewers = ids;
      syncSubscriptions();
    },
    setPositions(ids) {
      held = ids;
      syncSubscriptions();
    },
    close() {
      stopped = true;
      clearTimeout(refreshTimer);
      clearTimeout(retry);
      ws.terminate();
    },
  };
}
module.exports = { startPerps, candles, ingestPerp, activeUniverse };
