// Isolated test/preview store. Never used as a fallback on connection failure.
function memoryStore() {
  const users = new Map(),
    sessions = new Map(),
    reports = new Map(),
    mail = new Map();
  const key = (...parts) => JSON.stringify(parts);
  const valid = (digest) => sessions.get(digest)?.expires > Date.now();
  const drawings = new Map();
  return {
    drawings(uid, symbol, r, shapes) {
      const id = key(uid, symbol, r);
      if (shapes !== undefined) drawings.set(id, shapes);
      return { shapes: drawings.get(id) || [] };
    },
    init() {},
    close() {},
    valid,
    current(digest) {
      if (!valid(digest)) return;
      const { id, email, state } = users.get(sessions.get(digest).uid);
      return { id, email, state: structuredClone(state) };
    },
    find: (email) => Array.from(users.values()).find((u) => u.email === email),
    register(user) {
      if (this.find(user.email)) return false;
      const id = users.size + 1;
      users.set(id, { ...user, id });
      return true;
    },
    login: (digest, uid, expires) => sessions.set(digest, { uid, expires }),
    logout: (digest) => sessions.delete(digest),
    revoke(uid, digest) {
      let n = 0;
      for (const [k, s] of sessions)
        if (s.uid === uid && k !== digest) {
          sessions.delete(k);
          n++;
        }
      return n;
    },
    save(id, state) {
      const user = users.get(id);
      if (user.state.version !== state.version - 1) return false;
      user.state = structuredClone(state);
      return true;
    },
    positions: () =>
      Array.from(users.values(), (u) => ({
        _id: u.id,
        state: structuredClone(u.state),
      })),
    remember(uid, symbol, day) {
      const k = key(uid, symbol);
      if ((reports.get(k) || "") < day) reports.set(k, day);
    },
    latest: (uid, symbol) => reports.get(key(uid, symbol)),
    mailState: (...parts) => mail.get(key(...parts)),
    claimMail(...parts) {
      const k = key(...parts),
        row = mail.get(k);
      if (
        row &&
        row.status !== "failed" &&
        !(row.status === "sending" && row.updated < Date.now() - 120000)
      )
        return false;
      mail.set(k, { status: "sending", updated: Date.now() });
      return true;
    },
    finishMail: (uid, symbol, day, status) =>
      mail.set(key(uid, symbol, day), { status, updated: Date.now() }),
  };
}
module.exports = { memoryStore };
