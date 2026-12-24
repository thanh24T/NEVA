const test = require("node:test");
const assert = require("node:assert/strict");
const { executeTrade, editExits } = require("../server/accounts/trade");
const { settle, trade } = require("../shared/trading");
const start = { cash: 100000, history: [], positions: {} };
function open(sign) {
  const time = new Date().toISOString();
  const quote = {
    time,
    quoteTime: time,
    perp: true,
    p: 100,
    bid: 99,
    ask: 101,
  };
  const feed = { updated: Date.now(), xyzReady: true, perps: { AMZN: quote } };
  const data = {
    id: "AMZN",
    product: "xyz",
    sign,
    qty: 3,
    leverage: 5,
    exits: { tp: 100 + sign * 5, sl: 100 - sign * 5 },
  };
  return { account: executeTrade(start, data, () => feed), feed, quote, data };
}
for (const sign of [1, -1]) {
  test("Exit levels, stale quotes and OCO " + sign, () => {
    for (const win of [1, -1]) {
      const { account, quote } = open(sign);
      const price = 100 + win * sign * 6;
      const q = {
        ...quote,
        bid: sign > 0 ? price : price - 1,
        ask: sign > 0 ? price + 1 : price,
        p: price,
      };
      assert.equal(
        settle(account, { AMZN: { ...q, quoteTime: "invalid" } }),
        account,
      );
      const next = settle(account, { AMZN: q });
      assert.equal(next.history[0].kind, win > 0 ? "Chốt lời" : "Cắt lỗ");
      assert.equal(next.history[0].price, price);
      assert.equal(next.cash, 100000 + 3 * (win * 6 - 1));
      assert.equal(next.positions.AMZN.size, 0);
      assert.equal(next.positions.AMZN.tp, undefined);
      assert.equal(settle(next, { AMZN: q }), next);
    }
  });
  test("Edit, reduce, reverse and remove " + sign, () => {
    const { account, feed, data } = open(sign);
    const adjust = (qty) =>
      trade(account, "AMZN", -sign, qty, 100, 0, 5, true).positions.AMZN;
    assert.equal(adjust(1).tp, data.exits.tp);
    assert.equal(adjust(4).tp, undefined);
    for (const exits of [
      { tp: 100 },
      { sl: 100 },
      { tp: -1 },
      { sl: "5" },
      { sl: 100 - sign * 30 },
    ])
      assert.throws(() => editExits(account, { ...data, exits }, feed));
    editExits(account, { ...data, exits: { tp: null, sl: null } }, null);
    assert.equal(account.positions.AMZN.sl, null);
  });
}
