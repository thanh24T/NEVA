import React, { useEffect, useRef, useState, memo } from "react";
import { View, Platform, Linking } from "react-native";
import { B, T, muted, row } from "../ui";
import { Minus, TrendingUp, Undo2 } from "lucide-react-native";
import { green } from "../ui/format";
import html from "./chartDocument";
import NativeChart from "./Chart";
import { api } from "../api/client";
const Frame =
  Platform.OS === "web" ? "iframe" : require("react-native-webview").WebView;

const source = { html };
export default memo(function LiveChart({
  data,
  line,
  r,
  height,
  quote,
  quoteSide,
  drawingTools,
  symbol,
}) {
  const ref = useRef(null),
    ready = useRef(false);
  const [phase, setPhase] = useState(Platform.OS === "web" ? "web" : "loading");
  const fallback = () => setPhase("fallback");
  useEffect(() => {
    if (phase !== "loading") return;
    const timer = setTimeout(fallback, 5000);
    return () => clearTimeout(timer);
  }, [phase]);
  const payload = React.useMemo(
    () => ({
      type: "neva-bars",
      line,
      r,
      rows: data.map((b) => ({
        time: Math.floor(Date.parse(b.t) / 1000),
        open: b.o,
        high: b.h,
        low: b.l,
        close: b.c,
        volume: b.v,
      })),
    }),
    [data, line, r],
  );
  function send(message) {
    if (!ready.current || !ref.current) return;
    if (Platform.OS === "web")
      ref.current.contentWindow.postMessage(message, "*");
    else
      ref.current.injectJavaScript(
        "window.draw(" + JSON.stringify(message) + ");true;",
      );
  }
  const push = () => send(payload);
  const pushQuote = () => send({ type: "neva-quote", quote, quoteSide });
  useEffect(push, [payload]);
  useEffect(pushQuote, [quote, quoteSide]);
  const [tool, setTool] = useState(null);
  const [saved, setSaved] = useState(null);
  const [syncError, setError] = useState(false);
  const pending = useRef(Promise.resolve());
  useEffect(() => {
    if (!drawingTools) return;
    let active = true;
    setError(false);
    pending.current
      .then(() => api("drawings", { symbol, r }))
      .then(({ shapes }) => {
        if (active) setSaved({ type: "neva-restore", r, shapes });
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [symbol, r, drawingTools]);
  const restore = () => {
    if (saved?.r === r) send(saved);
  };
  useEffect(restore, [saved]);
  function receive(data) {
    if (!drawingTools || data?.type !== "neva-shapes" || data.r !== r) return;
    pending.current = pending.current
      .then(() => api("drawings", { symbol, r, shapes: data.shapes }))
      .then(() => setError(false))
      .catch(() => setError(true));
  }
  useEffect(() => {
    if (Platform.OS !== "web" || !drawingTools) return;
    const listener = (e) => {
      if (ref.current && e.source === ref.current.contentWindow)
        receive(e.data);
    };
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, [drawingTools, symbol, r]);
  function selectTool(value) {
    const next = tool === value ? null : value;
    setTool(next);
    send({ type: "neva-tool", tool: next });
  }
  useEffect(() => setTool(null), [r]);
  if (phase === "fallback")
    return (
      <NativeChart
        data={data}
        line={line}
        r={r}
        height={height}
        quote={quote}
      />
    );
  const loaded = () => {
    ready.current = true;
    push();
    pushQuote();
    restore();
  };
  return (
    <View style={height === "fill" ? { flex: 1, minHeight: 230 } : undefined}>
      <View
        style={height === "fill" ? { flex: 1, minHeight: 210 } : { height }}
      >
        {Platform.OS === "web" ? (
          <Frame
            ref={ref}
            title="TradingView Lightweight Charts"
            onLoad={loaded}
            srcDoc={html}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            style={{
              border: 0,
              width: "100%",
              height: height === "fill" ? "100%" : height,
              ...(height === "fill" ? { position: "absolute", inset: 0 } : {}),
            }}
          />
        ) : (
          <Frame
            ref={ref}
            source={source}
            originWhitelist={["*"]}
            onLoad={loaded}
            onMessage={({ nativeEvent }) => {
              if (nativeEvent.data === "drawn") setPhase("drawn");
              else {
                try {
                  receive(JSON.parse(nativeEvent.data));
                } catch {}
              }
            }}
            onError={fallback}
            onRenderProcessGone={fallback}
            onContentProcessDidTerminate={fallback}
            style={{ flex: 1, backgroundColor: "#121a25" }}
            javaScriptEnabled
            scrollEnabled={false}
            onShouldStartLoadWithRequest={({ url }) => {
              if (url.startsWith("https://www.tradingview.com/")) {
                Linking.openURL(url);
                return false;
              }
              return url === "about:blank" || url.startsWith("data:");
            }}
          />
        )}
      </View>
      {drawingTools && syncError && (
        <T s={11} c="#ffc367">
          Chưa đồng bộ bản vẽ
        </T>
      )}
      {drawingTools && (
        <View style={{ ...row, gap: 4, flexWrap: "wrap", paddingVertical: 3 }}>
          {[
            ["trend", "Xu hướng", TrendingUp],
            ["horizontal", "Ngang", Minus],
            ["undo", "Hoàn tác", Undo2],
          ].map(([key, name, Icon]) => (
            <B
              key={key}
              label={name}
              active={tool === key}
              style={{ padding: 6, gap: 4 }}
              on={() =>
                key === "undo"
                  ? send({ type: "neva-tool", tool: "undo" })
                  : selectTool(key)
              }
            >
              <Icon size={15} color={tool === key ? green : muted} />
              <T s={11} c={tool === key ? green : muted}>
                {name}
              </T>
            </B>
          ))}
          {tool && (
            <T s={11} c={muted}>
              {tool === "trend" ? "Chọn hai điểm" : "Chọn một mức giá"}
            </T>
          )}
        </View>
      )}
      <B
        style={{ alignSelf: "flex-start", padding: 2 }}
        on={() => Linking.openURL("https://www.tradingview.com/")}
      >
        <T s={10} c={muted}>
          TradingView Lightweight Charts™ © 2026 TradingView, Inc.
        </T>
      </B>
    </View>
  );
});
