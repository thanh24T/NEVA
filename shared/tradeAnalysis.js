// Work backwards from the current signed positions. The oldest retained fill
// can be a close, and funding payments do not change the position size.
function analyzeTrades(
  account,
  { symbol = "", days = 0, now = Date.now() } = {},
) {
  const sizes = new Map(
    Object.entries(account.positions).map(([id, p]) => [id, p.size]),
  );
  const rows = [];
  let funding = 0;
  const cutoff = days ? now - days * 86400000 : -Infinity;
  for (const fill of account.history) {
    const { id, qty, price, side, time, realized, kind } = fill;
    if (symbol && symbol !== id) continue;
    if (kind === "Funding") {
      if (time >= cutoff) funding += realized;
      continue;
    }
    const after = sizes.get(id) ?? 0;
    const before = after - side * qty;
    sizes.set(id, before);
    if (time < cutoff) continue;
    const closed = before * side < 0 ? Math.min(qty, Math.abs(before)) : 0;
    const action =
      kind === "Thanh lý"
        ? "Thanh lý"
        : !before
          ? "Mở"
          : !closed
            ? "Tăng"
            : !after
              ? "Đóng"
              : qty > closed
                ? "Đảo chiều"
                : "Giảm";
    const direction = closed ? -side : side;
    // Older records may include a simulated fee. Separate it from price P&L.
    const gross = realized + (fill.fee || 0);
    const result = Math.abs(gross) < 1e-8 ? 0 : gross;
    const entry = closed
      ? (fill.entry ?? price - (direction * result) / closed)
      : null;
    rows.push({
      ...fill,
      action,
      direction,
      entry,
      closed,
      before,
      after,
      result,
    });
  }
  const exits = rows.filter((r) => r.closed > 0);
  const wins = exits.filter((r) => r.result > 0),
    losses = exits.filter((r) => r.result < 0);
  const total = (list) => list.reduce((n, r) => n + r.result, 0);
  const profit = total(wins),
    loss = total(losses),
    net = profit + loss;
  const fees = rows.reduce((n, r) => n + (r.fee || 0), 0);
  return {
    rows,
    exits,
    funding,
    fees,
    net,
    change: net + funding - fees,
    wins: wins.length,
    losses: losses.length,
    flat: exits.length - wins.length - losses.length,
    winRate: exits.length ? (wins.length * 100) / exits.length : null,
    meanWin: wins.length ? profit / wins.length : null,
    meanLoss: losses.length ? loss / losses.length : null,
    profitFactor: loss ? profit / -loss : null,
    sides: [1, -1].map((side) => {
      const group = exits.filter((r) => r.direction === side);
      return {
        name: side === 1 ? "Long" : "Short",
        count: group.length,
        net: total(group),
      };
    }),
  };
}
module.exports = { analyzeTrades };
