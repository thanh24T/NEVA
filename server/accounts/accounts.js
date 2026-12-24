const { stocks } = require("../../shared/instruments");
const { settle, exitReason, freshPerp } = require("../../shared/trading");
const { createAuth, hash } = require("./auth");
const { fail, readBody } = require("./request");
const { executeTrade, editExits } = require("./trade");
const symbols = new Set(stocks.map((s) => s.id));
function createAccounts(uri) {
  const store =
    uri === ":memory:"
      ? require("./memory").memoryStore()
      : require("./mongo").mongoStore(uri);
  const { current, view, authenticate } = createAuth(store);
  const guards = new Map();
  let nextSnapshot = 0;
  function indexExits(uid, account) {
    for (const [id, entries] of guards) {
      entries.delete(uid);
      if (!entries.size) guards.delete(id);
    }
    for (const [id, p] of Object.entries(account.positions)) {
      if (!p.perp || !p.size || !(p.tp || p.sl)) continue;
      if (!guards.has(id)) guards.set(id, new Map());
      guards.get(id).set(uid, p);
    }
  }
  async function handle(req, res, key, user, quotes) {
    function send(data) {
      res.end(JSON.stringify(data));
    }
    try {
      if (key === "api/me" && req.method === "GET") return send(view(user));
      if (
        key.startsWith("api/activity/") &&
        req.method === "GET" &&
        store.activity
      )
        return send(
          await store.activity(user.id, key.slice("api/activity/".length)),
        );
      if (key === "api/drawings" && store.drawings) {
        const { symbol, r, shapes } = await readBody(req, 32768);
        return send(await store.drawings(user.id, symbol, r, shapes));
      }
      const data = await readBody(req);
      if (key === "api/register" || key === "api/login") {
        return send(await authenticate(key, data, req.socket.remoteAddress));
      }
      const token = req.headers.authorization?.slice(7);
      user = await current(token);
      if (!user) fail(401, "Phiên đăng nhập đã hết hạn.");
      if (key === "api/revoke-others") {
        return send({ revoked: await store.revoke(user.id, hash(token)) });
      }
      if (key === "api/logout") {
        await store.logout(hash(token));
        return send({ ok: true });
      }
      const state = user.state,
        { id } = data;

      const watchable =
        key === "api/watch" &&
        (state.watch.includes(id) ||
          require("../market/asset-catalog").known(id));
      if (
        key !== "api/profile" &&
        key !== "api/trade" &&
        key !== "api/exits" &&
        !watchable &&
        !symbols.has(id)
      )
        fail(400, "Mã không hợp lệ.");
      if (data.version !== state.version)
        fail(409, "Dữ liệu đã thay đổi. Kiểm tra lại tài khoản.");
      if (key === "api/profile") {
        function field(name, limit) {
          const value = data[name] ?? "";
          if (
            typeof value !== "string" ||
            value.length > limit ||
            /[\x00-\x1f\x7f\u202a-\u202e]/.test(value)
          )
            fail(400, "Thông tin hồ sơ không hợp lệ.");
          return value.normalize("NFC").trim().replace(/\s+/g, " ");
        }
        const name = field("name", 60),
          city = field("city", 60),
          phone = field("phone", 24);
        if (
          phone &&
          (!/^\+?[\d ()-]+$/.test(phone) ||
            !/^\d{7,15}$/.test(phone.replace(/\D/g, "")))
        )
          fail(400, "Số điện thoại cần từ 7 đến 15 chữ số.");
        if (
          !Number.isInteger(data.accent) ||
          data.accent < 0 ||
          data.accent > 4
        )
          fail(400, "Màu đại diện không hợp lệ.");
        state.profile = { name, city, phone, accent: data.accent };
      } else if (key === "api/watch") {
        state.watch = state.watch.includes(id)
          ? state.watch.filter((x) => x !== id)
          : [...state.watch, id];
      } else if (key === "api/trade") {
        state.account = executeTrade(state.account, data, quotes);
      } else if (key === "api/exits") {
        editExits(state.account, data, quotes());
      } else fail(404, "Không hỗ trợ thao tác này.");
      state.version++;
      if (!(await store.save(user.id, state, key.slice(4), quotes?.())))
        fail(409, "Dữ liệu đã thay đổi. Kiểm tra lại tài khoản.");
      if (key === "api/trade" || key === "api/exits")
        indexExits(user.id, state.account);
      send(state);
    } catch (e) {
      res.statusCode = e.status || 500;
      send({
        message: e.status ? e.message : "Máy chủ chưa xử lý được yêu cầu.",
      });
    }
  }
  return {
    crossed(id, q) {
      const entries = guards.get(id);
      if (!entries || !freshPerp(q)) return false;
      for (const pos of entries.values()) if (exitReason(pos, q)) return true;
      return false;
    },
    async settlePerps(quotes, ready = true) {
      const held = new Set();
      const rows = await store.positions();
      const capture =
        ready && Date.now() >= nextSnapshot && rows.length && store.ledger;
      if (capture) nextSnapshot = Date.now() + 60000;
      for (const row of rows) {
        const state = row.state,
          previous = state.account;
        const next = ready ? settle(previous, quotes) : previous;

        for (const [id, p] of Object.entries(next.positions))
          if (p.size && p.perp) held.add(id);
        if (next !== previous) {
          state.account = next;
          state.version++;
          if (
            !(await store.save(row._id, state, "settlement", { perps: quotes }))
          )
            continue;
        } else if (capture)
          await store.ledger.snapshot(
            row._id,
            previous,
            state.version,
            { perps: quotes },
            "minute",
          );
        indexExits(row._id, next);
      }
      return [...held];
    },
    current,
    resources: store,
    latestReport: store.latestReport,
    job: store.job,
    getJob: store.getJob,
    handle,
    init: store.init,
    close: store.close,
    valid: (token) =>
      typeof token === "string" &&
      /^[a-f0-9]{64}$/.test(token) &&
      store.valid(hash(token)),
    remember: store.remember,
    latest: store.latest,
    claimMail: store.claimMail,
    finishMail: store.finishMail,
    async mailState(...key) {
      const row = await store.mailState(...key);
      return row?.status === "sending" && row.updated < Date.now() - 120000
        ? "failed"
        : row?.status;
    },
  };
}
module.exports = { createAccounts };
