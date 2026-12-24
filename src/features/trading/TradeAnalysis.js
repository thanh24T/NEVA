import React, { useState } from "react";
import { View, ScrollView, useWindowDimensions } from "react-native";
import TradeSymbolPicker from "./TradeSymbolPicker";
import TradePlot from "./TradePlot";
import {
  ChevronDown,
  ChevronUp,
  TrendingUp,
  TrendingDown,
  Info,
  ChartNoAxesCombined,
} from "lucide-react-native";
import { B, T, row, spread, bg, muted, border } from "../../ui";
import { green, red, money } from "../../ui/format";
import { signed, rule, Stat, Pair, usd } from "./TradingUI";
import { analyzeTrades } from "../../../shared/tradeAnalysis";

const color = (n) => (n === 0 ? muted : n > 0 ? green : red);
const wrap = { ...spread, flexWrap: "wrap", gap: 10 };
function Options({ items, value, on }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{
        flexGrow: 0,
        maxWidth: "100%",
        backgroundColor: bg,
        borderRadius: 8,
      }}
      contentContainerStyle={{ gap: 2, padding: 3 }}
    >
      {items.map(([key, label]) => (
        <B
          key={key}
          active={key === value}
          on={() => on(key)}
          style={{ minHeight: 32, paddingHorizontal: 9 }}
        >
          <T s={12} f="bold" c={key === value ? green : muted}>
            {label}
          </T>
        </B>
      ))}
    </ScrollView>
  );
}
function Breakdown({ a }) {
  const n = a.exits.length;
  const parts = [
    [a.wins, "thắng", green],
    [a.flat, "hòa", muted],
    [a.losses, "thua", red],
  ];
  return (
    <View style={{ gap: 13 }}>
      <View style={spread}>
        <T f="bold" s={15}>
          Kết quả giao dịch
        </T>
        <T c={muted} s={12}>
          USD
        </T>
      </View>
      {n > 0 && (
        <View style={{ gap: 8 }}>
          <View style={{ ...row, gap: 3, borderRadius: 4, overflow: "hidden" }}>
            {parts
              .filter(([v]) => v)
              .map(([v, t, c]) => (
                <View
                  key={t}
                  style={{ height: 7, flex: v, backgroundColor: c }}
                />
              ))}
          </View>
          <View style={spread}>
            {parts.map(([v, t, c]) => (
              <T key={t} s={12} c={c}>
                {v} {t}
              </T>
            ))}
          </View>
        </View>
      )}
      <View style={{ ...rule, gap: 12 }}>
        {a.sides.map(({ name, count, net }, i) => {
          const Icon = i ? TrendingDown : TrendingUp;
          return (
            <View key={name} style={spread}>
              <View style={{ ...row, gap: 8 }}>
                <Icon color={muted} size={16} />
                <T f="bold" s={13}>
                  {name}
                </T>
                <T s={12} c={muted}>
                  {count} lần chốt
                </T>
              </View>
              <T f="bold" c={color(net)}>
                {count ? signed(net) : "—"}
              </T>
            </View>
          );
        })}
      </View>
      <View style={{ ...rule, gap: 10 }}>
        <Pair name="Lãi trung bình" value={a.wins ? signed(a.meanWin) : "—"} />
        <Pair
          name="Lỗ trung bình"
          value={a.losses ? signed(a.meanLoss) : "—"}
        />
        <Pair name="Funding" value={signed(a.funding)} />
        {!!a.fees && <Pair name="Phí" value={signed(-a.fees)} />}
      </View>
      <View style={rule}>
        <Pair
          name="Thay đổi số dư"
          value={signed(a.change)}
          color={color(a.change)}
        />
      </View>
    </View>
  );
}
function Findings({ stats: a, compact }) {
  const [show, toggle] = useState(false);
  const best = a.exits.reduce(
    (p, r) => (r.result > (p?.result ?? 0) ? r : p),
    null,
  );
  const worst = a.exits.reduce(
    (p, r) => (r.result < (p?.result ?? 0) ? r : p),
    null,
  );
  return (
    <View style={{ ...rule, gap: 8 }}>
      {!!a.exits.length && (
        <View style={{ flexDirection: compact ? "column" : "row", gap: 12 }}>
          {[
            ["Bình quân mỗi lần chốt", null, a.net / a.exits.length],
            ["Lãi lớn nhất", best, best?.result],
            ["Lỗ lớn nhất", worst, worst?.result],
          ].map(([title, r, v], i) => (
            <View
              key={title}
              style={{
                ...spread,
                flexWrap: "wrap",
                gap: 6,
                ...(!compact
                  ? {
                      flex: 1,
                      ...(i
                        ? {
                            borderLeftWidth: 1,
                            borderColor: border,
                            paddingLeft: 15,
                          }
                        : {}),
                    }
                  : {}),
              }}
            >
              <T s={12} c={muted}>
                {title}
              </T>
              <View style={{ ...row, gap: 8 }}>
                {r && (
                  <T s={12}>
                    {r.id} {r.direction > 0 ? "Long" : "Short"}
                  </T>
                )}
                <T f="bold" s={13} c={v == null ? muted : color(v)}>
                  {v == null ? "—" : signed(v)}
                </T>
              </View>
            </View>
          ))}
        </View>
      )}
      <View style={wrap}>
        <T c={muted} s={12}>
          Lịch sử giao dịch đã lưu
        </T>
        <B on={() => toggle(!show)} style={{ paddingHorizontal: 0 }}>
          <Info color={muted} size={14} />
          <T c={muted} s={12}>
            Cách tính
          </T>
        </B>
      </View>
      {show && (
        <T s={12} c={muted} style={{ lineHeight: 20, maxWidth: 620 }}>
          Mỗi lần giảm, đóng, đảo vị thế hoặc thanh lý tính một lần chốt. Lãi/lỗ
          trên biểu đồ tính theo giá khớp, chưa gồm funding và phí. Tỷ lệ thắng
          tính trên tất cả lần chốt, kể cả hòa. Hệ số lợi nhuận bằng tổng lãi
          chia cho trị tuyệt đối của tổng lỗ.
          {best && worst
            ? " Mức lỗ trung bình bằng " +
              (-a.meanLoss / a.meanWin).toFixed(2) +
              " lần mức lãi trung bình."
            : ""}
        </T>
      )}
    </View>
  );
}
const columns = [
  "Mã",
  "Thời gian",
  "Thao tác",
  "Số HĐ",
  "Giá khớp ($)",
  "Lãi/lỗ ($)",
];
function Cells({ values = columns, shade = muted }) {
  return (
    <View style={{ ...row, flex: 1, gap: 10 }}>
      {values.map((v, i) => (
        <T
          key={i}
          f={values !== columns && (i === 0 || i === 5) ? "bold" : "medium"}
          s={values === columns ? 12 : 13}
          c={
            i === 5 ? shade : values === columns || i === 1 ? muted : undefined
          }
          style={{
            flex: [1, 1.65, 1.65, 0.8, 1, 1][i],
            textAlign: i > 2 ? "right" : "left",
          }}
        >
          {v}
        </T>
      ))}
    </View>
  );
}
function Detail({ fill, compact }) {
  const [expanded, toggle] = useState(false);
  const {
    id,
    price,
    action,
    qty,
    side,
    before,
    after,
    closed,
    direction,
    entry,
    result,
    time,
    perp,
  } = fill;
  const dir = direction > 0 ? "Long" : "Short";
  return (
    <View style={{ ...rule, paddingTop: compact ? 12 : 0, gap: 10 }}>
      <B
        on={() => toggle(!expanded)}
        style={{ ...spread, padding: 0, minHeight: 46 }}
        label={"Chi tiết lệnh " + id}
      >
        {!compact ? (
          <Cells
            values={[
              id,
              new Date(time).toLocaleString("vi-VN"),
              action +
                " " +
                dir +
                (action === "Đảo chiều"
                  ? direction > 0
                    ? " → Short"
                    : " → Long"
                  : ""),
              (side > 0 ? "+" : "−") + qty,
              money(price),
              closed ? signed(result) : "—",
            ]}
            shade={closed ? color(result) : muted}
          />
        ) : (
          <>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={{ ...row, gap: 8, flexWrap: "wrap" }}>
                <T f="bold">{id}</T>
                <T s={12} c={muted}>
                  {action} {dir}
                  {action === "Đảo chiều"
                    ? direction > 0
                      ? " → Short"
                      : " → Long"
                    : ""}
                </T>
              </View>
              <T s={12} c={muted}>
                {new Date(time).toLocaleString("vi-VN")}
              </T>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <T c={closed ? color(result) : muted} f="bold">
                {closed ? signed(result) : "—"}
              </T>
              <T s={12} c={muted}>
                {side > 0 ? "Mua" : "Bán"} {qty} × {usd(price)}
              </T>
            </View>
          </>
        )}
        {expanded ? (
          <ChevronUp color={green} size={16} />
        ) : (
          <ChevronDown color={muted} size={16} />
        )}
      </B>
      {expanded && (
        <View
          style={{ backgroundColor: bg, borderRadius: 8, padding: 12, gap: 10 }}
        >
          <Pair name="Nguồn giá" value={perp ? "XYZ" : "IEX"} />
          <Pair name="Vị thế trước → sau" value={before + " → " + after} />
          {closed > 0 ? (
            <>
              <Pair name="Giá vốn bình quân" value={usd(entry)} />
              <Pair name="Số hợp đồng đã chốt" value={String(closed)} />
              <T s={12} c={muted} style={{ lineHeight: 18 }}>
                {dir} · ({money(direction > 0 ? price : entry)} −{" "}
                {money(direction > 0 ? entry : price)}) × {closed} ≈{" "}
                {signed(result)} USD
              </T>
            </>
          ) : (
            <T s={12} c={muted}>
              Lệnh này chỉ mở thêm vị thế nên chưa ghi nhận lãi/lỗ từ giá.
            </T>
          )}
          {!!fill.fee && <Pair name="Phí khớp lệnh" value={usd(fill.fee)} />}
        </View>
      )}
    </View>
  );
}
export default function TradeAnalysis({ account, open }) {
  const [symbol, select] = useState(""),
    [days, range] = useState(0),
    [limit, more] = useState(8);
  const width = useWindowDimensions().width;
  const compact = width < 920;
  const ids = [...new Set(account.history.map((f) => f.id))];
  const selected = ids.includes(symbol) ? symbol : "";
  const a = analyzeTrades(account, { symbol: selected, days });
  const n = a.exits.length;
  if (!ids.length)
    return (
      <View style={{ alignItems: "center", paddingVertical: 18, gap: 10 }}>
        <T c={muted}>Chưa có giao dịch để phân tích.</T>
        <B active on={() => open()}>
          <T c={green}>Mở Trade demo</T>
        </B>
      </View>
    );
  return (
    <>
      <View style={{ ...wrap, gap: 12 }}>
        <View style={{ ...row, gap: 9, flexWrap: "wrap", flexGrow: 1 }}>
          {width >= 500 && <ChartNoAxesCombined color={green} size={20} />}
          <T f="bold" s={width < 380 ? 15 : 18}>
            Phân tích lệnh
          </T>
        </View>
        <TradeSymbolPicker
          history={account.history}
          value={selected}
          on={(v) => {
            select(v);
            more(8);
          }}
        />
        <Options
          items={[
            [7, "7 ngày"],
            [30, "30 ngày"],
            [90, "90 ngày"],
            [0, "Tất cả"],
          ]}
          value={days}
          on={(v) => {
            range(v);
            more(8);
          }}
        />
      </View>
      <View
        style={{
          ...rule,
          flexDirection: compact ? "column" : "row",
          gap: compact ? 16 : 24,
          paddingTop: 18,
        }}
      >
        <View style={{ flex: compact ? undefined : 1.8, minWidth: 0, gap: 15 }}>
          <View style={wrap}>
            <Stat
              name={width < 380 ? "Lãi/lỗ ($)" : "Lãi/lỗ từ giá (USD)"}
              value={n ? signed(a.net) : "—"}
              size={width < 400 ? 19 : 25}
              color={color(a.net)}
            />
            <Stat
              name="Tỷ lệ thắng"
              value={n ? a.winRate.toFixed(1) + "%" : "—"}
              size={width < 400 ? 17 : 21}
            />
            <Stat
              name="Hệ số lợi nhuận"
              value={money(a.profitFactor)}
              size={width < 400 ? 17 : 21}
            />
          </View>
          {n > 0 ? (
            <TradePlot key={selected + ":" + days} exits={a.exits} />
          ) : (
            <T c={muted} s={13}>
              {a.rows.length
                ? "Chưa có lần chốt vị thế trong khoảng này."
                : "Không có lệnh khớp trong khoảng này."}
            </T>
          )}
        </View>
        <View
          style={
            compact
              ? rule
              : {
                  flex: 1,
                  minWidth: 305,
                  borderLeftWidth: 1,
                  borderColor: border,
                  paddingLeft: 24,
                  justifyContent: "center",
                }
          }
        >
          <Breakdown a={a} />
        </View>
      </View>
      <Findings stats={a} compact={width < 1140} />
      {a.rows.length > 0 && (
        <View style={wrap}>
          <T f="bold">Chi tiết khớp lệnh ({a.rows.length})</T>
          <T c={muted} s={12}>
            Lãi/lỗ từ giá · USD
          </T>
        </View>
      )}
      {!compact && !!a.rows.length && (
        <View style={{ ...row, paddingRight: 23 }}>
          <Cells />
        </View>
      )}
      {a.rows.slice(0, limit).map((fill, i) => (
        <Detail
          compact={compact}
          key={[selected, days, fill.time, i].join(":")}
          fill={fill}
        />
      ))}
      {limit < a.rows.length && (
        <B on={() => more(limit + 12)}>
          <T c={green}>Xem thêm lệnh</T>
        </B>
      )}
    </>
  );
}
