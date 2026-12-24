import React from "react";
import { View, useWindowDimensions } from "react-native";
import { T, B, row, spread, box, white, muted, border } from "../../ui";
import { money, green } from "../../ui/format";

const surface = { ...box, borderRadius: 12, padding: 16, gap: 13 },
  rule = { borderTopWidth: 1, borderColor: border, paddingTop: 12 };
const usd = (n) => "$" + money(n),
  signed = (n) => (n > 0 ? "+" : "") + money(n),
  count = (n) => n.toLocaleString("en-US");
const blue = "#72a9ff",
  amber = "#ffc367";
function Stat({ half, name, value, color = white, size = 14 }) {
  return (
    <View style={{ gap: 5, width: half ? "45%" : undefined }}>
      <T c={muted} s={12}>
        {name}
      </T>
      <T s={size} c={color} f="bold">
        {value}
      </T>
    </View>
  );
}
function Pair({ name, value, color = white }) {
  return (
    <View style={spread}>
      <T s={13} c={muted}>
        {name}
      </T>
      <T f="bold" s={13} c={color}>
        {value}
      </T>
    </View>
  );
}
function Tabs({ labels, tab, on }) {
  const small = useWindowDimensions().width < 420 && labels.length > 3;
  return (
    <View
      style={{
        ...row,
        gap: small ? 4 : 18,
        justifyContent: small ? "space-between" : "flex-start",
        flexWrap: "wrap",
        borderBottomWidth: 1,
        borderColor: border,
      }}
    >
      {labels.map((name, i) => (
        <B
          key={name}
          style={{
            paddingHorizontal: 0,
            paddingTop: 1,
            paddingBottom: 11,
            borderRadius: 0,
            borderBottomWidth: 2,
            borderColor: i === tab ? green : "transparent",
          }}
          on={() => on(i)}
        >
          <T f="bold" s={small ? 12 : 14} c={i === tab ? green : muted}>
            {name}
          </T>
        </B>
      ))}
    </View>
  );
}

export { surface, rule, usd, signed, count, blue, amber, Stat, Pair, Tabs };
