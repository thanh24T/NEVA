import React, { useState } from "react";
import { View, Platform } from "react-native";
import Svg, {
  Path,
  Text,
  Rect,
  Defs,
  LinearGradient,
  Stop,
  Circle,
} from "react-native-svg";
import { green, money, tone } from "../ui/format";
export function Spark({ stock, width = 90 }) {
  const color = tone(stock.change);
  const values = stock.data.slice(-48).map((x) => x.c);
  const min = Math.min(...values),
    span = Math.max(...values) - min || 1;
  const d = values
    .map(
      (v, i) =>
        (i ? "L" : "M") +
        (width * i) / (values.length - 1) +
        " " +
        (40 - (35 * (v - min)) / span),
    )
    .join("");
  const id = "fill" + stock.id;
  return (
    <Svg width={width} height={48}>
      <Defs>
        <LinearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity=".26" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Path d={d + "L" + width + " 48H0Z"} fill={"url(#" + id + ")"} />
      <Path
        d={d}
        stroke={color}
        strokeWidth={1.7}
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
function label(b, i, n, r) {
  if (b.t)
    return new Date(b.t).toLocaleString(
      "en-US",
      r < 2
        ? {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "America/New_York",
          }
        : { month: "2-digit", day: "2-digit" },
    );
  if (!r) {
    let m = 570 + Math.floor((390 * i) / n);
    return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0");
  }
  return new Date(
    Date.now() - [0, 7, 30, 90, 365][r] * 86400000 * (1 - i / n),
  ).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}
function aggregate(data, count) {
  if (data.length <= count) return data;
  return Array.from({ length: count }, (_, i) => {
    const slice = data.slice(
      Math.floor((i * data.length) / count),
      Math.floor(((i + 1) * data.length) / count),
    );
    return {
      ...slice[0],
      c: slice[slice.length - 1].c,
      h: Math.max(...slice.map((b) => b.h)),
      l: Math.min(...slice.map((b) => b.l)),
      v: slice.reduce((v, b) => v + b.v, 0),
    };
  });
}
export default function Chart({ data, r, line, height: H, quote }) {
  const [w, width] = useState(0),
    [x, move] = useState(null);
  const W = w - 63,
    bars = aggregate(data, w < 500 ? 52 : 110),
    n = bars.length,
    step = W / n;
  const max = Math.max(quote ?? -Infinity, ...bars.map((b) => b.h)),
    min = Math.min(quote ?? Infinity, ...bars.map((b) => b.l)),
    vol = Math.max(1, ...bars.map((b) => b.v));
  const y = (p) => 18 + ((max - p) / (max - min || 1)) * (H - 110);
  const last = quote ?? bars[n - 1].c,
    idx = Math.min(n - 1, Math.max(0, Math.floor(x / step))),
    b = bars[idx],
    ticks = w < 500 ? 4 : 7;
  const events =
    Platform.OS === "web"
      ? {
          onMouseMove: (e) =>
            move(e.clientX - e.currentTarget.getBoundingClientRect().left),
          onMouseLeave: () => move(null),
        }
      : {
          onTouchStart: (e) => move(e.nativeEvent.locationX),
          onTouchEnd: () => move(null),
        };
  return (
    <View
      style={{ height: H }}
      onLayout={(e) => width(e.nativeEvent.layout.width)}
      {...events}
    >
      {W > 0 && (
        <Svg width={w} height={H} pointerEvents="none">
          {Array.from({ length: 6 }, (_, i) => {
            const p = max - (i * (max - min)) / 5;
            return (
              <React.Fragment key={i}>
                <Path
                  d={"M0 " + y(p) + "h" + W}
                  stroke="#25303e"
                  strokeDasharray="4 4"
                />
                <Text
                  x={w - 3}
                  y={y(p) + 4}
                  textAnchor="end"
                  fontSize={11}
                  fill="#93a1b7"
                >
                  {money(p)}
                </Text>
              </React.Fragment>
            );
          })}
          {Array.from({ length: ticks }, (_, i) => {
            const index = Math.floor((i * (n - 1)) / (ticks - 1)),
              left = index * step;
            return (
              <React.Fragment key={i}>
                <Path
                  d={"M" + left + " 8V" + (H - 28)}
                  stroke="#222c39"
                  strokeDasharray="4 5"
                />
                <Text
                  x={Math.max(20, left)}
                  y={H - 6}
                  textAnchor="middle"
                  fill="#93a1b7"
                  fontSize={11}
                >
                  {label(bars[index], index, n - 1, r)}
                </Text>
              </React.Fragment>
            );
          })}
          {bars.map(({ o, c, h, l, v }, i) => {
            const col = tone(c - o),
              px = (i + 0.5) * step;
            return (
              <React.Fragment key={i}>
                {!line && (
                  <Path
                    d={`M${px} ${y(h)}V${y(l)}M${px - step * 0.32} ${y(Math.max(c, o))}h${step * 0.64}v${Math.max(1, Math.abs(y(o) - y(c)))}h-${step * 0.64}Z`}
                    stroke={col}
                    fill={col}
                    strokeWidth={1}
                  />
                )}
                <Rect
                  x={px - step * 0.35}
                  y={H - 28 - (v / vol) * 52}
                  width={step * 0.7}
                  height={(v / vol) * 52}
                  fill={col}
                  opacity={0.45}
                />
              </React.Fragment>
            );
          })}
          {line && (
            <Path
              d={bars
                .map(
                  (v, i) => (i ? "L" : "M") + (i + 0.5) * step + " " + y(v.c),
                )
                .join("")}
              fill="none"
              stroke={green}
              strokeWidth={2}
            />
          )}
          <Path
            d={"M0 " + y(last) + "H" + W}
            stroke={green}
            opacity={0.75}
            strokeDasharray="4 3"
          />
          <Rect
            x={W}
            y={y(last) - 11}
            width={63}
            height={22}
            rx={4}
            fill={green}
          />
          <Text
            x={W + 31}
            y={y(last) + 4}
            fontSize={12}
            fontWeight="bold"
            textAnchor="middle"
            fill="#08151a"
          >
            {money(last)}
          </Text>
          {x != null && (
            <>
              <Path
                d={"M" + (idx + 0.5) * step + " 0V" + (H - 28)}
                stroke="#aab7c9"
                strokeDasharray="3 4"
              />
              <Circle cx={(idx + 0.5) * step} cy={y(b.c)} r={4} fill="white" />
              <Rect width={w} height={25} fill="#202e40" rx={5} />
              <Text x={6} y={17} fontSize={w < 390 ? 10 : 12} fill="white">
                {label(b, idx, n - 1, r) +
                  "   O " +
                  money(b.o) +
                  "   H " +
                  money(b.h) +
                  "   L " +
                  money(b.l) +
                  "   C " +
                  money(b.c)}
              </Text>
            </>
          )}
        </Svg>
      )}
    </View>
  );
}
