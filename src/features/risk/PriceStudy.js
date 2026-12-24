import React, { useEffect, useState } from "react";
import { View } from "react-native";
import Svg, { Path, Text as Label } from "react-native-svg";
import { Activity } from "lucide-react-native";
import { T, B, row, spread, muted, border } from "../../ui";
import { green, red } from "../../ui/format";
import { getPriceHistory } from "../../api/risk";
import { Heading, money, pct } from "./RiskUI";
export default function PriceStudy({ asset, compact }) {
  const [revision, retry] = useState(0);
  const [period, change] = useState(3),
    [series, set] = useState(null),
    [w, size] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    set(null);
    getPriceHistory(asset.id, period, abort.signal)
      .then((b) => {
        if (!abort.signal.aborted) set(b);
      })
      .catch(() => {
        if (!abort.signal.aborted) set([]);
      });
    return () => abort.abort();
  }, [asset.id, period, revision]);
  const bars = series || [],
    n = bars.length,
    h = compact ? 214 : 285;
  const top = Math.max(...bars.map((b) => b.h)),
    bottom = Math.min(...bars.map((b) => b.l)),
    maxV = Math.max(1, ...bars.map((b) => b.v));
  const step = (w - 57) / n,
    y = (v) => 10 + ((top - v) * (h - 78)) / (top - bottom || 1);
  return (
    <View style={{ gap: 12 }}>
      <Heading icon={Activity} title="Giá và khối lượng">
        <View style={row}>
          {[
            ["1 tháng", 2],
            ["3 tháng", 3],
            ["1 năm", 4],
          ].map(([name, i]) => (
            <B key={i} on={() => change(i)} active={i === period}>
              <T s={12} c={i === period ? green : muted}>
                {name}
              </T>
            </B>
          ))}
        </View>
      </Heading>
      <View
        onLayout={(e) => size(e.nativeEvent.layout.width)}
        style={{ height: h, justifyContent: "center", alignItems: "center" }}
      >
        {n && w > 60 ? (
          <Svg width={w} height={h}>
            {[0, 1, 2, 3, 4].map((i) => {
              const price = top - ((top - bottom) * i) / 4;
              return (
                <React.Fragment key={i}>
                  <Path d={"M0 " + y(price) + "H" + (w - 54)} stroke={border} />
                  <Label x={w - 48} y={y(price) + 4} fill={muted} fontSize={11}>
                    {money(price)}
                  </Label>
                </React.Fragment>
              );
            })}
            {bars.map((b, i) => {
              const x = step * (i + 0.5),
                color = b.c >= b.o ? green : red;
              return (
                <React.Fragment key={b.t}>
                  <Path
                    d={"M" + x + " " + y(b.h) + "V" + y(b.l)}
                    stroke={color}
                    strokeWidth={Math.min(1, step)}
                  />
                  <Path
                    d={
                      "M" +
                      x +
                      " " +
                      y(Math.max(b.o, b.c)) +
                      "V" +
                      Math.max(y(Math.max(b.o, b.c)) + 1, y(Math.min(b.o, b.c)))
                    }
                    stroke={color}
                    strokeWidth={step * 0.72}
                  />
                  <Path
                    d={"M" + x + " " + (h - 19) + "v-" + (40 * b.v) / maxV}
                    stroke={color}
                    opacity={0.56}
                    strokeWidth={step * 0.72}
                  />
                  {x < w - 90 && i % Math.ceil(n / (compact ? 4 : 7)) === 0 && (
                    <Label x={x} y={h - 3} fill={muted} fontSize={10}>
                      {b.t.slice(5, 10).split("-").reverse().join("/")}
                    </Label>
                  )}
                </React.Fragment>
              );
            })}
          </Svg>
        ) : (
          <View style={{ gap: 10, alignItems: "center" }}>
            <T c={muted}>
              {series ? "Chưa có dữ liệu giá IEX" : "Đang tải biểu đồ…"}
            </T>
            {series && (
              <B active on={() => retry((v) => v + 1)}>
                <T c={green}>Tải lại biểu đồ</T>
              </B>
            )}
          </View>
        )}
      </View>
      {n > 0 && (
        <View style={{ ...spread, flexWrap: "wrap", gap: 8 }}>
          <T c={muted} s={12}>
            IEX · USD
          </T>
          <T c={green} s={12}>
            Cao {money(top)}
          </T>
          <T c={red} s={12}>
            Thấp {money(bottom)}
          </T>
          <T s={12}>
            Biến động {pct({ change: 100 * (bars[n - 1].c / bars[0].o - 1) })}
          </T>
        </View>
      )}
    </View>
  );
}
