const { fail } = require("./request");
const {
  trade,
  execution,
  freshPerp,
  liquidation,
  validateExits,
} = require("../../shared/trading");
function executeTrade(account, data, quotes) {
  const { id } = data;
  if (typeof id !== "string" || !/^[A-Z0-9][A-Za-z0-9._-]*$/.test(id))
    fail(400, "Mã không hợp lệ.");
  const feed = quotes(),
    old = account.positions[id];
  const legacy = !!old?.size && !old.perp;
  if (legacy && (old.size * data.sign >= 0 || data.qty > Math.abs(old.size)))
    fail(400, "Vị thế IEX cũ chỉ được giảm hoặc đóng.");
  if (!legacy && !feed?.xyzReady)
    fail(409, "Đang đồng bộ danh mục hợp đồng XYZ.");
  if (!legacy && (!Object.hasOwn(feed.perps, id) || data.product !== "xyz"))
    fail(400, "Hãy chọn hợp đồng XYZ và xem lại lệnh.");
  if (legacy && data.product === "xyz")
    fail(409, "Vui lòng tải lại vị thế cũ.");
  const q = legacy ? feed?.quotes?.[id] : feed?.perps?.[id];
  const age = Date.now() - Date.parse(q?.time);
  if (
    !(Date.now() - feed?.updated < 5000) ||
    (legacy
      ? feed.status !== "online" || !(age >= -3000 && age <= 60000 && q.p > 0)
      : !freshPerp(q))
  )
    fail(409, "Chưa có báo giá mới. Vui lòng thử lại.");
  const price = legacy ? q.p : execution(q, data.sign);
  // Other quotes are needed to test buying power only when opening exposure.
  const reducing = old?.size * data.sign < 0 && data.qty <= Math.abs(old.size);
  let pnl = 0;
  for (const [ticker, pos] of Object.entries(account.positions)) {
    if (reducing || !pos.size) continue;
    const px = (pos.perp ? feed.perps : feed.quotes)?.[ticker]?.p;
    if (!(px > 0)) fail(409, "Chưa đủ giá để định giá tài khoản.");
    pnl += (px - pos.avg) * pos.size;
  }
  try {
    const next = trade(
      account,
      id,
      data.sign,
      data.qty,
      price,
      Math.min(0, pnl + (q.p - price) * data.qty * data.sign),
      data.leverage ?? 1,
      !legacy,
    );
    const pos = next.positions[id];
    if (data.exits !== undefined || (pos.perp && (pos.tp || pos.sl))) {
      Object.assign(
        pos,
        validateExits(pos, q, data.exits === undefined ? pos : data.exits),
      );
    }
    if (pos.perp && (q.p - liquidation(pos)) * pos.size <= 0)
      throw Error("Giá đánh dấu đã chạm ngưỡng thanh lý. Hãy giảm đòn bẩy.");
    return next;
  } catch (e) {
    fail(400, e.message);
  }
}
function editExits(account, data, feed) {
  const { id, exits } = data;
  const pos =
    typeof id === "string" &&
    Object.hasOwn(account.positions, id) &&
    account.positions[id];
  if (!pos?.perp || !pos.size) fail(409, "Vị thế đã thay đổi.");
  const q = feed?.perps?.[id];
  if (
    (exits?.tp != null || exits?.sl != null) &&
    (!feed?.xyzReady || !freshPerp(q))
  )
    fail(409, "Đang chờ báo giá mới.");
  try {
    Object.assign(pos, validateExits(pos, q, exits));
  } catch (e) {
    fail(400, e.message);
  }
}
module.exports = { executeTrade, editExits };
