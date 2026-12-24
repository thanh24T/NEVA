const {
  randomBytes,
  randomInt,
  createHash,
  timingSafeEqual,
  scrypt,
} = require("node:crypto");
const { wordlist } = require("@scure/bip39/wordlists/english");
const hash = (t) => createHash("sha256").update(t).digest("hex");
const derive = (phrase, salt) =>
  require("node:util").promisify(scrypt)(phrase, salt, 64, {
    N: 131072,
    r: 8,
    p: 1,
    maxmem: 192 * 1024 * 1024,
  });
const { fail } = require("./request");
function createAuth(store) {
  const limits = new Map();
  let pending = 0;
  function current(token, full = true) {
    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return;
    return store.current(hash(token), full);
  }
  function view(user) {
    return { email: user.email, ...user.state };
  }
  async function authenticate(key, data, ip) {
    const now = Date.now();
    for (const [k, v] of limits) if (v.until < now) limits.delete(k);
    const rate = limits.get(ip) || { until: now + 60000, n: 0 };
    limits.set(ip, rate);
    if (++rate.n > 15 || pending >= 2)
      fail(429, "Vui lòng thử lại sau một phút.");
    const email = String(data.email || "")
      .trim()
      .toLowerCase();
    if (
      email.length > 254 ||
      !/^\S+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.split("@").length !== 2
    )
      fail(400, "Email không hợp lệ.");
    const register = key === "api/register",
      row = await store.find(email);
    if (register && row) fail(409, "Email đã đăng ký. Hãy đăng nhập.");
    const phrase = register
      ? Array.from(
          { length: 6 },
          () => wordlist[randomInt(wordlist.length)],
        ).join(" ")
      : String(data.phrase || "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
    if (!/^[a-z]+( [a-z]+){5}$/.test(phrase))
      fail(400, "Nhập đủ sáu từ theo đúng thứ tự.");
    const salt = row?.salt || randomBytes(16).toString("hex");
    pending++;
    let verifier;
    try {
      verifier = await derive(phrase, salt);
    } finally {
      pending--;
    }
    if (register) {
      const result = await store.register({
        email,
        salt,
        verifier: verifier.toString("hex"),
        state: {
          createdAt: now,
          watch: [],
          account: { cash: 100000, positions: {}, history: [] },
          version: 0,
        },
      });
      if (!result) fail(409, "Email đã đăng ký.");
      return { phrase };
    }
    if (!row || !timingSafeEqual(Buffer.from(row.verifier, "hex"), verifier))
      fail(401, "Email hoặc sáu từ không đúng.");
    const token = randomBytes(32).toString("hex");
    await store.login(hash(token), row.id, now + 12 * 3600000);
    return { token, ...view(await current(token)) };
  }
  return { authenticate, current, view };
}
module.exports = { createAuth, hash };
