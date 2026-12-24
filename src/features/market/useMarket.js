import { useState, useEffect, useRef } from "react";
import { base, authorized, protocols } from "../../api/client";
import { updateBars, livePerpBars } from "../../../shared/candles";
function applyQuote(chart, quote) {
  const data = livePerpBars(chart.data, chart.r, quote);
  return data === chart.data ? chart : { ...chart, data };
}
export function useMarket(id, r, tick, perp = false, focus = null) {
  const currentFocus = useRef({
      focus,
      perpFocus: perp ? id : null,
      fastQuotes: true,
    }),
    connection = useRef(null);
  const [xyzReady, setXyzReady] = useState(false);
  useEffect(() => {
    currentFocus.current = {
      focus,
      perpFocus: perp ? id : null,
      fastQuotes: true,
    };
    if (connection.current?.readyState === 1)
      connection.current.send(JSON.stringify(currentFocus.current));
  }, [focus, perp, id]);
  const [perps, setPerps] = useState({});
  const [feed, set] = useState(null),
    [chart, bars] = useState(null),
    [status, state] = useState("connecting");
  const [generation, renew] = useState(0);
  useEffect(() => {
    let active = true,
      ws,
      retry,
      received = Date.now(),
      previous = -1;
    function connect() {
      previous = -1;
      state("connecting");
      received = Date.now();
      ws = new WebSocket(base.replace(/^http/, "ws") + "/stream", protocols());
      connection.current = ws;
      ws.onopen = () => {
        if (active) ws.send(JSON.stringify(currentFocus.current));
      };
      ws.onmessage = (e) => {
        if (!active) return;
        received = Date.now();
        const packet = JSON.parse(e.data);
        if (packet.type === "perp") {
          if (packet.id !== currentFocus.current.perpFocus) return;
          setPerps((old) => ({ ...old, [packet.id]: packet.quote }));
          bars((old) =>
            old?.perp && old.data && old.id === packet.id
              ? applyQuote(old, packet.quote)
              : old,
          );
          return;
        }
        setPerps(packet.perps || {});
        setXyzReady(!!packet.xyzReady);
        state(packet.status);
        if (previous !== packet.generation) {
          previous = packet.generation;
          renew((n) => n + 1);
        }
        if (packet.status === "online")
          set({
            quotes: packet.quotes,
            time: received,
            focus: packet.focus,
            streaming: packet.streaming,
          });
        bars((old) => {
          if (!old?.data) return old;
          if (old.perp) return applyQuote(old, packet.perps?.[old.id]);
          if (packet.status !== "online") return old;
          const data = updateBars(
            old.data,
            old.r,
            packet.ticks[old.id],
            packet.quotes[old.id],
          );
          return data === old.data ? old : { ...old, data };
        });
      };
      ws.onerror = () => ws.close();
      ws.onclose = () => {
        if (active) {
          setPerps({});
          setXyzReady(false);
          state("offline");
          retry = setTimeout(connect, 3000);
        }
      };
    }
    connect();
    const timer = setInterval(() => {
      if (Date.now() - received > 5000) {
        state("offline");
        ws.close();
      }
    }, 1000);
    return () => {
      active = false;
      connection.current = null;
      clearTimeout(retry);
      clearInterval(timer);
      ws.close();
    };
  }, [tick]);
  useEffect(() => {
    if (perp && !xyzReady) return;
    let active = true;
    const run = async () => {
      const ctrl = new AbortController(),
        timeout = setTimeout(() => ctrl.abort(), 12000);
      try {
        const response = await authorized(
          base + (perp ? "/perp/" : "/") + id + "/" + r,
          {
            signal: ctrl.signal,
          },
        );
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!data.length) throw Error();
        if (active)
          bars((old) => {
            if (
              !perp &&
              old?.perp === perp &&
              old.id === id &&
              old.r === r &&
              old.data
            ) {
              const last = old.data.at(-1);
              if (Date.parse(last.t) > Date.parse(data.at(-1).t))
                data.push(
                  ...old.data.filter(
                    (b) => Date.parse(b.t) > Date.parse(data.at(-1).t),
                  ),
                );
              else if (last.t === data.at(-1).t)
                data[data.length - 1] = {
                  ...last,
                  v: Math.max(last.v, data.at(-1).v),
                };
            }
            return { id, r, data, perp };
          });
      } catch {
        if (active)
          bars((old) =>
            old?.perp === perp && old.id === id && old.r === r && old.data
              ? old
              : { id, r, perp, error: true },
          );
      } finally {
        clearTimeout(timeout);
      }
    };
    run();
    const interval = setInterval(run, 60000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [generation, id, r, perp, perp && xyzReady]);
  const current =
    chart?.perp === perp && chart.id === id && chart.r === r ? chart : null;
  return {
    feed,
    perps,
    xyzReady,
    status,
    data: current?.data,
    error: current?.error,
  };
}
