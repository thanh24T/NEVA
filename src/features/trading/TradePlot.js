import React, { useState } from "react";
import { View, Pressable } from "react-native";
import Svg, {
  Path,
  Line,
  Circle,
  Rect,
  Defs,
  LinearGradient,
  Stop,
} from "react-native-svg";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { B, T, row, spread, muted, border, bg } from "../../ui";
import { green, red, money } from "../../ui/format";
import { signed } from "./TradingUI";

export default function TradePlot({ exits }) {
  const [width, measure] = useState(0),
    [bars, mode] = useState(false),
    [selected, choose] = useState(null);
  const data = exits.slice().reverse();
  let total = 0;
  const values = data.map((f) => {
    total += f.result;
    return bars ? f.result : total;
  });
  const last = data.length - 1;
  const index = selected === null ? last : Math.min(last, selected);
  const fill = data[index];
  const high = Math.max(0, ...values),
    low = Math.min(0, ...values);
  const y = (v) => (high === low ? 81 : 12 + (138 * (high - v)) / (high - low));
  const step = Math.max(0, width - 12) / data.length;
  const x = (i) => 6 + step * (bars ? i + 0.5 : i + 1);
  const shade = (n) => (n === 0 ? muted : n > 0 ? green : red);
  const line =
    "M6 " + y(0) + values.map((v, i) => " L" + x(i) + " " + y(v)).join("");
  const accent = shade(total);
  const levels =
    high === low ? [0] : [high, low, ...(y(0) > 33 && y(0) < 129 ? [0] : [])];
  const bar = Math.min(32, step * 0.65);
  const navigate = (delta, Icon, label) => (
    <B
      label={label}
      style={{ backgroundColor: bg, padding: 8 }}
      on={() => choose((index + delta + data.length) % data.length)}
    >
      <Icon size={16} color={muted} />
    </B>
  );
  return (
    <View style={{ gap: 8 }}>
      <View style={{ ...spread, flexWrap: "wrap", gap: 5 }}>
        <View
          style={{ ...row, backgroundColor: bg, borderRadius: 8, padding: 3 }}
        >
          {["Lũy kế", "Từng lệnh"].map((title, i) => (
            <B
              key={title}
              active={bars === !!i}
              on={() => mode(!!i)}
              style={{ paddingVertical: 6, paddingHorizontal: 10 }}
            >
              <T s={12} c={bars === !!i ? green : muted}>
                {title}
              </T>
            </B>
          ))}
        </View>
        <T s={12} c={muted}>
          {data.length} lần chốt
        </T>
      </View>
      <View style={{ ...row, gap: 9 }}>
        <View
          style={{
            height: 162,
            justifyContent: "space-between",
            paddingVertical: 4,
          }}
        >
          {levels.map((v) => (
            <T key={v} s={11} c={muted} style={{ opacity: 0 }}>
              {money(v)}
            </T>
          ))}
          {levels.map((v) => (
            <T
              key={"tick" + v}
              s={11}
              c={muted}
              style={{ position: "absolute", right: 0, top: y(v) - 7 }}
            >
              {money(v)}
            </T>
          ))}
        </View>
        <Pressable
          accessibilityLabel="Chọn lần chốt trên biểu đồ"
          onLayout={(e) => measure(e.nativeEvent.layout.width)}
          style={{ flex: 1, height: 162 }}
          onPress={(e) =>
            choose(
              Math.max(
                0,
                Math.min(
                  last,
                  Math.round(
                    (e.nativeEvent.locationX - 6) / step - (bars ? 0.5 : 1),
                  ),
                ),
              ),
            )
          }
        >
          {width > 0 && (
            <View pointerEvents="none">
              <Svg width={width} height={162}>
                <Defs>
                  <LinearGradient id="fillTrade" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={accent} stopOpacity={0.22} />
                    <Stop offset="1" stopColor={accent} stopOpacity={0.02} />
                  </LinearGradient>
                </Defs>
                {[12, 46.5, 81, 115.5, 150].map((h) => (
                  <Line
                    key={h}
                    x1={0}
                    x2={width}
                    y1={h}
                    y2={h}
                    stroke={border}
                    strokeDasharray="3 4"
                  />
                ))}
                <Line
                  x1={0}
                  x2={width}
                  y1={y(0)}
                  y2={y(0)}
                  stroke={muted}
                  strokeOpacity={0.65}
                />
                {bars ? (
                  values.map((v, i) => (
                    <Rect
                      key={i}
                      x={x(i) - bar / 2}
                      width={bar}
                      height={Math.max(2, Math.abs(y(v) - y(0)))}
                      y={
                        v > 0
                          ? Math.min(y(v), y(0) - 2)
                          : v < 0
                            ? y(0)
                            : y(0) - 1
                      }
                      fill={shade(v)}
                      rx={Math.min(2, bar / 2)}
                      opacity={index === i ? 1 : 0.78}
                    />
                  ))
                ) : (
                  <>
                    <Path
                      d={
                        line +
                        " L" +
                        x(last) +
                        " " +
                        y(0) +
                        " L6 " +
                        y(0) +
                        " Z"
                      }
                      fill="url(#fillTrade)"
                    />
                    <Path
                      d={line}
                      stroke={accent}
                      strokeWidth={2}
                      fill="none"
                    />
                    {step > 12 &&
                      values.map((v, i) => (
                        <Circle
                          key={i}
                          cx={x(i)}
                          cy={y(v)}
                          r={3}
                          fill={shade(data[i].result)}
                          stroke={bg}
                        />
                      ))}
                  </>
                )}
                <Line
                  x1={x(index)}
                  x2={x(index)}
                  y1={0}
                  y2={162}
                  stroke={muted}
                  strokeDasharray="3 4"
                />
                <Circle
                  cx={x(index)}
                  cy={y(values[index])}
                  r={5}
                  fill={shade(values[index])}
                  stroke={bg}
                  strokeWidth={2}
                />
              </Svg>
            </View>
          )}
        </Pressable>
      </View>
      <View style={{ ...row, gap: 7 }}>
        {navigate(-1, ChevronLeft, "Lần chốt trước")}
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ ...spread, flexWrap: "wrap", gap: 3 }}>
            <T s={12} f="bold">
              #{index + 1} {fill.id} {fill.direction > 0 ? "Long" : "Short"}
            </T>
            <T f="bold" s={13} c={shade(fill.result)}>
              {signed(fill.result)} USD
            </T>
          </View>
          <View style={{ ...spread, flexWrap: "wrap", gap: 3 }}>
            <T s={11} c={muted}>
              {new Date(fill.time).toLocaleString("vi-VN")}
            </T>
            {!bars && (
              <T s={11} c={muted}>
                Lũy kế {signed(values[index])}
              </T>
            )}
          </View>
        </View>
        {navigate(1, ChevronRight, "Lần chốt tiếp theo")}
      </View>
    </View>
  );
}
