import React, { useState } from "react";
import { View, ScrollView } from "react-native";
import { T, B, Logo, spread, box, tint, muted, border } from "../../ui";
import { green } from "../../ui/format";
import { money, pct, shade } from "./RiskUI";
export default function MarketRail({ quotes, asset, select, wide }) {
  const [sort, setSort] = useState(false);
  const list = quotes.slice(0, 12);
  const rail = React.useRef(null);
  const selectedIndex = list.findIndex((q) => q.id === asset.id);
  if (sort) list.sort((a, b) => (b.change || 0) - (a.change || 0));
  const buttons = list.map((q) => (
    <B
      key={q.id}
      label={"Chọn " + q.id}
      on={() => select(q)}
      style={{
        borderRadius: 6,
        padding: wide ? 8 : 7,
        flexGrow: wide ? 1 : 0,
        width: wide ? undefined : 98,
        backgroundColor: q.id === asset.id ? tint : "transparent",
        borderLeftWidth: 3,
        borderLeftColor: q.id === asset.id ? green : "transparent",
        gap: 8,
      }}
    >
      <Logo a={q} size={wide ? 26 : 22} />
      <View style={{ flex: wide ? 1 : undefined, gap: 3 }}>
        <T f="bold" s={13}>
          {q.id}
        </T>
        {!wide && (
          <T s={11} c={shade(q)}>
            {pct(q)}
          </T>
        )}
      </View>
      {wide && (
        <View style={{ alignItems: "flex-end", gap: 2 }}>
          <T f="bold" s={13}>
            {money(q.p)}
          </T>
          <T s={11} c={shade(q)}>
            {pct(q)}
          </T>
        </View>
      )}
    </B>
  ));
  return wide ? (
    <View
      testID="risk-rail"
      style={{ ...box, width: 212, borderRadius: 12, padding: 8, gap: 3 }}
    >
      <View
        style={{
          ...spread,
          padding: 5,
          borderBottomWidth: 1,
          borderColor: border,
          marginBottom: 4,
        }}
      >
        <T f="bold">Chọn mã</T>
        <B on={() => setSort(!sort)}>
          <T s={12} c={sort ? green : muted}>
            {sort ? "Mặc định" : "Biến động ↓"}
          </T>
        </B>
      </View>
      {buttons}
    </View>
  ) : (
    <ScrollView
      ref={rail}
      onContentSizeChange={() =>
        rail.current?.scrollTo({
          x: Math.max(0, selectedIndex - 1) * 102,
          animated: false,
        })
      }
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 4 }}
    >
      {buttons}
    </ScrollView>
  );
}
