import React, { useState, useEffect } from "react";
import { useExitLevels } from "./ExitLevels";
import {
  trade,
  orderMargin,
  leverageOf,
  execution,
  liquidation,
  validateExits,
} from "../../../shared/trading";

const initialTicket = { qty: "10", leverage: "1", side: 1 };
export function useOrderTicket({
  version,
  account,
  id,
  ready,
  fresh,
  a,
  perp,
  pnl,
  show,
  note,
  mutate,
}) {
  const [receipt, setReceipt] = useState(null);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => setReceipt(null), 5000);
    return () => clearTimeout(timer);
  }, [receipt]);
  const [qty, quantity] = useState(initialTicket.qty),
    [leverageText, setLeverageText] = useState(initialTicket.leverage),
    [side, direction] = useState(initialTicket.side),
    [order, confirm] = useState(null);
  const previousPositions = React.useRef(account.positions);
  const previousFill = React.useRef(account.history[0]?.time);
  useEffect(() => {
    const fill = account.history[0];
    if (!fill || previousFill.current === fill.time) return;
    previousFill.current = fill.time;
    if (["Chốt lời", "Cắt lỗ"].includes(fill.kind))
      setReceipt({ ...fill, closed: fill.qty });
  }, [account.history]);
  const exits = useExitLevels({
    id,
    a,
    account,
    side,
    qty,
    ready,
    mutate,
    perp,
  });
  useEffect(() => {
    const wasOpen = previousPositions.current[id]?.size;
    previousPositions.current = account.positions;
    if (!wasOpen || account.positions[id]?.size) return;
    quantity(initialTicket.qty);
    setLeverageText(initialTicket.leverage);
    direction(initialTicket.side);
    note("");
    confirm(null);
    show((current) => (current === "order" ? "" : current));
  }, [account.positions, id]);
  const ask = (sign = side, n = Number(qty)) => {
    try {
      if (!ready) throw Error("Chưa tải được tài khoản.");
      if (!fresh()) throw Error("Đang chờ báo giá mới để đặt lệnh.");
      const old = account.positions[id],
        requested = Number(leverageText.replace(",", "."));
      const px = execution(a, sign);
      const { opened } = orderMargin(old, sign, n, px, requested);
      if (!perp && opened)
        throw Error("Vị thế IEX cũ chỉ được giảm hoặc đóng.");
      const leverage = opened ? requested : leverageOf(old);
      const next = trade(
        account,
        id,
        sign,
        n,
        px,
        Math.min(0, pnl + (a.p - px) * n * sign),
        leverage,
        perp,
      ).positions[id];
      if (next.perp && (a.p - liquidation(next)) * next.size <= 0)
        throw Error("Giá đánh dấu đã chạm ngưỡng thanh lý. Hãy giảm đòn bẩy.");
      const limits =
        perp && !old?.size && exits.dirty
          ? validateExits(next, a, exits.limits)
          : undefined;
      if (perp && next.size && old?.size && exits.dirty)
        throw Error("Lưu hoặc bỏ chỉnh sửa TP/SL trước khi đổi vị thế.");
      confirm({
        sign,
        n,
        p: px,
        id,
        leverage,
        opened,
        perp,
        exits: limits,
        version,
      });
      show("order");
      note("");
    } catch (e) {
      note(e.message);
    }
  };
  const submit = async () => {
    try {
      if (!fresh() || order.id !== id || order.perp !== perp)
        throw Error("Giá đã thay đổi. Vui lòng xem lại lệnh.");
      if (order.version !== version)
        throw Error("Vị thế đã thay đổi. Vui lòng xem lại lệnh.");
      const result = await mutate("trade", {
        product: perp ? "xyz" : "iex",
        id,
        sign: order.sign,
        qty: order.n,
        leverage: order.leverage,
        exits: order.exits,
      });
      if (!result) return;
      const fill = result.account.history[0];
      const size = account.positions[id]?.size || 0;
      const closed =
        size * order.sign < 0 ? Math.min(Math.abs(size), fill.qty) : 0;
      setReceipt(
        closed
          ? {
              ...fill,
              closed,
              partial: closed < Math.abs(size),
            }
          : null,
      );
      confirm(null);
      note("");
    } catch (e) {
      note(e.message);
    }
    show("");
  };
  return {
    exits,
    receipt,
    setReceipt,
    qty,
    quantity,
    leverageText,
    setLeverageText,
    side,
    direction,
    order,
    ask,
    submit,
  };
}
