import React, { useState, useEffect } from "react";
import { View, TextInput } from "react-native";
import { ChevronDown, ChevronUp, X } from "lucide-react-native";
import { T, B, row, spread, input, muted, border, bg } from "../../ui";
import { green, red, money } from "../../ui/format";
import { execution } from "../../../shared/trading";

function parse(text) {
  const clean = text.trim().replace(",", ".");
  return !clean ? null : /^\d+(\.\d*)?$/.test(clean) ? Number(clean) : NaN;
}

export function useExitLevels({
  id,
  a,
  account,
  side,
  qty,
  ready,
  mutate,
  perp,
}) {
  const pos = account.positions[id];
  const held = !!pos?.size;
  const size = held ? pos.size : side * Number(qty);
  const entry = held ? pos.avg : execution(a, side);
  const key = [
    perp,
    id,
    held ? pos.size : "new" + side,
    pos?.avg,
    pos?.tp,
    pos?.sl,
  ].join("/");
  const [edit, set] = useState(null);
  useEffect(() => set(null), [key]);
  const draft = edit?.key === key ? edit : null;
  const fields = draft || {
    key,
    tp: String(pos?.tp ?? ""),
    sl: String(pos?.sl ?? ""),
  };
  const update = (change) => set({ ...fields, error: "", ...change });
  const tp = parse(fields.tp),
    sl = parse(fields.sl);
  const dirty = tp !== (pos?.tp ?? null) || sl !== (pos?.sl ?? null);
  const valid = [tp, sl].every(
    (v) => v === null || (Number.isFinite(v) && v > 0),
  );
  async function save() {
    if (!ready || !valid) return;
    try {
      const next = await mutate("exits", { id, exits: { tp, sl } });
      if (next) set(null);
    } catch (e) {
      update({ error: e.message });
    }
  }
  return {
    fields,
    update,
    reset: () => set(null),
    held,
    size,
    entry,
    ready,
    dirty,
    valid,
    save,
    limits: { tp, sl },
    expanded: !!draft,
  };
}

export function ExitLevels({ model }) {
  const {
    fields,
    update,
    reset,
    held,
    size,
    entry,
    ready,
    dirty,
    valid,
    save,
    expanded,
    limits,
  } = model;
  const Chevron = expanded ? ChevronUp : ChevronDown;
  const active = !!(limits.tp || limits.sl);
  return (
    <View
      style={{ borderTopWidth: 1, borderColor: border, paddingTop: 8, gap: 8 }}
    >
      <B
        label="Chốt lời và cắt lỗ"
        on={() => (expanded ? reset() : update({}))}
        style={{ ...spread, paddingHorizontal: 0, paddingVertical: 4 }}
      >
        <T f="bold" s={13}>
          Chốt lời / Cắt lỗ
        </T>
        <View style={{ ...row, gap: 6 }}>
          <T s={12} c={active ? green : muted}>
            {expanded
              ? dirty
                ? "Hủy sửa"
                : "Thu gọn"
              : active
                ? "Đã đặt"
                : "TP / SL"}
          </T>
          <Chevron color={muted} size={15} />
        </View>
      </B>
      {!expanded && active && (
        <View style={{ ...row, gap: 16 }}>
          <T c={green} s={12}>
            TP {limits.tp ?? "—"}
          </T>
          <T c={red} s={12}>
            SL {limits.sl ?? "—"}
          </T>
        </View>
      )}
      {expanded && (
        <>
          {held && (
            <T s={11} c={muted}>
              Vị thế {size > 0 ? "Long" : "Short"} · {Math.abs(size)} HĐ · Giá
              vào ${money(entry)}
            </T>
          )}
          {["tp", "sl"].map((k) => {
            const color = k === "tp" ? green : red;
            const pnl = (limits[k] - entry) * size;
            return (
              <View key={k} style={{ gap: 4 }}>
                <View
                  style={{
                    ...row,
                    backgroundColor: bg,
                    borderColor: fields[k] && !(limits[k] > 0) ? red : border,
                    borderWidth: 1,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    gap: 6,
                  }}
                >
                  <T s={12} f="bold" c={color}>
                    {k.toUpperCase()}
                  </T>
                  <TextInput
                    style={{
                      ...input,
                      flex: 1,
                      minWidth: 0,
                      borderWidth: 0,
                      padding: 8,
                      fontSize: 14,
                      textAlign: "right",
                    }}
                    accessibilityLabel={"Giá " + k.toUpperCase()}
                    value={fields[k]}
                    selectTextOnFocus
                    keyboardType="decimal-pad"
                    placeholder={k === "tp" ? "Giá chốt lời" : "Giá cắt lỗ"}
                    placeholderTextColor={muted}
                    onChangeText={(v) => update({ [k]: v })}
                  />
                  <T s={11} c={muted}>
                    USD
                  </T>
                  {!!fields[k] && (
                    <B
                      label={"Xóa " + k.toUpperCase()}
                      on={() => update({ [k]: "" })}
                      style={{ padding: 4 }}
                    >
                      <X size={14} color={muted} />
                    </B>
                  )}
                </View>
                {limits[k] > 0 && Number.isFinite(pnl) && (
                  <View style={spread}>
                    <T s={11} c={muted}>
                      Lãi/lỗ dự kiến
                    </T>
                    <T s={11} c={pnl >= 0 ? green : red}>
                      {pnl > 0 ? "+" : ""}
                      {money(pnl)} USD
                    </T>
                  </View>
                )}
              </View>
            );
          })}
          <T s={11} c={muted} style={{ lineHeight: 16 }}>
            Đóng toàn bộ theo {size > 0 ? "Bid" : "Ask"} khi chạm mức. Giá khớp
            có thể khác.
          </T>
          {(!valid || !!fields.error) && (
            <T s={12} c={red}>
              {fields.error || "Nhập giá USD dương."}
            </T>
          )}
          {held && dirty && (
            <B
              on={ready && valid ? save : undefined}
              style={{ backgroundColor: ready && valid ? "#193737" : border }}
            >
              <T s={13} f="bold" c={ready && valid ? green : muted}>
                {active ? "Lưu mức" : "Gỡ TP/SL"}
              </T>
            </B>
          )}
        </>
      )}
    </View>
  );
}
