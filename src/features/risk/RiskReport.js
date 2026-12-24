import React from "react";
import { View, Pressable } from "react-native";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  LocateFixed,
} from "lucide-react-native";
import { T, B, row, spread, white, muted, border, bg } from "../../ui";
import { green, red } from "../../ui/format";
import { amber, rule, fmt, signed, Pair } from "./RiskUI";
import Plot from "./EnergyPlot";
export default function RiskReport({
  report,
  index,
  setIndex,
  compact,
  stack,
}) {
  const { points, summary } = report,
    last = points.length - 1;
  const peak = points.reduce(
    (best, p, i) => (p.margin > points[best].margin ? i : best),
    0,
  );
  const cursor = Math.min(index ?? peak, last),
    p = points[cursor];
  const blocks = Array.from(
    { length: Math.ceil(points.length / 15) },
    (_, j) => {
      const start = j * 15,
        group = points.slice(start, start + 15);
      const best = group.reduce(
        (i, v, k) => (v.margin > group[i].margin ? k : i),
        0,
      );
      return { i: start + best, alert: group.some((v) => v.alert) };
    },
  );
  const stats = [
    [
      "Tín hiệu trong phiên",
      summary.alert_minutes ? "Có cảnh báo" : "Không cảnh báo",
      summary.alert_minutes ? red : green,
    ],
    ["Độ lệch lớn nhất", signed(points[peak].margin), white],
    ["Thời điểm đỉnh", points[peak].time, white],
    [
      "Đóng cửa",
      summary.close_alert ? "Vượt ngưỡng" : "Dưới ngưỡng",
      summary.close_alert ? red : green,
    ],
  ];
  return (
    <>
      <View style={{ ...row, flexWrap: "wrap", rowGap: 15 }}>
        {stats.map(([label, value, c], i) => (
          <View
            key={label}
            style={{
              width: compact ? "50%" : "25%",
              gap: 5,
              ...(i % (compact ? 2 : 4)
                ? {
                    paddingLeft: compact ? 10 : 18,
                    borderLeftWidth: 1,
                    borderColor: border,
                  }
                : {}),
            }}
          >
            <T s={12} c={muted}>
              {label}
            </T>
            <T f="bold" s={compact ? 15 : 19} c={c}>
              {value}
            </T>
          </View>
        ))}
      </View>
      <View
        style={{
          ...rule,
          paddingTop: compact ? 14 : 18,
          flexDirection: stack ? "column" : "row",
          gap: compact ? 14 : 20,
        }}
      >
        <View style={{ gap: 10, ...(!stack ? { flex: 1, minWidth: 0 } : {}) }}>
          <View style={{ ...spread, gap: 10, flexWrap: "wrap" }}>
            <T s={16} f="bold">
              Diễn biến tín hiệu
            </T>
            <View style={{ ...row, gap: 12, flexWrap: "wrap" }}>
              {[
                ["Năng lượng", green],
                ["Ngưỡng", amber],
                ["Vượt ngưỡng", red],
              ].map(([label, c]) => (
                <View key={label} style={{ ...row, gap: 5 }}>
                  <View
                    style={{
                      width: 12,
                      height: c === red ? 8 : 2,
                      borderRadius: 2,
                      backgroundColor: c,
                      opacity: c === red ? 0.7 : 1,
                    }}
                  />
                  <T s={11} c={muted}>
                    {label}
                  </T>
                </View>
              ))}
            </View>
          </View>
          <Plot {...{ points, index: cursor, setIndex, compact }} />
          <View style={{ gap: 2 }}>
            <View style={spread}>
              <T c={muted} s={12}>
                Từng khoảng 15 phút
              </T>
              <T s={12} c={muted}>
                09:30 – {points[last].time}
              </T>
            </View>
            <View style={{ ...row, gap: compact ? 2 : 3 }}>
              {blocks.map((b, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={"Đỉnh khoảng " + points[b.i].time}
                  onPress={() => setIndex(b.i)}
                  style={({ focused }) => ({
                    flex: 1,
                    height: 30,
                    justifyContent: "center",
                    borderBottomWidth: 2,
                    borderColor:
                      focused || Math.floor(cursor / 15) === i
                        ? white
                        : "transparent",
                  })}
                >
                  <View
                    style={{
                      height: 11,
                      borderRadius: 2,
                      backgroundColor: b.alert ? red : "#435774",
                      opacity: Math.floor(cursor / 15) === i ? 1 : 0.72,
                    }}
                  />
                </Pressable>
              ))}
            </View>
            <T s={11} c={muted} style={{ lineHeight: 17 }}>
              Chọn một khoảng để xem độ lệch cao nhất. Màu đỏ đánh dấu khoảng có
              cảnh báo.
            </T>
          </View>
        </View>
        <View
          style={{
            ...(!stack ? { width: "31%", minWidth: 252 } : {}),
            gap: 15,
            padding: compact ? 12 : 16,
            backgroundColor: bg,
            borderRadius: 10,
            justifyContent: "space-between",
          }}
        >
          <View style={spread}>
            <View style={{ ...row, gap: 6 }}>
              <Clock size={15} color={muted} />
              <T c={muted} s={12}>
                Thời điểm
              </T>
            </View>
            <View style={row}>
              <B
                label="Phút trước"
                on={() => setIndex(Math.max(0, cursor - 1))}
              >
                <ChevronLeft size={17} color={cursor ? white : muted} />
              </B>
              <T f="bold" s={16}>
                {p.time}
              </T>
              <B
                label="Phút sau"
                on={() => setIndex(Math.min(last, cursor + 1))}
              >
                <ChevronRight
                  size={17}
                  color={cursor === last ? muted : white}
                />
              </B>
            </View>
          </View>
          <View style={{ gap: 4 }}>
            <T s={12} c={muted}>
              Độ lệch so với ngưỡng
            </T>
            <T f="heavy" s={27} c={p.alert ? red : white}>
              {signed(p.margin)}
            </T>
            <T s={12} c={p.alert ? red : green}>
              {p.alert ? "Vượt ngưỡng cảnh báo" : "Không vượt ngưỡng"}
            </T>
          </View>
          <View style={{ ...rule, gap: 12 }}>
            <Pair name="Năng lượng" value={fmt(p.energy)} color={green} />
            <Pair name="Ngưỡng" value={fmt(p.threshold)} color={amber} />
          </View>
          <View style={{ ...rule, gap: 5 }}>
            <B
              label="Đến đỉnh"
              on={() => setIndex(peak)}
              active={cursor === peak}
              style={spread}
            >
              <View style={{ ...row, gap: 6 }}>
                <LocateFixed size={15} color={green} />
                <T s={13} c={green}>
                  Đến đỉnh
                </T>
              </View>
              <T s={13} c={green}>
                {points[peak].time}
              </T>
            </B>
            <B
              label="Đến đóng cửa"
              on={() => setIndex(last)}
              active={cursor === last}
              style={spread}
            >
              <T s={13}>Đóng cửa</T>
              <T s={13}>{points[last].time}</T>
            </B>
          </View>
        </View>
      </View>
    </>
  );
}
