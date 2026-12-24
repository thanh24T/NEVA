import { positionMargin, leverageOf } from "../../../shared/trading";
import React, { useState } from "react";
import { View } from "react-native";
import { ArrowUpRight, ArrowRight, Layers } from "lucide-react-native";
import { T, B, Logo, row, spread, bg, white, muted, tint } from "../../ui";
import { money, tone, green } from "../../ui/format";
import { surface, rule, usd, signed, count, Stat, Tabs } from "./TradingUI";
import TradeAnalysis from "./TradeAnalysis";

function Ledger({
  positions,
  account,
  open,
  mobile,
  all,
  watch,
  portfolio = false,
}) {
  const latest = account.history[0];
  const [selection, change] = useState(null),
    [sort, order] = useState(false),
    [limit, more] = useState(10);
  const tab = selection ?? (portfolio && !positions.length && latest ? 1 : 0);
  const held = [...positions].sort((a, b) =>
    sort
      ? (b.p - b.avg) * b.size - (a.p - a.avg) * a.size
      : a.id.localeCompare(b.id),
  );
  const rows =
    tab === 1
      ? account.history.slice(0, limit)
      : tab === 2
        ? all.filter((s) => watch.includes(s.id))
        : held;
  const heads = [
    [
      "Hợp đồng",
      "Vị thế",
      "Giá vốn",
      "Giá hiện tại",
      "Ký quỹ",
      "Lãi/lỗ ($)",
      "Tỷ suất",
    ],
    [
      "Mã",
      "Thời gian",
      "Chiều",
      "Số HĐ",
      "Giá khớp",
      "Giá trị ($)",
      "Đã chốt ($)",
    ],
    ["Mã", "Tên công ty", "Giá ($)", "Thay đổi", "Giá trước ($)"],
  ][tab];
  function cell(i) {
    return {
      flex: i === 0 ? 1.15 : i === 1 && tab ? 1.8 : 1,
      textAlign: i ? "right" : "left",
    };
  }
  const tabs = (
    <Tabs
      labels={[
        "Vị thế (" + positions.length + ")",
        "Lịch sử",
        ...(portfolio ? ["Theo dõi", "Phân tích"] : []),
      ]}
      tab={tab}
      on={change}
    />
  );
  if (tab === 3)
    return (
      <View style={{ ...surface, flex: mobile ? undefined : 1 }}>
        {tabs}
        <TradeAnalysis account={account} open={open} />
      </View>
    );
  return (
    <View
      style={{
        ...surface,
        ...(!portfolio
          ? { borderRadius: 8, paddingVertical: 12, gap: 10 }
          : {}),
        flex: portfolio && !mobile ? 1 : undefined,
      }}
    >
      {tabs}
      {portfolio && tab === 0 && latest && (
        <B
          on={() => change(1)}
          style={{
            ...spread,
            flexWrap: "wrap",
            gap: 8,
            backgroundColor: bg,
            padding: 12,
          }}
        >
          <View style={{ gap: 4 }}>
            <T s={12} c={muted}>
              Lệnh khớp gần nhất
            </T>
            <T s={13} f="bold">
              {latest.id} · {latest.kind || (latest.side > 0 ? "Mua" : "Bán")}{" "}
              {count(latest.qty)} × {usd(latest.price)}
            </T>
          </View>
          <View style={{ ...row, gap: 8 }}>
            <T s={13} c={latest.realized ? tone(latest.realized) : muted}>
              Đã chốt {signed(latest.realized)} USD
            </T>
            <ArrowRight size={15} color={green} />
          </View>
        </B>
      )}
      {!mobile && rows.length > 0 && (
        <View style={{ ...row, gap: 5, paddingHorizontal: 4 }}>
          {heads.map((h, i) => (
            <T key={h} style={cell(i)} s={12} c={muted}>
              {h}
            </T>
          ))}
          <View style={{ width: 24 }} />
        </View>
      )}
      {!rows.length && !portfolio && (
        <View
          style={{
            ...row,
            justifyContent: "center",
            gap: 10,
            paddingVertical: 7,
            flexWrap: "wrap",
          }}
        >
          <Layers color={muted} size={17} />
          <T c={muted} s={13}>
            {tab === 0 ? "Chưa có vị thế mở" : "Chưa có lệnh khớp"}
          </T>
          {tab === 0 && !!latest && (
            <B on={() => change(1)} style={{ padding: 3 }}>
              <T c={green} s={13}>
                Xem lịch sử
              </T>
              <ArrowRight color={green} size={14} />
            </B>
          )}
        </View>
      )}
      {!rows.length && portfolio && (
        <View
          style={{
            ...rule,
            alignItems: "center",
            paddingVertical: 16,
            gap: 10,
          }}
        >
          <Layers color={muted} size={24} />
          <T c={muted} s={13}>
            {
              [
                "Chưa có vị thế mở",
                "Chưa có lệnh khớp",
                "Chưa chọn mã theo dõi",
              ][tab]
            }
          </T>
          {portfolio && !(tab === 0 && latest) && (
            <B on={() => open()} style={{ backgroundColor: tint }}>
              <T c={green} s={13}>
                Mở Trade demo
              </T>
              <ArrowRight color={green} size={15} />
            </B>
          )}
        </View>
      )}
      {rows.map((p, j) => {
        const a = all.find((s) => s.id === p.id) || {
            id: p.id,
            name: p.id,
            color: "#34475b",
          },
          gain = (p.p - p.avg) * p.size,
          up = p.size > 0;
        const values =
          tab === 0
            ? [
                p.id + (p.perp ? " · PERP" : " · IEX"),
                (up ? "Long " : "Short ") +
                  count(Math.abs(p.size)) +
                  " · " +
                  Number(leverageOf(p).toFixed(2)) +
                  "×",
                money(p.avg),
                money(p.p),
                money(positionMargin(p)),
                signed(gain),
                signed((gain * 100) / positionMargin(p)) + "%",
              ]
            : tab === 1
              ? [
                  p.id + (p.perp ? " · PERP" : " · IEX"),
                  new Date(p.time).toLocaleString("vi-VN"),
                  p.kind ||
                    (p.side > 0 ? "Mua" : "Bán") +
                      " · " +
                      Number((p.leverage ?? 5).toFixed(2)) +
                      "×",
                  count(p.qty),
                  money(p.price),
                  money(p.qty * p.price),
                  signed(p.realized),
                ]
              : [
                  a.id,
                  a.name,
                  money(a.p),
                  signed(a.change) + "%",
                  money(a.p / (1 + a.change / 100)),
                ];
        const col = (i) =>
          tab === 0
            ? i === 1
              ? tone(p.size)
              : i >= 5
                ? tone(gain)
                : white
            : tab === 1
              ? i === 2
                ? tone(p.side)
                : i === 6
                  ? tone(p.realized)
                  : white
              : i === 3
                ? tone(a.change)
                : white;
        return (
          <B
            key={j}
            label={tab === 0 ? p.id + " × " + p.size : "Giao dịch " + a.id}
            on={() => open(a)}
            style={{
              ...rule,
              paddingHorizontal: 4,
              paddingBottom: 1,
              borderRadius: 0,
              flexDirection: mobile ? "column" : "row",
              alignItems: mobile ? "stretch" : "center",
              gap: 5,
            }}
          >
            {mobile ? (
              <>
                <View style={spread}>
                  <View style={{ ...row, gap: 8 }}>
                    <Logo a={a} size={26} />
                    <T f="bold">{values[0]}</T>
                  </View>
                  <T c={col(1)} s={12}>
                    {values[1]}
                  </T>
                </View>
                <View
                  style={{
                    ...spread,
                    flexWrap: "wrap",
                    rowGap: 8,
                    paddingTop: 5,
                  }}
                >
                  {values.slice(2).map((v, i) => (
                    <View key={i} style={{ width: "33%" }}>
                      <Stat
                        name={heads[i + 2]}
                        value={v}
                        color={col(i + 2)}
                        size={12}
                      />
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <>
                <View style={{ ...row, flex: 1.15, gap: 6 }}>
                  <Logo a={a} size={25} />
                  <T s={13} f="bold">
                    {values[0]}
                  </T>
                </View>
                {values.slice(1).map((v, i) => (
                  <T key={i} s={12} style={cell(i + 1)} c={col(i + 1)}>
                    {v}
                  </T>
                ))}
                <ArrowUpRight
                  size={16}
                  color={muted}
                  style={{ marginHorizontal: 4 }}
                />
              </>
            )}
          </B>
        );
      })}
      {tab === 1 && account.history.length > limit && (
        <B on={() => more(limit + 20)}>
          <T c={green}>Xem thêm</T>
        </B>
      )}
      {tab === 0 && positions.length > 1 && (
        <B on={() => order(!sort)}>
          <T s={12} c={green}>
            {sort ? "Sắp xếp theo mã" : "Xếp theo lãi/lỗ"}
          </T>
        </B>
      )}
    </View>
  );
}

export { Ledger };
