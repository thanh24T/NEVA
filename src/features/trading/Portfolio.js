import { positionMargin } from "../../../shared/trading";
import React from "react";
import { View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { ArrowUpRight, Wallet } from "lucide-react-native";
import { T, B, row, spread, white, muted, border, tint } from "../../ui";
import { tone, green } from "../../ui/format";
import { surface, rule, usd, signed, blue, amber, Stat } from "./TradingUI";
import { Ledger } from "./Ledger";
import { analyzeTrades } from "../../../shared/tradeAnalysis";

function Allocation({ free, margin, balance, positions, syncFailed, account }) {
  const history = React.useMemo(() => analyzeTrades(account), [account]);
  const closed = !positions.length && history.exits.length > 0;
  const percentage = balance > 0 ? (margin * 100) / balance : null;
  const usage =
    percentage === null
      ? "—"
      : margin === 0
        ? "0%"
        : percentage < 0.01
          ? "<0.01%"
          : percentage.toFixed(percentage < 1 ? 2 : 1) + "%";
  const long = positions.reduce(
    (n, p) => n + (p.size > 0 ? positionMargin(p) : 0),
    0,
  );
  const parts = closed
    ? [0, ...history.sides.map((s) => s.count)]
    : [Math.max(0, free), long, Math.max(0, margin - long)];
  const total = parts.reduce((s, v) => s + v, 0) || 1;
  const colors = [green, blue, amber];
  let start = 0;
  return (
    <View
      testID="allocation"
      style={{ ...surface, justifyContent: "space-between" }}
    >
      <View style={{ ...spread, flexWrap: "wrap", gap: 5 }}>
        <T f="bold" s={17}>
          {closed ? "Kết quả đã chốt" : "Phân bổ vốn"}
        </T>
        <T s={12} c={syncFailed ? amber : muted}>
          {syncFailed
            ? "Chưa đồng bộ · Đang thử lại"
            : positions.length
              ? positions.length + " vị thế mở"
              : "Không có vị thế mở"}
        </T>
      </View>
      <View style={{ ...row, gap: 16 }}>
        <View style={{ alignItems: "center", justifyContent: "center" }}>
          <Svg width={116} height={116} viewBox="0 0 116 116">
            <Circle
              cx={58}
              cy={58}
              r={49}
              fill="none"
              stroke={border}
              strokeWidth={12}
            />
            {parts.map((v, i) => {
              const length = (v / total) * 2 * Math.PI * 49,
                offset = start;
              start += length;
              return v > 0 ? (
                <Circle
                  key={i}
                  cx={58}
                  cy={58}
                  r={49}
                  strokeWidth={12}
                  stroke={colors[i]}
                  fill="none"
                  strokeDasharray={[length, 2 * Math.PI * 49]}
                  strokeDashoffset={-offset}
                  transform="rotate(-90 58 58)"
                />
              ) : null;
            })}
          </Svg>
          <View style={{ position: "absolute", alignItems: "center" }}>
            <T f="heavy" s={usage.length > 5 ? 15 : 18}>
              {closed ? history.exits.length : usage}
            </T>
            <T c={muted} s={11}>
              {closed ? "Lần chốt" : "Ký quỹ"}
            </T>
          </View>
        </View>
        <View style={{ flex: 1, gap: 12 }}>
          {["Khả dụng", "Long", "Short"].map((l, i) => (
            <View key={l} style={{ ...spread, flexWrap: "wrap" }}>
              <View style={{ ...row, gap: 6 }}>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: colors[i],
                  }}
                />
                <T c={muted} s={12}>
                  {closed && i > 0
                    ? l + " (" + history.sides[i - 1].count + ")"
                    : l}
                </T>
              </View>
              {closed && i > 0 ? (
                <T
                  s={13}
                  c={
                    history.sides[i - 1].net
                      ? tone(history.sides[i - 1].net)
                      : muted
                  }
                >
                  {signed(history.sides[i - 1].net)} USD
                </T>
              ) : (
                <T s={13}>{usd(i ? parts[i] : free)}</T>
              )}
            </View>
          ))}
        </View>
      </View>
      {closed && (
        <T s={11} c={muted}>
          Lãi/lỗ đã chốt theo chiều vị thế, trước phí và funding. Tối đa 200 bản
          ghi gần nhất.
        </T>
      )}
      <View style={{ ...spread, ...rule }}>
        <T c={muted} s={13}>
          Tổng ký quỹ
        </T>
        <View style={{ ...row, gap: 10 }}>
          {closed && (
            <T c={muted} s={12}>
              {usage}
            </T>
          )}
          <T f="bold" s={13}>
            {usd(margin)}
          </T>
        </View>
      </View>
    </View>
  );
}
export function Portfolio(props) {
  const { balance, account, pnl, open, stack } = props;
  const realized = account.cash - 100000,
    gain = balance - 100000;
  return (
    <>
      <View style={{ flexDirection: stack ? "column" : "row", gap: 14 }}>
        <View
          style={{
            ...surface,
            flex: stack ? undefined : 1,
            padding: 22,
            justifyContent: "space-between",
          }}
        >
          <View style={spread}>
            <View style={{ ...row, gap: 9 }}>
              <Wallet color={green} size={20} />
              <T c={muted}>Tài sản ròng (USD)</T>
            </View>
            <B on={() => open()} style={{ backgroundColor: tint }}>
              <T s={12} c={green}>
                Giao dịch
              </T>
              <ArrowUpRight size={15} color={green} />
            </B>
          </View>
          <View style={{ ...row, gap: 12, flexWrap: "wrap" }}>
            <T f="heavy" s={32}>
              {usd(balance)}
            </T>
            <T c={tone(gain)}>{signed(gain / 1000)}%</T>
          </View>
          <View style={{ ...spread, ...rule, flexWrap: "wrap", gap: 16 }}>
            {["Vốn ban đầu", "Lãi/lỗ đã chốt", "Lãi/lỗ mở", "Tổng lãi/lỗ"].map(
              (name, i) => (
                <Stat
                  key={name}
                  half={props.w < 610}
                  name={name}
                  value={i ? signed([0, realized, pnl, gain][i]) : usd(100000)}
                  color={i ? tone([0, realized, pnl, gain][i]) : white}
                />
              ),
            )}
          </View>
        </View>
        <View style={{ width: stack ? "100%" : "36%" }}>
          <Allocation {...props} />
        </View>
      </View>
      <View style={{ flexDirection: stack ? "column" : "row", gap: 14 }}>
        <Ledger {...props} portfolio mobile={stack} />
      </View>
    </>
  );
}
