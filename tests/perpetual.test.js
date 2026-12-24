const test = require("node:test");
const assert = require("node:assert/strict");
const { ingestPerp } = require("../server/market/perpetual");
const { activeUniverse } = require("../server/market/perpetual");
test("XYZ aligns contexts with active contracts by universe index", () => {
  const active = activeUniverse([
    {
      universe: [
        { name: "xyz:OLD", isDelisted: true },
        { name: "xyz:XYZ100" },
        { name: "other:XYZ100" },
      ],
    },
    [{ markPx: "1" }, { markPx: "2" }, { markPx: "3" }],
  ]);
  assert.deepEqual([...active], [["XYZ100", { markPx: "2" }]]);
  assert.throws(() =>
    activeUniverse([{ universe: [{ name: "xyz:MSFT" }] }, []]),
  );
});
const {
  freshPerp,
  execution,
  trade,
  liquidation,
  settle,
} = require("../shared/trading");
const { perpBars } = require("../shared/candles");
const initial = { cash: 100000, positions: {}, history: [] };
test("BBO updates the inside quote, late depth cannot overwrite it, trades update the chart independently of mark", () => {
  const qs = quote(100, 10000);
  const coin = "xyz:META",
    q = qs.META;
  ingestPerp(qs, {
    channel: "bbo",
    data: {
      coin,
      time: 12000,
      bbo: [
        { px: "101", sz: 2 },
        { px: "102", sz: 3 },
      ],
    },
  });
  ingestPerp(qs, {
    channel: "l2Book",
    data: {
      coin,
      time: 11000,
      levels: [
        [{ px: 99, sz: 5 }],
        [
          { px: 100, sz: 2 },
          { px: 103, sz: 1 },
        ],
      ],
    },
  });
  assert.equal(q.bid, 101);
  assert.equal(q.ask, 102);
  assert.deepEqual(
    q.book[1].map((x) => x.price),
    [102, 103],
  );
  ingestPerp(qs, {
    channel: "trades",
    data: [
      { coin, time: 13000, px: "101.5" },
      { coin, time: 11000, px: "99" },
    ],
  });
  assert.equal(q.last, 101.5);
  assert.equal(q.p, 100);
  const { livePerpBars } = require("../shared/candles");
  const first = [
    { t: new Date(0).toISOString(), o: 100, h: 101, l: 99, c: 100, v: 7 },
  ];
  const next = livePerpBars(first, 0, q);
  assert.equal(next[0].c, 101.5);
  assert.equal(next[0].h, 101.5);
  assert.equal(next[0].v, 7);
  assert.equal(livePerpBars(next, 0, q), next);
});
function quote(p, now) {
  const quotes = {};
  ingestPerp(
    quotes,
    {
      channel: "activeAssetCtx",
      data: {
        coin: "xyz:META",
        ctx: {
          markPx: p,
          oraclePx: p,
          prevDayPx: 99,
          openInterest: 123,
          funding: "0.001",
        },
      },
    },
    now,
  );
  ingestPerp(quotes, {
    channel: "l2Book",
    data: {
      coin: "xyz:META",
      time: now,
      levels: [[{ px: p - 0.1, sz: "15.2" }], [{ px: p + 0.1, sz: "8" }]],
    },
  });
  return quotes;
}
test("Mark, ask and bid are distinct and old books expire", () => {
  const q = quote(100, 10000).META;
  assert.deepEqual(q.book, [
    [{ price: 99.9, size: 15.2 }],
    [{ price: 100.1, size: 8 }],
  ]);
  assert.equal(q.p, 100);
  assert.equal(execution(q, 1), 100.1);
  assert.equal(execution(q, -1), 99.9);
  assert.ok(freshPerp(q, 10001));
  assert.ok(!freshPerp(q, 25000));
});
for (const sign of [1, -1])
  test("isolated funding and liquidation " + sign, () => {
    const open = trade(initial, "META", sign, 10, 100, 0, 10, true);
    const pos = open.positions.META;
    assert.ok(
      Math.abs(liquidation(pos) - (sign > 0 ? 90.45226 : 109.45274)) < 0.001,
    );
    const now = (pos.fundingHour + 1) * 3600000;
    const charged = settle(open, quote(100, now), now);
    assert.equal(charged.cash, initial.cash - sign);
    assert.equal(settle(charged, quote(100, now), now), charged);
    const gap = quote(100 - 20 * sign, now);
    assert.equal(settle(charged, gap, now + 30000), charged);
    const closed = settle(charged, gap, now);
    assert.equal(closed.history[0].kind, "Thanh lý");
    assert.equal(closed.cash, charged.cash - 100);
    assert.equal(closed.positions.META.size, 0);
    const legacy = trade(initial, "META", sign, 10, 100, 0, 10);
    assert.equal(settle(legacy, gap, now), legacy);
  });
test("perpetual candles keep overnight history and don't duplicate volume", () => {
  const last = {
    t: "2026-12-16T04:59:00.000Z",
    o: 12,
    h: 13,
    l: 10,
    c: 11,
    v: 5,
  };
  const next = { ...last, t: "2026-12-16T05:00:00.000Z", v: 20 };
  const bars = perpBars([last], 0, next);
  assert.deepEqual(perpBars(bars, 0, next), [last, next]);
});
