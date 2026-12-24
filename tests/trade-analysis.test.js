const test = require("node:test");
const assert = require("node:assert/strict");
const { trade, settle } = require("../shared/trading");
const { analyzeTrades } = require("../shared/tradeAnalysis");
const empty = { cash: 100000, positions: {}, history: [] };
const fill = (acct, qty, price, id = "A") =>
  trade(acct, id, Math.sign(qty), Math.abs(qty), price, 0, 5, true);
test("scale in, partial close, reverse and flatten count only the closing legs", () => {
  let a = fill(empty, 5, 100);
  a = fill(a, 5, 110);
  a = fill(a, -2, 115);
  a = fill(a, -12, 100);
  a = fill(a, 4, 100);
  const r = analyzeTrades(a);
  assert.deepEqual(
    r.rows.map((x) => x.action),
    ["Đóng", "Đảo chiều", "Giảm", "Tăng", "Mở"],
  );
  assert.deepEqual(
    r.exits.map((x) => x.closed),
    [4, 8, 2],
  );
  assert.deepEqual(
    r.exits.map((x) => x.entry),
    [100, 105, 105],
  );
  assert.deepEqual(
    r.exits.map((x) => x.direction),
    [-1, 1, 1],
  );
  assert.equal(r.wins, 1);
  assert.equal(r.flat, 1);
  assert.equal(r.losses, 1);
  assert.equal(r.profitFactor, 0.5);
  assert.equal(r.change, a.cash - empty.cash);
  assert.equal(r.meanWin, 20);
  assert.equal(r.meanLoss, -40);
});
test("filtering and truncated history retain correct direction and basis", () => {
  let a = fill(empty, -10, 110);
  a = fill(a, 3, 100);
  a = fill(a, 1, 10, "B");
  a = fill(a, -1, 11, "B");
  a.history.pop();
  a.history[2].time -= 9 * 86400000;
  const r = analyzeTrades(a, { symbol: "A" });
  assert.equal(r.net, 30);
  assert.equal(r.rows[0].before, -10);
  assert.equal(r.rows[0].entry, 110);
  assert.equal(analyzeTrades(a, { days: 7 }).net, 1);
  assert.equal(analyzeTrades(empty).winRate, null);
  assert.equal(analyzeTrades(a, { symbol: "B" }).profitFactor, null);
});
test("funding affects cash alone, liquidation closes a position", () => {
  const t = Date.now() + 3600000;
  const a = settle(
    fill(empty, 2, 100),
    {
      A: {
        p: 70,
        ask: 71,
        bid: 70,
        funding: 0.01,
        oracle: 70,
        time: new Date(t),
        quoteTime: new Date(t),
      },
    },
    t,
  );
  const r = analyzeTrades(a);
  assert.equal(r.exits.length, 1);
  assert.equal(r.exits[0].action, "Thanh lý");
  assert.equal(r.losses, 1);
  assert.ok(Math.abs(r.funding + 1.4) < 1e-8);
  assert.ok(Math.abs(r.change - (a.cash - empty.cash)) < 1e-8);
});
test("fees in older fills are separated from trading P&L", () => {
  const a = fill(fill(empty, 1, 100), -1, 100);
  for (const f of a.history) {
    f.fee = 0.1;
    f.realized = -0.1;
  }
  const r = analyzeTrades(a);
  assert.equal(r.flat, 1);
  assert.equal(r.change, -0.2);
});
