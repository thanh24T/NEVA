const { chromium } = require("playwright-core");
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({
      viewport: { width: 350, height: 236 },
      isMobile: true,
      hasTouch: true,
    });
    p.on("pageerror", (e) => console.error(e.message.slice(0, 120)));
    await p.evaluate(
      () =>
        (window.ReactNativeWebView = { postMessage: (m) => (window.ack = m) }),
    );
    await p.setContent(require("../../src/charts/chartDocument"));
    for (const line of [false, true]) {
      await p.evaluate((line) => {
        const rows = Array.from({ length: 30 }, (_, i) => ({
          time: 1700000000 + i * 60,
          open: 10 + i,
          close: 11 + i,
          low: 9 + i,
          high: 12 + i,
          volume: 10,
        }));
        window.draw({ rows, line, r: 0 });
        rows[29] = { ...rows[29], close: 40.5 };
        window.draw({ rows, line, r: 0 });
      }, line);
      await p.waitForFunction(() => window.ack === "drawn", null, {
        timeout: 2000,
      });
      await p.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const greenPixels = await p.evaluate(() =>
        [...document.querySelectorAll("canvas")].reduce((n, c) => {
          const d = c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height).data;
          for (let i = 0; i < d.length; i += 4)
            if (d[i] === 70 && d[i + 1] === 225) n++;
          return n;
        }, 0),
      );
      require("node:assert/strict").ok(
        greenPixels > 100,
        "Missing chart pixels",
      );
      console.log({ line, greenPixels });
      const labels = await p.evaluate(async () => {
        const ctx = CanvasRenderingContext2D.prototype;
        const original = ctx.fillText;
        const seen = new Set();
        ctx.fillText = function (text, ...args) {
          seen.add(String(text));
          return original.call(this, text, ...args);
        };
        try {
          const frames = [];
          for (const [quoteSide, quote] of [
            ["Ask", 39.25],
            ["Ask", 39.55],
            ["Bid", 39.31],
            ["Bid", null],
          ]) {
            seen.clear();
            window.draw({ type: "neva-quote", quoteSide, quote });
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
            frames.push([...seen].join(" "));
          }
          return frames;
        } finally {
          ctx.fillText = original;
        }
      });
      for (const [i, expected] of [
        "39.25",
        "39.55",
        "39.31",
        "40.50",
      ].entries())
        require("node:assert/strict").ok(
          labels[i].includes(expected),
          labels[i],
        );
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 250));
  process.exitCode = 1;
});
