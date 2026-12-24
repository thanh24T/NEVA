import React from "react";
import { View } from "react-native";
import { X } from "lucide-react-native";
import { green, red, money } from "../../ui/format";
import { T, B, spread, white, muted, border, panel } from "../../ui";

export default function CloseNotice({ fill, mobile, dismiss }) {
  const amount = Math.round(Math.abs(fill.realized) * 100) / 100;
  const loss = fill.realized < 0;
  const color = !amount ? white : loss ? red : green;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        position: "absolute",
        bottom: mobile ? 78 : 24,
        right: mobile ? 12 : 24,
        ...(mobile ? { left: 12 } : { width: 340 }),
        zIndex: 10,
        elevation: 8,
        backgroundColor: panel,
        borderRadius: 16,
        padding: 16,
        gap: 5,
        borderWidth: 1,
        borderColor: border,
        borderLeftWidth: 4,
        borderLeftColor: color,
      }}
    >
      <View style={spread}>
        <T f="bold" s={14}>
          {fill.id} ·{" "}
          {fill.kind || (fill.partial ? "Đã giảm vị thế" : "Đã đóng vị thế")}
        </T>
        <B label="Ẩn kết quả" on={dismiss} style={{ padding: 4 }}>
          <X size={18} color={muted} />
        </B>
      </View>
      <T f="heavy" s={28} c={color}>
        {amount ? (loss ? "−" : "+") : ""}${money(amount)}
      </T>
      <T s={12} c={muted}>
        {amount ? (loss ? "Lỗ đã chốt" : "Lãi đã chốt") : "Hòa vốn"} ·{" "}
        {fill.closed} HĐ × ${money(fill.price)}
      </T>
    </View>
  );
}
