const { MongoClient } = require("mongodb");
const { isDeepStrictEqual: equal } = require("node:util");
const fs = require("node:fs"),
  path = require("node:path");
const { mongoStore } = require("../server/accounts/mongo");
const { uri } = require("../server/accounts/local-replica");
const root = path.join(__dirname, "..", ".risk-cache");
const verify = (ok, name) => {
  if (!ok) throw Error("Verification failed: " + name);
};
async function migrate() {
  const source = new MongoClient(
    process.env.NEVA_LEGACY_URI || "mongodb://127.0.0.1:27017/neva",
  );
  const target = mongoStore(uri);
  try {
    await target.init();
    const read = (name) => source.db().collection(name).find().toArray();
    const [users, sessions, links, mail] = await Promise.all(
      ["users", "sessions", "reports", "report_mail"].map(read),
    );
    verify(users.length && users.every((u) => u.state?.account), "source");
    const reports = [];
    for (const day of fs
      .readdirSync(root)
      .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f))) {
      for (const file of fs
        .readdirSync(path.join(root, day))
        .filter((f) => /^[A-Z0-9.-]+\.json$/.test(f))) {
        const symbol = file.slice(0, -5),
          data = JSON.parse(
            fs.readFileSync(path.join(root, day, file), "utf8"),
          );
        verify(
          data.summary?.symbol === symbol &&
            data.summary.day === day &&
            Array.isArray(data.points),
          "report file",
        );
        const owners = links
          .filter((l) => l.symbol === symbol && l.day === day)
          .map((l) => l.uid);
        for (const uid of owners.length ? owners : [null])
          reports.push({ uid, symbol, day, data });
      }
    }
    verify(
      reports.filter((r) => r.uid != null).length === links.length,
      "report links",
    );
    const c = (name) => target.db.collection(name);
    const names = Object.keys(require("../server/accounts/schema").definitions);
    const checkOnly = process.argv.includes("--verify");
    if (!checkOnly)
      for (const n of names)
        verify(
          (await c(n).countDocuments()) === 0,
          "destination must be empty: " + n,
        );
    await target.atomic(async (session) => {
      const opt = { session };
      for (const { _id, state, hasPerps, ...auth } of users) {
        const identity = { _id, ...auth };
        if (!checkOnly) {
          await c("users").insertOne(identity, opt);
          await target.ledger.write(_id, state, "migration", session);
        }
        verify(
          equal(await c("users").findOne({ _id }, opt), identity),
          "identity",
        );
        verify(
          equal(await target.ledger.read(_id, session), state),
          "account state",
        );
      }
      for (const [name, docs] of [
        ["sessions", sessions],
        ["email_logs", mail],
      ]) {
        if (!checkOnly && docs.length) await c(name).insertMany(docs, opt);
        for (const doc of docs)
          verify(
            equal(doc, await c(name).findOne({ _id: doc._id }, opt)),
            name,
          );
      }
      for (const { uid, symbol, day, data } of reports) {
        if (!checkOnly) await target.remember(uid, symbol, day, data, session);
        const row = await c("risk_reports").findOne({ uid, symbol, day }, opt);
        const points = await c("risk_signals")
          .find({ reportId: row._id }, opt)
          .sort({ seq: 1 })
          .toArray();
        verify(
          equal({ ...row.report, points: points.map((p) => p.signal) }, data),
          "full report",
        );
      }
      const history = users.flatMap((u) => u.state.account.history);
      for (const [name, n] of Object.entries({
        users: users.length,
        transactions: history.length,
        executions: history.filter((f) => f.kind !== "Funding").length,
        risk_reports: reports.length,
        risk_signals: reports.reduce((sum, r) => sum + r.data.points.length, 0),
      }))
        verify((await c(name).countDocuments({}, opt)) === n, name);
      if (process.argv.includes("--dry-run")) throw Error("Dry run verified");
    });
    console.log(
      "Verified",
      users.length,
      "accounts,",
      sessions.length,
      "sessions,",
      reports.length,
      "reports,",
      mail.length,
      "email records",
    );
  } finally {
    await target.close();
    await source.close();
  }
}
migrate().catch((e) => {
  if (e.message === "Dry run verified") console.log(e.message, "(rolled back)");
  else {
    console.error(
      e.name,
      e.code,
      e.message.startsWith("Verification")
        ? e.message
        : "Check source and destination",
    );
    process.exitCode = 1;
  }
});
