const { MongoClient } = require("mongodb");
const { randomUUID } = require("node:crypto");

function hasPerps(state) {
  return Object.values(state.account.positions).some((p) => p.size && p.perp);
}

function mongoStore(
  uri = process.env.MONGODB_URI || require("./local-replica").uri,
) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const db = client.db();
  const users = db.collection("users"),
    sessions = db.collection("sessions"),
    mail = db.collection("email_logs");
  const atomic = (fn) =>
    client.withSession((s) =>
      s.withTransaction(() => fn(s), {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
      }),
    );
  const ledger = require("./ledger").ledger(db, atomic);
  const resources = require("./resources").resources(db, atomic);
  async function init() {
    const local = require("./local-replica");
    if (uri === local.uri) await local.ensureReplica();
    await client.connect();
    if (!(await db.command({ hello: 1 })).setName)
      throw Error("MongoDB replica set required");
    await require("./schema").schema(db);
  }
  const session = (digest) =>
    sessions.findOne(
      { _id: digest, expires: { $gt: new Date() } },
      { projection: { uid: 1 } },
    );
  return {
    init,
    atomic,
    ledger,
    ...resources,
    db,
    close: () => client.close(),
    async current(digest, full = true) {
      const s = await session(digest);
      if (!s) return;
      const row = await users.findOne(
        { _id: s.uid },
        { projection: { email: 1 } },
      );
      if (row)
        return {
          id: row._id,
          state: full
            ? await atomic((tx) => ledger.read(s.uid, tx))
            : undefined,
          email: row.email,
        };
    },
    valid: async (digest) => !!(await session(digest)),
    async find(email) {
      const row = await users.findOne(
        { email },
        { projection: { salt: 1, verifier: 1 } },
      );
      if (row) return { id: row._id, salt: row.salt, verifier: row.verifier };
    },
    async register(user) {
      try {
        const { state, ...identity } = user;
        const _id = randomUUID();
        await atomic(async (session) => {
          await users.insertOne({ ...identity, _id }, { session });
          await ledger.write(_id, state, "register", session);
        });
        return true;
      } catch (e) {
        if (e.code === 11000) return false;
        throw e;
      }
    },
    login: (digest, uid, expires) =>
      atomic(async (session) => {
        await sessions.insertOne(
          { _id: digest, uid, expires: new Date(expires) },
          { session },
        );
        await db
          .collection("audit_logs")
          .insertOne({ uid, action: "login", at: new Date() }, { session });
      }),
    logout: (digest) =>
      atomic(async (session) => {
        const row = await sessions.findOneAndDelete(
          { _id: digest },
          { session },
        );
        if (row)
          await db
            .collection("audit_logs")
            .insertOne(
              { uid: row.uid, action: "logout", at: new Date() },
              { session },
            );
      }),
    revoke: async (uid, digest) =>
      (await sessions.deleteMany({ uid, _id: { $ne: digest } })).deletedCount,
    save: ledger.save,
    positions: ledger.positions,
    mailState: async (uid, symbol, day) => mail.findOne({ uid, symbol, day }),
    async claimMail(uid, symbol, day) {
      const updated = Date.now();
      try {
        await mail.updateOne(
          {
            uid,
            symbol,
            day,
            $or: [
              { status: "failed" },
              { status: "sending", updated: { $lt: updated - 120000 } },
            ],
          },
          { $set: { status: "sending", updated } },
          { upsert: true },
        );
        return true;
      } catch (e) {
        if (e.code === 11000) return false;
        throw e;
      }
    },
    finishMail: (uid, symbol, day, status) =>
      mail.updateOne(
        { uid, symbol, day },
        { $set: { status, updated: Date.now() } },
      ),
  };
}
module.exports = { mongoStore, hasPerps };
