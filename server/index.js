const projectRoot = require("./paths");
const http = require("node:http");
const path = require("node:path");
const accounts = require("./accounts/accounts").createAccounts(
  process.env.NEVA_DATABASE === ":memory:"
    ? ":memory:"
    : process.env.MONGODB_URI,
);
let stream;
let lan;
const { get, load, symbols } = require("./market/market-data");
const { startPerps } = require("./market/perpetual");
const assets = require("./market/asset-catalog");
const localWeb = require.main === module && process.argv.includes("--web");
function persist(method, ...args) {
  const store = accounts.resources;
  if (store?.[method])
    store[method](...args).catch((e) =>
      console.warn("MongoDB", method, e.code),
    );
}
const server = http.createServer(async (req, res) => {
  if (localWeb && req.method === "GET") {
    const pathname = req.url.split("?")[0];
    const file = pathname === "/" ? "/index.html" : pathname;
    const types = {
      html: "text/html; charset=utf-8",
      js: "text/javascript",
      ttf: "font/ttf",
      png: "image/png",
      woff2: "font/woff2",
    };
    if (
      file === "/index.html" ||
      (/^\/(?:_expo\/static\/js\/web|assets)\/[a-zA-Z0-9_@./-]+\.(?:js|ttf|png|woff2)$/.test(
        file,
      ) &&
        !file.includes(".."))
    ) {
      res.setHeader("Content-Type", types[file.split(".").pop()]);
      require("node:fs")
        .createReadStream(path.join(projectRoot, "dist", file))
        .on("error", () => res.writeHead(404).end())
        .pipe(res);
      return;
    }
  }
  const origin = req.headers.origin;
  if (
    origin &&
    origin !== process.env.NEVA_PUBLIC_ORIGIN &&
    !/^http:\/\/(localhost|127\.0\.0\.1):(8081|8082|8787)$/.test(origin) &&
    !(
      (lan?.address() || (!localWeb && process.env.NEVA_LAN_IP)) &&
      [8081, 8082, 8787].some(
        (port) =>
          origin ===
          "http://" + (lan?.address() || process.env.NEVA_LAN_IP) + ":" + port,
      )
    )
  )
    return res.writeHead(403).end();
  if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  const key = req.url.slice(1);
  let user;
  try {
    user = await accounts.current(
      req.headers.authorization?.slice(7),
      key === "api/me",
    );
  } catch {
    return res
      .writeHead(503)
      .end(JSON.stringify({ message: "Không kết nối được MongoDB." }));
  }
  if (!user && !["api/register", "api/login"].includes(key))
    return res
      .writeHead(401)
      .end(JSON.stringify({ message: "Vui lòng đăng nhập lại." }));
  if (key.startsWith("api/"))
    return accounts.handle(req, res, key, user, () => stream?.current());
  if (key.startsWith("risk/jobs/"))
    return require("./risk/risk-jobs")(
      req,
      res,
      key,
      symbols.slice(0, 12),
      user,
      accounts,
    ).catch(() => res.writeHead(503).end("{}"));
  if (req.method !== "GET") return res.writeHead(405).end("{}");
  if (key === "equities") {
    try {
      const equities = Array.from((await assets.catalog()).values());
      persist("instruments", "IEX", equities);
      return res.end(JSON.stringify(equities));
    } catch {
      return res.writeHead(503).end("{}");
    }
  }
  if (key === "news" || /^news\/\d+$/.test(key)) {
    try {
      const news = require("./news/news-service");
      const data =
        key === "news"
          ? await news.latest()
          : await news.translation(key.slice(5));
      if (key === "news") persist("news", data.items);
      else persist("translation", key.slice(5), data.text);
      return res.end(JSON.stringify(data));
    } catch {
      return res.writeHead(503).end("{}");
    }
  }
  if (/^perp\/[A-Z0-9][A-Za-z0-9._-]*\/[0-4]$/.test(key)) {
    const feed = stream?.current();
    if (!feed?.xyzReady) return res.writeHead(503).end("{}");
    if (!Object.hasOwn(feed.perps, key.split("/")[1]))
      return res.writeHead(404).end("{}");
    try {
      const bars = await get(key);
      persist("candles", "XYZ", key.split("/")[1], Number(key.at(-1)), bars);
      return res.end(JSON.stringify(bars));
    } catch {
      return res.writeHead(502).end("{}");
    }
  }
  const chartRoute = /^([A-Z0-9][A-Z0-9.-]{0,19})\/[0-4]$/.exec(key);
  if (key !== "quotes" && !chartRoute) {
    res.writeHead(404).end();
    return;
  }
  if (!process.env.APCA_API_KEY_ID || !process.env.APCA_API_SECRET_KEY) {
    res.writeHead(503).end("{}");
    return;
  }
  try {
    if (chartRoute && !(await assets.supported(chartRoute[1])))
      return res.writeHead(404).end("{}");
    const result = await get(key);
    if (chartRoute)
      persist("candles", "IEX", chartRoute[1], Number(key.at(-1)), result);
    res.end(JSON.stringify(result));
  } catch (e) {
    console.warn(e.message);
    res.writeHead(502).end("{}");
  }
});
async function start() {
  await accounts.init();
  console.log("NEVA MongoDB connected");
  const perps = startPerps((id, q) => {
    if (accounts.crossed(id, q) && perps.ready()) settlePositions(id, { ...q });
  });
  let queue = Promise.resolve();
  function settlePositions(id, quote) {
    queue = queue
      .then(async () => {
        if (id && !accounts.crossed(id, quote)) return;
        const quotes = id
          ? { ...perps.current(), [id]: quote }
          : perps.current();
        perps.setPositions(await accounts.settlePerps(quotes, perps.ready()));
      })
      .catch(() => console.error("NEVA settlement failed"));
    return queue;
  }
  await settlePositions();
  const settlement = setInterval(settlePositions, 1000);
  const marketTimer = setInterval(() => {
    if (perps.ready())
      persist(
        "instruments",
        "XYZ",
        Object.keys(perps.current()).map((id) => ({ id })),
      );
  }, 10000);
  server.on("close", () => {
    clearInterval(settlement);
    clearInterval(marketTimer);
    perps.close();
    queue.finally(() => accounts.close());
  });
  stream = require("./market/stream").attachStream(
    server,
    load,
    undefined,
    accounts.valid,
    perps,
  );
  const port = Number(process.env.PORT || 8787);
  if (
    localWeb &&
    !process.env.NEVA_BIND_HOST &&
    (process.env.NEVA_AUTO_LAN === "1" || process.env.NEVA_LAN_IP)
  )
    lan = require("./lan").followLan(server, port);
  server.listen(
    port,
    process.env.NEVA_BIND_HOST || (localWeb ? "127.0.0.1" : undefined),
    () => console.log("Neva market API :" + port),
  );
}
if (require.main === module)
  start().catch(async (e) => {
    console.error(
      "NEVA startup failed. Check MongoDB connection.",
      e.name,
      e.code,
    );
    await accounts.close();
    process.exit(1);
  });
module.exports = server;
