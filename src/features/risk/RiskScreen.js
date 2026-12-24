import React, { useState } from "react";
import { View, useWindowDimensions, ActivityIndicator } from "react-native";
import {
  Activity,
  CalendarDays,
  ChevronDown,
  Mail,
  ChartCandlestick,
  ScanLine,
} from "lucide-react-native";
import { T, B, Logo, row, spread, white, muted, border, bg } from "../../ui";
import { green, red } from "../../ui/format";
import { amber, card, rule, money, pct, shade } from "./RiskUI";
import MarketRail from "./MarketRail";
import PriceStudy from "./PriceStudy";
import { useRiskAnalysis } from "./useRiskAnalysis";
import RiskReport from "./RiskReport";

const wrap = { ...spread, flexWrap: "wrap", gap: 10 };
function Quote({ q, chooseAsset, compact, live, busy, supported, onStart }) {
  const day = q.session;
  const disabled = busy || !supported;
  return (
    <View style={{ ...card, gap: 14, padding: compact ? 12 : 18 }}>
      <View style={wrap}>
        <View
          style={{
            ...row,
            flexWrap: "wrap",
            gap: compact ? 12 : 24,
            flex: 1,
            minWidth: compact ? "100%" : 250,
            justifyContent: compact ? "space-between" : "flex-start",
          }}
        >
          <B
            label="Tìm mã cổ phiếu"
            on={chooseAsset}
            style={{ padding: 0, maxWidth: "100%", gap: 10 }}
          >
            <Logo a={q} size={compact ? 32 : 40} />
            <View style={{ gap: 2, flexShrink: 1 }}>
              <View style={{ ...row, gap: 6 }}>
                <T s={compact ? 17 : 20} f="heavy">
                  {q.id}
                </T>
                <ChevronDown size={15} color={muted} />
              </View>
              <T s={12} c={muted}>
                {q.name}
              </T>
            </View>
          </B>
          <View
            style={{
              ...row,
              gap: 9,
              ...(!compact
                ? { borderLeftWidth: 1, borderColor: border, paddingLeft: 24 }
                : {}),
            }}
          >
            <T s={compact ? 19 : 24} f="bold">
              {q.p > 0 ? "$" + money(q.p) : "—"}
            </T>
            <T f="bold" s={13} c={shade(q)}>
              {pct(q)}
            </T>
          </View>
        </View>
        {!compact && (
          <View style={{ ...row, gap: 6 }}>
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: live ? green : amber,
              }}
            />
            <T s={12} c={muted}>
              {live ? "Alpaca IEX" : "IEX ngoại tuyến"}
            </T>
          </View>
        )}
        <B
          on={disabled ? undefined : onStart}
          style={{
            backgroundColor: disabled ? border : green,
            minHeight: 42,
            paddingHorizontal: 16,
            ...(compact ? { width: "100%" } : {}),
          }}
        >
          {busy ? (
            <ActivityIndicator size="small" color={green} />
          ) : (
            <ScanLine size={18} color={disabled ? muted : bg} />
          )}
          <T f="bold" c={disabled ? muted : bg}>
            {busy ? "Đang phân tích…" : "Tiến hành phân tích"}
          </T>
        </B>
      </View>
      <View style={{ ...row, ...rule, flexWrap: "wrap", rowGap: 12 }}>
        {[
          ["Mở cửa", money(day?.o)],
          ["Cao nhất", money(day?.h), green],
          ["Thấp nhất", money(day?.l), red],
          ["Đóng trước", money(q.prev)],
          ["Khối lượng", day?.v?.toLocaleString("vi-VN") || "—"],
          [
            "Giờ khớp IEX",
            q.time ? new Date(q.time).toLocaleTimeString("vi-VN") : "—",
            live ? white : muted,
          ],
        ].map(([name, v, c]) => (
          <View
            key={name}
            style={{ width: compact ? "33.33%" : "16.66%", gap: 4 }}
          >
            <T s={12} c={muted}>
              {name}
            </T>
            <T s={compact ? 12 : 14} f="bold" c={c || white}>
              {v}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function RiskScreen({
  asset,
  chooseAsset,
  quotes,
  select,
  live,
}) {
  const { width } = useWindowDimensions(),
    wide = width >= 1150,
    stack = width < 920,
    compact = width < 760;
  const {
    job,
    index,
    setIndex,
    busy,
    start,
    supported,
    report,
    sessionDay,
    mail,
    delivery,
  } = useRiskAnalysis(asset);
  const [price, showPrice] = useState(false);
  const q = quotes.find((v) => v.id === asset.id) || asset;
  const signals = !!report && !price;
  return (
    <View
      style={{
        flexDirection: wide ? "row" : "column",
        alignItems: "stretch",
        gap: compact ? 8 : 14,
      }}
    >
      <MarketRail {...{ quotes, asset, select, wide }} />
      <View
        style={{
          ...(wide ? { flex: 1, minWidth: 0 } : {}),
          gap: compact ? 10 : 12,
        }}
      >
        <Quote
          {...{ q, chooseAsset, compact, live, busy, supported }}
          onStart={() => {
            showPrice(false);
            start();
          }}
        />
        {(!supported || busy || (job?.message && !job.report?.analysis)) && (
          <T s={13} c={amber}>
            {supported
              ? job.message
              : "Chọn một mã trong danh sách để phân tích."}
          </T>
        )}
        <View
          testID="risk-report-panel"
          style={{
            ...card,
            flexGrow: wide ? 1 : 0,
            padding: compact ? 12 : 18,
            paddingTop: 0,
            gap: compact ? 14 : 18,
          }}
        >
          <View
            style={{
              ...wrap,
              borderBottomWidth: 1,
              borderColor: border,
              paddingBottom: compact ? 10 : 0,
            }}
          >
            {report ? (
              <View style={{ ...row, gap: compact ? 12 : 22 }}>
                {[
                  [Activity, "Tín hiệu phiên"],
                  [ChartCandlestick, "Biểu đồ giá"],
                ].map(([Icon, label], i) => {
                  const active = i === 0 ? signals : !signals;
                  const c = active ? green : muted;
                  return (
                    <B
                      key={label}
                      on={() => showPrice(!!i)}
                      style={{
                        borderRadius: 0,
                        borderBottomWidth: 2,
                        borderColor: active ? green : "transparent",
                        paddingHorizontal: 0,
                        paddingVertical: compact ? 10 : 14,
                        gap: 5,
                      }}
                    >
                      <Icon color={c} size={16} />
                      <T f="bold" c={c} s={13}>
                        {label}
                      </T>
                    </B>
                  );
                })}
              </View>
            ) : (
              <View
                style={{
                  ...row,
                  gap: 8,
                  paddingTop: 14,
                  paddingBottom: compact ? 0 : 14,
                }}
              >
                <ChartCandlestick size={18} color={green} />
                <T s={16} f="bold">
                  Diễn biến giá
                </T>
              </View>
            )}
            {supported && (
              <View style={{ ...row, gap: 7, maxWidth: "100%", flexShrink: 1 }}>
                <CalendarDays color={muted} size={15} />
                <T
                  c={sessionDay ? white : muted}
                  s={12}
                  style={{ flexShrink: 1, lineHeight: 18 }}
                >
                  {sessionDay
                    ? (signals ? "" : "Phiên phân tích ") +
                      sessionDay.split("-").reverse().join("/") +
                      " · Giờ New York"
                    : "Phân tích phiên gần nhất đủ dữ liệu"}
                </T>
              </View>
            )}
          </View>
          {signals ? (
            <RiskReport {...{ report, index, setIndex, compact, stack }} />
          ) : (
            <>
              <PriceStudy {...{ asset, compact }} />
              <View style={{ ...spread, ...rule, flexWrap: "wrap", gap: 8 }}>
                {[
                  ["Giá mua", q.bid, green],
                  ["Chênh lệch", q.ask - q.bid, white],
                  ["Giá bán", q.ask, red],
                ].map(([k, v, c]) => (
                  <View key={k} style={{ gap: 4 }}>
                    <T s={12} c={muted}>
                      {k}
                    </T>
                    <T s={16} f="bold" c={c}>
                      {money(v)}
                    </T>
                  </View>
                ))}
                {!report && !busy && supported && (
                  <T s={12} c={muted} style={{ maxWidth: 260, lineHeight: 18 }}>
                    {asset.id} chưa có báo cáo đã lưu.
                  </T>
                )}
              </View>
            </>
          )}
          {!busy && !!delivery && (
            <View style={{ ...row, ...rule, gap: 8 }}>
              <Mail size={15} color={mail === "sent" ? green : amber} />
              <T s={12} c={muted} style={{ flex: 1 }}>
                {delivery}
              </T>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
