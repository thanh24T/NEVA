const ny = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
function bucket(t, r) {
  const time = Date.parse(t);
  if (r >= 3) return Date.parse(ny.format(time) + "T12:00:00Z");
  const span = [1, 30, 120][r] * 60000;
  return Math.floor(time / span) * span;
}
function merge(bars, r, tick) {
  const key = bucket(tick.t, r),
    last = bars.at(-1);
  if (!Number.isFinite(key)) return bars;
  const prior = last ? bucket(last.t, r) : -Infinity;
  if (key < prior) return bars;
  if (key > prior) {
    const start = !r && last && ny.format(key) !== ny.format(prior) ? [] : bars;
    return [...start, { ...tick, t: new Date(key).toISOString() }];
  }
  return [
    ...bars.slice(0, -1),
    {
      ...last,
      h: Math.max(last.h, tick.h),
      l: Math.min(last.l, tick.l),
      c: tick.c,
      v: last.v + tick.v,
    },
  ];
}
function updateBars(bars, r, ticks, quote) {
  let data = bars;
  for (const t of Object.values(ticks || {})) data = merge(data, r, t);
  if (quote?.time && data.length && data.at(-1).c !== quote.p) {
    const p = quote.p;
    data = merge(data, r, { t: quote.time, o: p, h: p, l: p, c: p, v: 0 });
  }
  return data;
}
function perpBars(bars, r, candle) {
  if (!candle || !bars.length) return bars;
  const span = [1, 30, 120, 1440, 1440][r] * 60000;
  const key = Math.floor(Date.parse(candle.t) / span) * span;
  const last = bars.at(-1);
  if (key < Date.parse(last.t)) return bars;
  if (key > Date.parse(last.t))
    return [
      ...bars.slice(-[1440, 336, 372, 93, 366][r]),
      { ...candle, t: new Date(key).toISOString() },
    ];
  if (!r) return [...bars.slice(0, -1), candle];
  return [
    ...bars.slice(0, -1),
    {
      ...last,
      c: candle.c,
      h: Math.max(last.h, candle.h),
      l: Math.min(last.l, candle.l),
    },
  ];
}
function livePerpBars(bars, r, q) {
  if (!q || !bars.length) return bars;
  const next = perpBars(bars, r, q.candle);
  const last = next.at(-1),
    old = bars.at(-1);
  let tail = last;
  if (q.last > 0 && q.lastTime >= Date.parse(last.t)) {
    const span = [1, 30, 120, 1440, 1440][r] * 60000;
    const t = Math.floor(q.lastTime / span) * span;
    if (t > Date.parse(last.t)) {
      return perpBars(next, r, {
        t: new Date(t).toISOString(),
        o: q.last,
        h: q.last,
        l: q.last,
        c: q.last,
        v: 0,
      });
    }
    // Trade prints update the price immediately. Volume comes from candles only.
    tail = {
      ...last,
      c: q.last,
      h: Math.max(last.h, q.last),
      l: Math.min(last.l, q.last),
    };
  }
  if (
    tail.t === old.t &&
    ["o", "h", "l", "c", "v"].every((k) => tail[k] === old[k])
  )
    return bars;
  return tail === last ? next : [...next.slice(0, -1), tail];
}
module.exports = { updateBars, perpBars, livePerpBars };
