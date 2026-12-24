const { randomUUID } = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const active = (p) => !!(p.size && p.perp);
function ledger(db, atomic) {
  const c = (name) => db.collection(name);
  async function read(uid, session, history = true) {
    const opt = { session };
    const base = await c("trading_accounts").findOne({ uid }, opt);
    if (!base) return;
    const settings = await c("user_settings").findOne({ uid }, opt);
    const list = await c("watchlists").findOne({ uid }, opt);
    const positions = {};
    for (const { _id, uid: owner, symbol, ...position } of await c("positions")
      .find({ uid }, opt)
      .toArray())
      positions[symbol] = position;
    for (const item of await c("conditional_orders")
      .find({ uid, status: "active" }, opt)
      .toArray())
      positions[item.symbol][item.kind] = item.price;
    const account = {
      ...base.extra,
      cash: base.cash,
      positions,
      history: history
        ? (
            await c("transactions")
              .find({ uid }, { session, projection: { event: 1 } })
              .sort({ seq: -1 })
              .toArray()
          ).map((x) => x.event)
        : [],
    };
    return {
      ...settings.preferences,
      version: base.version,
      watch: list.watch,
      account,
    };
  }
  async function write(uid, state, action, session, marks = {}) {
    const { account, watch, version, ...preferences } = state;
    const { cash, history, positions, ...extra } = account;
    const opt = { session },
      up = { session, upsert: true },
      at = new Date();
    const base = await c("trading_accounts").findOne({ uid }, opt);
    if (base && base.version !== version - 1) return false;
    if (!base && !["register", "migration"].includes(action)) return false;
    const seq = base?.seq || 0;
    // Settlement reads omit history. Its entire list contains only the new events.
    const delta =
      action === "settlement"
        ? history
        : history.slice(0, history.length - seq);
    if (action !== "settlement" && history.length < seq)
      throw Error("Truncated history");
    const hasPerps = Object.values(positions).some(active);
    await c("trading_accounts").updateOne(
      { uid },
      { $set: { cash, version, hasPerps, extra, seq: seq + delta.length } },
      up,
    );
    if (!base || action === "profile")
      await c("user_settings").updateOne(
        { uid },
        { $set: { preferences } },
        up,
      );
    if (!base || action === "watch")
      await c("watchlists").updateOne({ uid }, { $set: { watch } }, up);
    if (!base || ["trade", "exits", "settlement"].includes(action)) {
      const open = await c("conditional_orders")
        .find({ uid, status: "active" }, opt)
        .toArray();
      const current = new Map(
        (await c("positions").find({ uid }, opt).toArray()).map(
          ({ _id, uid, symbol, ...p }) => [symbol, p],
        ),
      );
      for (const [symbol, p] of Object.entries(positions)) {
        const copy = { ...p };
        for (const kind of ["tp", "sl"]) {
          const old = open.find((x) => x.symbol === symbol && x.kind === kind);
          const price = copy[kind];
          if (price) delete copy[kind];
          if (old && old.price !== price) {
            const trigger = delta.some(
              (e) =>
                e.id === symbol &&
                e.kind === (kind === "tp" ? "Chốt lời" : "Cắt lỗ"),
            );
            await c("conditional_orders").updateOne(
              { _id: old._id },
              {
                $set: {
                  status: trigger ? "triggered" : "cancelled",
                  ended: at,
                },
              },
              opt,
            );
          }
          if (price && old?.price !== price)
            await c("conditional_orders").insertOne(
              { uid, symbol, kind, price, at, status: "active" },
              opt,
            );
        }
        if (!isDeepStrictEqual(current.get(symbol), copy))
          await c("positions").replaceOne(
            { uid, symbol },
            { uid, symbol, ...copy },
            up,
          );
      }
    }
    const orders = [],
      fills = [],
      transactions = [],
      notes = [];
    for (const [index, event] of [...delta].reverse().entries()) {
      const id = randomUUID(),
        common = {
          uid,
          symbol: event.id,
          seq: seq + index + 1,
          at: new Date(event.time),
        };
      const funding = event.kind === "Funding";
      transactions.push({
        ...common,
        amount: event.realized,
        event,
        executionId: funding ? null : id,
      });
      if (!funding) {
        const fill = {
          ...common,
          side: event.side,
          price: event.price,
          qty: event.qty,
          product: event.perp ? "xyz" : "iex",
        };
        orders.push({
          ...fill,
          _id: id,
          status: "filled",
          kind: event.kind || "market",
          leverage: event.leverage ?? null,
          source: action,
        });
        fills.push({ ...fill, _id: id, orderId: id, realized: event.realized });
      }
      if (action !== "migration" && !funding)
        notes.push({
          ...common,
          action: event.kind || "filled",
          read: false,
          executionId: id,
        });
    }
    for (const [name, docs] of Object.entries({
      orders,
      executions: fills,
      transactions,
      notifications: notes,
    }))
      if (docs.length) await c(name).insertMany(docs, opt);
    if (!base || delta.length)
      await snapshot(uid, account, version, marks, action, session);
    await c("audit_logs").insertOne({ uid, at, version, action }, opt);
    return true;
  }
  async function snapshot(uid, account, version, marks, source, session) {
    let unrealized = 0;
    for (const [id, p] of Object.entries(account.positions)) {
      if (!p.size) continue;
      const mark = (p.perp ? marks.perps : marks.quotes)?.[id]?.p;
      if (!(mark > 0)) {
        unrealized = null;
        break;
      }
      unrealized += (mark - p.avg) * p.size;
    }
    await c("equity_snapshots").insertOne(
      {
        uid,
        at: new Date(),
        source,
        version,
        cash: account.cash,
        unrealized,
        equity: unrealized === null ? null : account.cash + unrealized,
      },
      { session },
    );
  }
  return {
    read,
    write,
    snapshot,
    save: (uid, state, action, marks) =>
      atomic((s) => write(uid, state, action, s, marks)),
    async positions() {
      return atomic(async (s) => {
        const rows = [];
        for (const { uid } of await c("trading_accounts")
          .find({ hasPerps: true }, { session: s, projection: { uid: 1 } })
          .toArray())
          rows.push({ _id: uid, state: await read(uid, s, false) });
        return rows;
      });
    },
  };
}
module.exports = { ledger };
