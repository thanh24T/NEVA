import { stocks } from "../../shared/instruments";
import { execution, freshPerp } from "../../shared/trading";
import React from "react";
import { View, Pressable } from "react-native";
import {
  Star,
  ChartCandlestick,
  ChartLine,
  Maximize,
  Minimize,
  ChevronDown,
} from "lucide-react-native";
import Chart from "../charts/liveChart";
import { green, money, tone } from "../ui/format";
import { T, B, Logo, Action, Change, row, spread, box, muted } from "../ui";
import { Stats } from "../features/trading/MarketStrip";
export default function ChartPanel({
  layout,
  instrument,
  controls,
  page,
  show,
  toggle,
  jump,
  data,
  error,
}) {
  const { deskWeb, mobile, stack, big, w, h } = layout;
  const { a, id, perp, directory, watch, xyzReady, hasContract } = instrument;
  const { r, range, line, expand, setLine, side } = controls;
  const quote = perp && freshPerp(a) ? execution(a, side) : null;
  const quoteSide = side === 1 ? "Ask" : "Bid";
  const tradePrice = perp && a.last > 0;
  const px = quote ?? (tradePrice ? a.last : null);
  const displayed = px ? { ...a, p: px, change: (px / a.prev - 1) * 100 } : a;
  const priceLabel = perp ? (
    <T s={11} c={muted}>
      {quote
        ? quoteSide + " · " + new Date(a.quoteTime).toLocaleTimeString("vi-VN")
        : tradePrice
          ? "Khớp " + new Date(a.lastTime).toLocaleTimeString("vi-VN")
          : "Giá đánh dấu"}
    </T>
  ) : null;
  return (
    (page === 0 || a.p > 0) && (
      <View
        style={{
          ...box,
          borderRadius: deskWeb ? 8 : 12,
          padding: mobile ? 12 : deskWeb ? 14 : 16,
          flex: deskWeb
            ? 1
            : stack || big || (page && w < 1160)
              ? undefined
              : 1,
          minWidth: 0,
          gap: deskWeb ? 9 : 11,
        }}
      >
        <View style={{ ...spread, flexWrap: "wrap", gap: 6 }}>
          <View style={{ ...row, gap: 9 }}>
            <Logo a={a} size={deskWeb ? 34 : 42} />
            <Pressable onPress={() => show("search")}>
              <View style={{ ...row, gap: 6 }}>
                <T s={19} f="heavy">
                  {id}
                  {perp ? " · PERP" : ""}
                </T>
                <ChevronDown color={muted} size={16} />
              </View>
              <T s={12} c={muted}>
                {a.name}
              </T>
            </Pressable>
            {(!perp ||
              stocks.some((x) => x.id === id) ||
              directory?.has(id)) && (
              <B label="Theo dõi mã" on={() => toggle(a)}>
                <Star
                  size={18}
                  color="#ffc457"
                  fill={watch.includes(id) ? "#ffc457" : "none"}
                />
              </B>
            )}
          </View>
          {!mobile && (
            <View style={{ ...row, gap: 10 }}>
              {priceLabel}
              <T s={deskWeb && w < 850 ? 20 : 24} f="heavy">
                {displayed.p > 0 ? "$" + money(displayed.p) : "—"}
              </T>
              <Change a={displayed} />
            </View>
          )}
          {page === 0 && !mobile && xyzReady && hasContract && (
            <Action title="Giao dịch thử" on={() => jump(1)} />
          )}
        </View>
        {mobile && (
          <View style={{ ...row, gap: 10, flexWrap: "wrap" }}>
            <T f="heavy" s={mobile ? 26 : 32}>
              {displayed.p > 0 ? "$" + money(displayed.p) : "—"}
            </T>
            <Change a={displayed} />
            {priceLabel}
            <T c={tone(displayed.change)} s={13}>
              {displayed.change > 0 ? "+" : ""}
              {Number.isFinite(displayed.change)
                ? money(
                    displayed.p - displayed.p / (1 + displayed.change / 100),
                  ) + " USD"
                : "—"}
            </T>
          </View>
        )}
        {data && <Stats data={data} />}
        <View style={spread}>
          <View style={row}>
            {["1D", "1W", "1M", "3M", "1Y"].map((t, i) => (
              <B
                key={t}
                active={r === i}
                on={() => range(i)}
                style={{ paddingHorizontal: mobile ? 7 : 14 }}
              >
                <T c={r === i ? green : muted} s={13}>
                  {t}
                </T>
              </B>
            ))}
          </View>
          <View style={row}>
            {[ChartCandlestick, ChartLine, big ? Minimize : Maximize].map(
              (Icon, i) => (
                <B
                  key={i}
                  label={["Nến", "Đường", big ? "Thu nhỏ" : "Phóng to"][i]}
                  active={i === Number(line)}
                  on={() => (i === 2 ? expand(!big) : setLine(!!i))}
                  style={{ padding: mobile ? 5 : 8 }}
                >
                  <Icon size={18} color={i === Number(line) ? green : muted} />
                </B>
              ),
            )}
          </View>
        </View>
        {data ? (
          <Chart
            key={(perp ? "perp/" : "stock/") + id}
            quote={quote}
            quoteSide={quoteSide}
            drawingTools={perp}
            symbol={id}
            data={data}
            line={line}
            r={r}
            height={
              deskWeb
                ? "fill"
                : big
                  ? Math.max(380, h - 360)
                  : mobile
                    ? page
                      ? 236
                      : 286
                    : page
                      ? Math.min(470, Math.max(310, h - 560))
                      : Math.max(286, Math.min(430, h - 620))
            }
          />
        ) : (
          <T c={muted}>
            {error
              ? "Không tải được lịch sử giá. Thử lại sau."
              : "Đang tải biểu đồ " + id + "…"}
          </T>
        )}
        {mobile && !page && xyzReady && hasContract && (
          <Action title="Giao dịch thử" on={() => jump(1)} />
        )}
      </View>
    )
  );
}
