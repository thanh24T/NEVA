// Positions predating per-order leverage were opened at 5x.
function positionMargin(p) {
  return p?.size ? (p.margin ?? (Math.abs(p.size) * p.avg) / 5) : 0;
}
function leverageOf(p) {
  return p?.size ? (Math.abs(p.size) * p.avg) / positionMargin(p) : 1;
}
function validLeverage(n) {
  return Number.isFinite(n) && n >= 1 && n <= Number.MAX_SAFE_INTEGER;
}
function orderMargin(old, side, qty, price, leverage) {
  const held = Math.abs(old?.size || 0);
  const closed = old?.size * side < 0 ? Math.min(held, qty) : 0;
  const opened = qty - closed;
  const before = positionMargin(old);
  const retained = held ? before * ((held - closed) / held) : 0;
  const after = retained + (opened ? (opened * price) / leverage : 0);
  return { opened, after, delta: after - before };
}
function freshPerp(q, now = Date.now()) {
  return !!(
    q?.p > 0 &&
    q.bid > 0 &&
    q.ask >= q.bid &&
    [q.time, q.quoteTime].every((t) => {
      const age = now - Date.parse(t);
      return age >= -3000 && age < 15000;
    })
  );
}
function execution(q, side) {
  return q.perp ? (side === 1 ? q.ask : q.bid) : q.p;
}
// NEVA isolated demo: maintenance = 0.5% of notional, evaluated at mark.
function liquidation(p) {
  if (!p?.size || !p.perp) return null;
  return Math.max(
    0,
    (p.avg - positionMargin(p) / p.size) / (1 - Math.sign(p.size) * 0.005),
  );
}
function validateExits(pos, q, limits) {
  if (
    !pos?.size ||
    !pos.perp ||
    !limits ||
    typeof limits !== "object" ||
    Array.isArray(limits)
  )
    throw Error("Cần vị thế XYZ để đặt TP/SL.");
  const { tp = null, sl = null } = limits;
  const sign = Math.sign(pos.size);
  const exit = sign > 0 ? q?.bid : q?.ask;
  for (const price of [tp, sl])
    if (
      price !== null &&
      (!Number.isFinite(price) ||
        price <= 0 ||
        !Number.isFinite(price * pos.size))
    )
      throw Error("Giá TP/SL phải là số dương.");
  if (tp !== null && !((tp - pos.avg) * sign > 0 && (tp - exit) * sign > 0))
    throw Error("TP phải nằm phía có lãi và chưa chạm giá đóng.");
  if (
    sl !== null &&
    !((sl - exit) * sign < 0 && (sl - liquidation(pos)) * sign > 0)
  )
    throw Error("SL phải nằm giữa giá đóng hiện tại và mức thanh lý.");
  return { tp, sl };
}
function exitReason(pos, q) {
  const price = pos.size > 0 ? q.bid : q.ask;
  if (pos.tp && (price - pos.tp) * pos.size >= 0) return "Chốt lời";
  if (pos.sl && (price - pos.sl) * pos.size <= 0) return "Cắt lỗ";
  return null;
}
function trade(
  account,
  id,
  side,
  qty,
  price,
  limit,
  leverage = 1,
  perp = false,
) {
  const old = account.positions[id] || { size: 0, avg: 0 };
  if (
    !Number.isInteger(qty) ||
    qty < 1 ||
    (qty > 100000 && old.size !== -side * qty) ||
    ![1, -1].includes(side) ||
    !Number.isFinite(price) ||
    price <= 0
  )
    throw Error("Kiểm tra giá và số hợp đồng (1–100.000).");
  const size = old.size + side * qty;
  const closing = old.size * side < 0 ? Math.min(Math.abs(old.size), qty) : 0;
  const realized = closing * (price - old.avg) * Math.sign(old.size);
  const avg = !size
    ? 0
    : !closing
      ? (old.avg * Math.abs(old.size) + price * qty) / Math.abs(size)
      : closing === qty
        ? old.avg
        : price;
  if (qty > closing && !validLeverage(leverage))
    throw Error("Nhập đòn bẩy hợp lệ từ 1×.");
  const preview = orderMargin(old, side, qty, price, leverage);
  const positions = {
    ...account.positions,
    [id]: {
      size,
      avg,
      margin: preview.after,
      ...(perp && size
        ? {
            perp: true,
            ...(old.size * size > 0 && (old.tp || old.sl)
              ? { tp: old.tp, sl: old.sl }
              : {}),
            fundingHour:
              old.size * size > 0
                ? old.fundingHour
                : Math.floor(Date.now() / 3600000),
          }
        : {}),
    },
  };
  const cash = account.cash + realized;
  const margin = Object.values(positions).reduce(
    (s, p) => s + positionMargin(p),
    0,
  );
  if (qty > closing && margin > account.cash + limit)
    throw Error("Không đủ ký quỹ. Hãy giảm số hợp đồng.");
  return {
    ...account,
    positions,
    cash,
    history: [
      {
        id,
        side,
        qty,
        price,
        time: Date.now(),
        realized,
        ...(perp ? { perp: true } : {}),
        leverage: preview.opened ? leverage : leverageOf(old),
      },
      ...account.history,
    ],
  };
}
function settle(account, quotes, now = Date.now()) {
  const hour = Math.floor(now / 3600000);
  for (const [id, pos] of Object.entries(account.positions)) {
    const q = quotes[id];
    if (!pos.size || !pos.perp || !freshPerp(q, now)) continue;
    if (pos.fundingHour < hour && Number.isFinite(q.funding) && q.oracle > 0) {
      const payment = -pos.size * q.oracle * q.funding;
      account = {
        ...account,
        cash: account.cash + payment,
        funding: (account.funding || 0) + payment,
        positions: {
          ...account.positions,
          [id]: { ...pos, fundingHour: hour },
        },
        history: [
          {
            id,
            time: now,
            kind: "Funding",
            perp: true,
            price: q.oracle,
            qty: Math.abs(pos.size),
            realized: payment,
            side: Math.sign(pos.size),
          },
          ...account.history,
        ],
      };
    }
    const liquidated = (q.p - liquidation(pos)) * pos.size <= 0;
    const reason = liquidated ? "Thanh lý" : exitReason(pos, q);
    if (reason) {
      const bankruptcy = pos.avg - positionMargin(pos) / pos.size;
      const price =
        pos.size > 0
          ? Math.max(q.bid, bankruptcy)
          : Math.min(q.ask, bankruptcy);
      account = trade(
        account,
        id,
        -Math.sign(pos.size),
        Math.abs(pos.size),
        liquidated ? price : pos.size > 0 ? q.bid : q.ask,
        0,
        1,
        true,
      );
      account.history[0].kind = reason;
      account.history[0].time = now;
    }
  }
  return account;
}
module.exports = {
  validateExits,
  exitReason,
  freshPerp,
  execution,
  liquidation,
  settle,
  trade,
  positionMargin,
  leverageOf,
  orderMargin,
  validLeverage,
};
