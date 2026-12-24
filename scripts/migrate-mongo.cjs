// Run with the legacy backend stopped. Only insert missing, identical-source documents.
const { DatabaseSync } = require("node:sqlite");
const { isDeepStrictEqual } = require("node:util");
const { MongoClient } = require("mongodb");
const { hasPerps } = require("../server/accounts/mongo");
const path = require("node:path");

async function migrate() {
  const db = new DatabaseSync(
    process.env.NEVA_DATABASE || path.resolve(__dirname, "../.neva.sqlite"),
    { readOnly: true },
  );
  const client = new MongoClient(
    process.env.NEVA_LEGACY_URI || "mongodb://127.0.0.1:27017/neva",
  );
  const dest = {
    db: client.db(),
    init: () => client.connect(),
    close: () => client.close(),
  };
  try {
    db.exec("BEGIN");
    const read = (table) => db.prepare("SELECT * FROM " + table).all();
    const docs = {
      users: read("users").map(({ id, state, ...rest }) => {
        const parsed = JSON.parse(state);
        return { _id: id, ...rest, state: parsed, hasPerps: hasPerps(parsed) };
      }),
      sessions: read("sessions")
        .filter((s) => s.expires > Date.now())
        .map(({ digest, uid, expires }) => ({
          _id: digest,
          uid,
          expires: new Date(expires),
        })),
    };
    for (const name of ["reports", "report_mail"])
      docs[name] = read(name).map((row) => ({
        _id: [row.uid, row.symbol, row.day].join(":"),
        ...row,
      }));
    db.exec("COMMIT");
    await dest.init();
    if (await dest.db.collection("trading_accounts").findOne({}))
      throw Error("Wrong target");
    const pending = [];
    for (const [name, items] of Object.entries(docs)) {
      const col = dest.db.collection(name);
      const existing = await col.find().toArray();
      const expected = new Map(items.map((d) => [d._id, d]));
      for (const doc of existing) {
        if (!isDeepStrictEqual(doc, expected.get(doc._id)))
          throw Error("Conflict in " + name);
        expected.delete(doc._id);
      }
      if (expected.size) pending.push([col, [...expected.values()]]);
    }
    for (const [col, items] of pending) await col.insertMany(items);
    for (const [name, items] of Object.entries(docs)) {
      const col = dest.db.collection(name);
      for (const doc of items)
        if (!isDeepStrictEqual(doc, await col.findOne({ _id: doc._id })))
          throw Error("Mismatch in " + name);
      if ((await col.countDocuments()) !== items.length)
        throw Error("Count mismatch in " + name);
      console.log(name, items.length, "verified");
    }
  } finally {
    db.close();
    await dest.close();
  }
}
migrate().catch((e) => {
  console.error(
    "Migration stopped",
    e.name,
    e.code || "",
    /^(Conflict|Mismatch|Count mismatch) in /.test(e.message) ? e.message : "",
  );
  process.exitCode = 1;
});
