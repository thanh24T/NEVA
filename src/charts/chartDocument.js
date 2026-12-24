const runtime = require("./chart-runtime");
// Runs entirely inside the chart frame. Only chart data crosses the bridge.
// Hermes cannot recover JavaScript source from a compiled function.
const renderer = `function renderer() {
  const L = window.LightweightCharts;
  const chart = L.createChart(document.body, {
    autoSize: true,
    layout: {
      background: { color: "#121a25" },
      textColor: "#a1b3c9",
      fontSize: 11,
      attributionLogo: true,
    },
    grid: { vertLines: { color: "#1e2a38" }, horzLines: { color: "#24303e" } },
    rightPriceScale: {
      borderVisible: false,
      scaleMargins: { top: 0.08, bottom: 0.26 },
    },
    timeScale: {
      borderVisible: false,
      timeVisible: true,
      secondsVisible: false,
    },
    handleScroll: { vertTouchDrag: false },
  });
  const vol = chart.addSeries(L.HistogramSeries, {
    priceScaleId: "volume",
    priceFormat: { type: "volume" },
    lastValueVisible: false,
    priceLineVisible: false,
  });
  vol.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
  let price,
    previous = [],
    mode;
  const usd = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const day = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "2-digit",
    day: "2-digit",
  });
  let notified = false;
  // Best quotes can change without a trade. Keep them out of OHLC and volume.
  let liveLine, level, label;
  function updateQuote() {
    if (!price) return;
    if (!level) {
      if (liveLine) {
        price.removePriceLine(liveLine);
        price.applyOptions({ lastValueVisible: true, priceLineVisible: true });
        liveLine = null;
      }
      return;
    }
    const options = {
      price: level, title: label, color: label === "Ask" ? "#ff687f" : "#46e1bc",
      lineWidth: 1, lineStyle: L.LineStyle.Dashed, axisLabelVisible: true,
    };
    if (liveLine) liveLine.applyOptions(options);
    else {
      price.applyOptions({ lastValueVisible: false, priceLineVisible: false });
      liveLine = price.createPriceLine(options);
    }
  }
  // Persist geometry only. Drawing actions never submit orders.
  let tool = null, start = null, preview = null;
  const drawings = [];
  function publishShapes(){
    const msg={type:"neva-shapes",r:Number(mode.split("-")[0]),shapes:drawings.map(item=>item.options?{kind:"horizontal",value:item.options.price}:{kind:"trend",points:item.points})};
    if(window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    else parent.postMessage(msg,"*");
  }
  function horizontal(value){
    const options={price:value,color:"#ffbf61",lineWidth:1,lineStyle:L.LineStyle.Solid,axisLabelVisible:true};
    drawings.push({options,line:price.createPriceLine(options)});
  }
  function trend(){
    return chart.addSeries(L.LineSeries,{color:"#73abff",lineWidth:2,lastValueVisible:false,priceLineVisible:false,pointMarkersVisible:true,pointMarkersRadius:3,autoscaleInfoProvider:()=>null});
  }
  function cancelPreview() {
    if (preview) chart.removeSeries(preview);
    start = preview = null;
  }
  function undo() {
    const item = drawings.pop();
    if (item?.series) chart.removeSeries(item.series);
    if (item?.line) price.removePriceLine(item.line);
  }
  // Read individual taps even when the chart groups two as a double-click.
  let down;
  document.addEventListener("pointerdown", e=>{
    down = tool && e.isPrimary && e.button===0 ? [e.clientX,e.clientY] : null;
  },true);
  document.addEventListener("pointercancel",()=>{ down=null; },true);
  document.addEventListener("pointerup", e=>{
    const from = down;
    down = null;
    if (!from || !tool || !price || Math.hypot(e.clientX-from[0],e.clientY-from[1])>6) return;
    if(e.clientX>=chart.paneSize().width || e.clientY>=chart.paneSize().height) return;
    const time = chart.timeScale().coordinateToTime(e.clientX);
    const value = price.coordinateToPrice(e.clientY);
    if (!Number.isFinite(value)) return;
    if (tool==="horizontal") {
      horizontal(value);
      publishShapes();
    } else if (tool==="trend" && time != null) {
      if (!start) {
        start={time,value};
        preview=trend();
        preview.setData([start]);
      } else if (start.time!==time) {
        const points=[start,{time,value}].sort((a,b)=>a.time-b.time);
        preview.setData(points);
        drawings.push({series:preview,points});
        publishShapes();
        start=preview=null;
      }
    }
  },true);
  window.draw = ({ type, rows, line, r, quote, quoteSide, tool:command,shapes }) => {
    if(type==="neva-restore"){
      if(!price || !mode.startsWith(r+"-") || drawings.length || start)return;
      for(const shape of shapes){
        if(shape.kind==="horizontal") horizontal(shape.value);
        else {
          const series=trend();
          series.setData(shape.points);
          drawings.push({series,points:shape.points});
        }
      }
      return;
    }
    if(type==="neva-tool"){
      if(command==="undo") {if(start)cancelPreview();else {undo();publishShapes();}}
      else {cancelPreview();tool=command;}
      return;
    }
    if (type === "neva-quote") {
      level = Number.isFinite(quote) && quote > 0 ? quote : null;
      label = quoteSide;
      updateQuote();
      return;
    }
    const key = r + "-" + line;
    if (key !== mode) {
      if (mode && mode.split("-")[0] !== String(r)) {
        cancelPreview();
        while(drawings.length) undo();
        tool = null;
      }
      if (price) chart.removeSeries(price);
      price = line
        ? chart.addSeries(L.LineSeries, { color: "#46e1bc", lineWidth: 2 })
        : chart.addSeries(L.CandlestickSeries, {
            upColor: "#46e1bc",
            downColor: "#ff687f",
            borderVisible: false,
            wickUpColor: "#46e1bc",
            wickDownColor: "#ff687f",
          });
      liveLine = null;
      price.applyOptions({
        autoscaleInfoProvider: (original) => {
          const info = original();
          if (level && info?.priceRange) {
            info.priceRange.minValue = Math.min(info.priceRange.minValue, level);
            info.priceRange.maxValue = Math.max(info.priceRange.maxValue, level);
          }
          return info;
        },
      });
      updateQuote();
      for(const item of drawings) if(item.options) item.line=price.createPriceLine(item.options);
      chart.applyOptions({
        localization: {
          timeFormatter: (t) =>
            day.format(t * 1000) + (r < 3 ? " " + usd.format(t * 1000) : ""),
        },
        timeScale: {
          timeVisible: r < 3,
          tickMarkFormatter: (t, type) =>
            type >= 3 ? usd.format(t * 1000) : day.format(t * 1000),
        },
      });
      previous = [];
      mode = key;
    }
    const pricePoint = (b) => (line ? { time: b.time, value: b.close } : b);
    const volumePoint = (b) => ({
      time: b.time,
      value: b.volume,
      color: b.close >= b.open ? "#27796c" : "#833e52",
    });
    const incremental =
      previous.length &&
      rows.length >= previous.length &&
      rows.length <= previous.length + 1 &&
      previous
        .slice(0, -1)
        .every(
          (b, i) =>
            b.time === rows[i].time &&
            b.close === rows[i].close &&
            b.volume === rows[i].volume &&
            b.high === rows[i].high &&
            b.low === rows[i].low,
        );
    if (incremental) {
      for (const b of rows.slice(previous.length - 1)) {
        price.update(pricePoint(b));
        vol.update(volumePoint(b));
      }
    } else {
      price.setData(rows.map(pricePoint));
      vol.setData(rows.map(volumePoint));
      if (!previous.length || previous[0].time !== rows[0].time)
        chart.timeScale().fitContent();
    }
    previous = rows;
    if (!notified && rows.length && window.ReactNativeWebView) {
      requestAnimationFrame(() => {
        if (!notified && chart.paneSize().width && chart.paneSize().height) {
          notified = true;
          window.ReactNativeWebView.postMessage("drawn");
        }
      });
    }
  };
  window.addEventListener("message", (e) => {
    if (e.source === parent && ["neva-bars","neva-quote","neva-tool","neva-restore"].includes(e.data?.type))
      window.draw(e.data);
  });
}`;
const html =
  '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{height:100%;margin:0;overflow:hidden;background:#121a25}</style></head><body><script>' +
  runtime +
  "\n;(" +
  renderer +
  ")();</script></body></html>";
module.exports = html;
