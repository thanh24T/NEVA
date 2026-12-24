import React, { useState } from "react";
import { View, Pressable, Platform } from "react-native";
import Svg, {
  Path,
  Circle,
  Rect,
  Text as Label,
  Defs,
  ClipPath,
} from "react-native-svg";
import { white, muted, border, bg } from "../../ui";
import { green, red } from "../../ui/format";
import { amber } from "./RiskUI";

export default function Plot({ points, index, setIndex, compact }) {
  const [w, resize] = useState(0);
  const h = compact ? 214 : 249,
    left = 19,
    right = w - 35,
    bottom = h - 27,
    top = 28;
  const high = Math.ceil(
    Math.max(...points.map((p) => Math.max(p.energy, p.threshold))),
  );
  const low = Math.min(
    high - 1,
    Math.floor(Math.min(...points.map((p) => Math.min(p.energy, p.threshold)))),
  );
  const last = points.length - 1;
  const x = (i) => left + (i * (right - left)) / Math.max(1, last);
  const y = (n) => top + ((high - n) * (bottom - top)) / (high - low);
  const line = (k) =>
    points.map((p, i) => (i ? "L" : "M") + x(i) + " " + y(p[k])).join("");
  const energy = line("energy"),
    threshold = line("threshold");
  const p = points[index],
    cx = x(index),
    label = Math.min(right - 26, Math.max(left + 12, cx));
  const gap = Math.ceil((last * 57) / Math.max(1, right - left));
  const step = Math.max(60, Math.ceil(gap / 60) * 60);
  const ticks = [0];
  for (let i = step - 1; i < last - gap; i += step) ticks.push(i);
  if (last) ticks.push(last);
  const rows = (high - low) % 5 === 0 ? 5 : Math.min(6, high - low);
  return (
    <Pressable
      accessibilityLabel="Chọn phút trên biểu đồ năng lượng"
      onLayout={(e) => resize(e.nativeEvent.layout.width)}
      style={{
        height: h,
        ...(Platform.OS === "web" ? { cursor: "crosshair" } : {}),
      }}
      onPress={(e) =>
        setIndex(
          Math.max(
            0,
            Math.min(
              last,
              Math.round(
                ((e.nativeEvent.locationX - left) * last) / (right - left),
              ),
            ),
          ),
        )
      }
    >
      {w > 90 && (
        <View pointerEvents="none">
          <Svg width={w} height={h}>
            <Defs>
              <ClipPath id="overThreshold">
                <Path
                  d={threshold + " L" + right + " " + top + " H" + left + " Z"}
                />
              </ClipPath>
            </Defs>
            {Array.from({ length: rows + 1 }, (_, i) => {
              const v = high - ((high - low) * i) / rows;
              return (
                <React.Fragment key={i}>
                  <Path
                    d={"M" + left + " " + y(v) + "H" + right}
                    stroke={border}
                    strokeDasharray="3 4"
                  />
                  <Label
                    x={w - 1}
                    y={y(v) + 4}
                    textAnchor="end"
                    fill={muted}
                    fontSize={11}
                  >
                    {Number(v.toFixed(1))}
                  </Label>
                </React.Fragment>
              );
            })}
            {ticks.map((j) => {
              return (
                <React.Fragment key={j}>
                  <Path
                    d={"M" + x(j) + " " + top + "V" + bottom}
                    stroke={border}
                    opacity={0.6}
                  />
                  <Label
                    x={x(j)}
                    y={h - 5}
                    textAnchor="middle"
                    fill={muted}
                    fontSize={11}
                  >
                    {points[j].time}
                  </Label>
                </React.Fragment>
              );
            })}
            <Path
              d={energy + " L" + right + " " + bottom + " H" + left + " Z"}
              fill={red}
              opacity={0.24}
              clipPath="url(#overThreshold)"
            />
            <Path
              d={threshold}
              fill="none"
              stroke={amber}
              strokeWidth={1.4}
              strokeLinejoin="round"
            />
            <Path
              d={energy}
              fill="none"
              stroke={green}
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
            <Path
              d={"M" + cx + " 21V" + bottom}
              stroke={muted}
              strokeDasharray="3 3"
            />
            <Circle
              cx={cx}
              cy={y(p.threshold)}
              r={4}
              fill={amber}
              stroke={bg}
              strokeWidth={1.5}
            />
            <Circle
              cx={cx}
              cy={y(p.energy)}
              r={4.5}
              fill={p.alert ? red : green}
              stroke={white}
              strokeWidth={1.4}
            />
            <Rect
              x={label - 25}
              y={0}
              width={50}
              height={20}
              rx={4}
              fill="#304155"
            />
            <Label
              x={label}
              y={14}
              textAnchor="middle"
              fill={white}
              fontSize={11}
            >
              {p.time}
            </Label>
          </Svg>
        </View>
      )}
    </Pressable>
  );
}
