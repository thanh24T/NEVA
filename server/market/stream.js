const { WebSocket, WebSocketServer } = require("ws");
const { stocks } = require("../../shared/instruments");
const { supported, validTicker } = require("./asset-catalog");
const symbols = stocks.map((s) => s.id);
// Basic rejected 16 trades + 16 quotes + 16 dailyBars (405).
// Keep every trade symbol. ETF quotes and session bars come from snapshots.
const quoteSymbols = symbols.slice(0, 12);
const endpoint = "wss://stream.data.alpaca.markets/v2/iex";

// Keep the entire intrasecond high, low and size when reducing ticks for the UI.
function ingest(state, event) {
  const { T, S, p, s, t } = event;
  if (!validTicker.test(S) || !Number.isFinite(Date.parse(t))) return;
  const q = (state.quotes[S] ??= {});
  if (T === "q") {
    if (q.quoteTime && Date.parse(t) < Date.parse(q.quoteTime)) return;
    Object.assign(q, {
      bid: event.bp,
      ask: event.ap,
      bidSize: event.bs,
      askSize: event.as,
      quoteTime: t,
    });
  } else if (T === "d") {
    q.session = { o: event.o, h: event.h, l: event.l, v: event.v };
  } else if (T === "t" && p > 0 && s > 0) {
    if (q.time && Date.parse(t) < Date.parse(q.time)) return;
    Object.assign(q, { p, time: t });
    if (q.prev) q.change = (p / q.prev - 1) * 100;
    if (q.session) {
      q.session.h = Math.max(q.session.h, p);
      q.session.l = Math.min(q.session.l, p);
    }
    const minute = t.slice(0, 16);
    const bucket = (state.ticks[S] ??= {});
    const b = (bucket[minute] ??= { t, o: p, h: p, l: p, c: p, v: 0 });
    b.c = p;
    b.h = Math.max(b.h, p);
    b.l = Math.min(b.l, p);
    b.v += s;
  }
}
function attachStream(server, load, url = endpoint, authorize, perps) {
  const wss = new WebSocketServer({
    server,
    path: "/stream",
    ...(authorize
      ? {
          verifyClient: async ({ req }, done) => {
            let valid = false;
            try {
              valid = await authorize(
                req.headers["sec-websocket-protocol"]?.split(",")[1]?.trim(),
              );
            } catch {}
            done(!!valid, 401);
          },
          handleProtocols: () => "neva",
        }
      : {}),
    maxPayload: 1024,
    perMessageDeflate: false,
  });
  const state = { quotes: {}, ticks: {}, status: "connecting", generation: 0 };
  let socket,
    timer,
    retry,
    delay = 1000,
    lastRx,
    subscribed = false,
    refreshing = false,
    nextRefresh = 0;
  function send(client, body) {
    if (client.readyState === 1 && client.bufferedAmount < 256000)
      client.send(body);
  }
  let updated = 0;
  // Coalesce bursts for the focused contract without resending the entire catalog.
  const dirty = new Set();
  let flush;
  perps?.onQuote?.((id) => {
    dirty.add(id);
    if (flush) return;
    flush = setTimeout(() => {
      flush = null;
      for (const client of wss.clients) {
        const key = client.perpFocus;
        if (!client.fastQuotes || !dirty.has(key)) continue;
        const quote = perps.current()[key];
        if (quote && (!authorize || client.authorizedUntil > Date.now()))
          send(client, JSON.stringify({ type: "perp", id: key, quote }));
      }
      dirty.clear();
    }, 180);
  });
  let acknowledged = { trades: [], quotes: [] },
    awaiting = false,
    authenticated = false;
  function requested() {
    return [
      ...new Set([
        ...symbols,
        ...Array.from(wss.clients, (c) => c.focus).filter(Boolean),
      ]),
    ];
  }
  function sync() {
    if (!authenticated || awaiting || socket?.readyState !== 1) return;
    const trades = requested().slice(0, 30);
    const desired = {
      trades,
      quotes: quoteSymbols.slice(0, 30 - trades.length),
    };
    for (const action of ["unsubscribe", "subscribe"]) {
      const change = {};
      for (const channel of ["trades", "quotes"]) {
        const [from, to] =
          action === "subscribe"
            ? [desired, acknowledged]
            : [acknowledged, desired];
        const diff = from[channel].filter((s) => !to[channel].includes(s));
        if (diff.length) change[channel] = diff;
      }
      if (Object.keys(change).length) {
        awaiting = true;
        socket.send(JSON.stringify({ action, ...change }));
        return;
      }
    }
  }
  wss.current = () => ({
    ...state,
    updated,
    perps: perps?.current(),
    xyzReady: perps?.ready(),
  });
  function updatePerpViewers() {
    perps?.setViewers(
      Array.from(wss.clients, (c) => c.perpFocus).filter(Boolean),
    );
  }
  function publish() {
    updated = Date.now();
    for (const client of wss.clients) {
      if (authorize && client.authorizedUntil <= updated) client.close(4001);
      else {
        if (authorize && !client.checking) {
          client.checking = true;
          Promise.resolve()
            .then(() => authorize(client.session))
            .then((valid) => {
              if (valid) client.authorizedUntil = Date.now() + 5000;
              else client.close(4001);
            })
            .catch(() => client.close(1011))
            .finally(() => {
              client.checking = false;
            });
        }
        const ids = client.focus ? [...symbols, client.focus] : symbols;
        const select = (obj) =>
          Object.fromEntries(
            ids.filter((id) => obj[id]).map((id) => [id, obj[id]]),
          );
        send(
          client,
          JSON.stringify({
            ...wss.current(),
            quotes: select(state.quotes),
            ticks: select(state.ticks),
            focus: client.focus,
            streaming: acknowledged.trades.includes(client.focus),
          }),
        );
      }
    }
    state.ticks = {};
  }
  async function snapshot(ws) {
    if (refreshing) return;
    refreshing = true;
    try {
      const ids = requested(),
        fresh = {};
      nextRefresh = Date.now() + 60000;
      for (let i = 0; i < ids.length; i += 100)
        Object.assign(fresh, await load("quotes", ids.slice(i, i + 100)));
      if (socket !== ws) return;
      for (const [id, q] of Object.entries(fresh)) {
        if (!requested().includes(id)) continue;
        const old = state.quotes[id] || {};
        const current =
          Date.parse(old.time) >= Date.parse(q.time)
            ? { p: old.p, time: old.time }
            : {};
        const merged = { ...old, ...q, ...current };
        if (
          old.quoteTime &&
          (!q.quoteTime || Date.parse(old.quoteTime) > Date.parse(q.quoteTime))
        ) {
          Object.assign(merged, {
            bid: old.bid,
            ask: old.ask,
            quoteTime: old.quoteTime,
          });
        }
        merged.change =
          merged.prev > 0 ? (merged.p / merged.prev - 1) * 100 : null;
        state.quotes[id] = merged;
      }
    } catch {
      nextRefresh = Date.now() + 10000;
    } finally {
      refreshing = false;
    }
  }
  function connect() {
    if (!wss.clients.size) return;
    const key = process.env.APCA_API_KEY_ID,
      secret = process.env.APCA_API_SECRET_KEY;
    if (!key || !secret) {
      state.status = "missing_keys";
      publish();
      return;
    }
    state.status = "connecting";
    authenticated = false;
    awaiting = false;
    acknowledged = { trades: [], quotes: [] };
    lastRx = Date.now();
    subscribed = false;
    const ws = (socket = new WebSocket(url, { handshakeTimeout: 10000 }));
    ws.on("error", () => ws.terminate());
    ws.on("ping", () => {
      lastRx = Date.now();
    });
    ws.on("pong", () => {
      lastRx = Date.now();
    });
    ws.on("message", (raw) => {
      if (socket !== ws) return;
      lastRx = Date.now();
      try {
        for (const e of JSON.parse(raw.toString())) {
          if (e.T === "success" && e.msg === "connected")
            ws.send(JSON.stringify({ action: "auth", key, secret }));
          else if (e.T === "success" && e.msg === "authenticated") {
            authenticated = true;
            sync();
          } else if (e.T === "subscription") {
            acknowledged = { trades: e.trades || [], quotes: e.quotes || [] };
            awaiting = false;
            sync();
            if (subscribed) continue;
            subscribed = true;
            state.generation++;
            delay = 1000;
            nextRefresh = 0;
            snapshot(ws);
          } else if (e.T === "error") {
            console.warn("IEX subscription error", Number(e.code));
            state.status = "rejected";
            delay = 30000;
            ws.terminate();
            return;
          } else if (subscribed) ingest(state, e);
        }
      } catch {
        ws.terminate();
      }
    });
    ws.on("close", () => {
      if (socket !== ws) return;
      socket = null;
      subscribed = false;
      if (state.status !== "rejected") state.status = "offline";
      publish();
      if (wss.clients.size) {
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      }
    });
  }
  wss.on("connection", (client, req) => {
    client.authorizedUntil = Date.now() + 5000;
    client.session = req.headers["sec-websocket-protocol"]
      ?.split(",")[1]
      ?.trim();
    client.on("error", () => client.terminate());
    function refocus() {
      const ids = new Set(requested());
      for (const id of Object.keys(state.quotes))
        if (!ids.has(id)) delete state.quotes[id];
      sync();
    }
    client.on("message", async (raw) => {
      try {
        const { focus, perpFocus, fastQuotes } = JSON.parse(raw);
        client.fastQuotes = fastQuotes === true;
        if (typeof perpFocus === "string" || perpFocus === null) {
          client.perpFocus = perpFocus;
          updatePerpViewers();
        }
        if (
          focus !== null &&
          (typeof focus !== "string" || !validTicker.test(focus))
        )
          return;
        client.pending = focus;
        if (focus && !(await supported(focus))) return;
        if (client.readyState !== 1 || client.pending !== focus) return;
        client.focus = focus;
        if (focus && !state.quotes[focus]) nextRefresh = 0;
        refocus();
      } catch {
        /* Client can retry selection after a directory outage. */
      }
    });
    if (wss.clients.size === 1) {
      connect();
      timer = setInterval(() => {
        if (socket && Date.now() - lastRx > 20000) socket.terminate();
        else if (socket?.readyState === 1 && Date.now() - lastRx > 8000)
          socket.ping();
        if (subscribed) {
          if (Date.now() > nextRefresh) snapshot(socket);
          state.status = Object.values(state.quotes).some((q) => q.p > 0)
            ? "online"
            : "loading";
        }
        publish();
      }, 1000);
    }
    send(
      client,
      JSON.stringify({
        ...wss.current(),
        quotes: Object.fromEntries(
          symbols
            .filter((s) => state.quotes[s])
            .map((s) => [s, state.quotes[s]]),
        ),
        ticks: {},
      }),
    );
    client.on("close", () => {
      updatePerpViewers();
      if (wss.clients.size) {
        refocus();
        return;
      }
      clearInterval(timer);
      clearTimeout(retry);
      const old = socket;
      socket = null;
      old?.terminate();
      subscribed = false;
      state.status = "connecting";
      state.ticks = {};
      state.quotes = {};
    });
  });
  return wss;
}
module.exports = { attachStream, ingest };
