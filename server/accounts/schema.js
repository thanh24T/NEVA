const identity = ["string", "int", "long", "double"];
const types = {
  uid: identity,
  version: "number",
  cash: "number",
  seq: "number",
  amount: "number",
  size: "number",
  price: "number",
  qty: "number",
  day: "string",
  symbol: "string",
  email: "string",
  expires: "date",
  salt: "string",
  verifier: "string",
  status: "string",
  at: "date",
  points: "array",
  shapes: "array",
  watch: "array",
  action: "string",
  market: "string",
  interval: "number",
  time: "number",
  bar: "object",
  article: "object",
  model: "string",
  report: "object",
  signal: "object",
  event: "object",
  stage: "string",
  hasPerps: "bool",
};
// Required BSON fields, unique compound keys, then read indexes.
const definitions = {
  users: ["email salt verifier", ["email"]],
  sessions: ["uid expires", [], ["uid"]],
  user_settings: ["uid", ["uid"]],
  watchlists: ["uid watch", ["uid"]],
  trading_accounts: ["uid cash version hasPerps seq", ["uid"], ["hasPerps"]],
  positions: ["uid symbol size", ["uid symbol"]],
  orders: ["uid symbol seq status price qty", ["uid seq"], ["uid symbol -seq"]],
  executions: ["uid symbol seq price qty", ["uid seq"], ["uid symbol -seq"]],
  conditional_orders: ["uid symbol status price", [], ["uid status symbol"]],
  transactions: ["uid symbol seq amount event", ["uid seq"]],
  equity_snapshots: ["uid at cash", [], ["uid -at"]],
  instruments: ["market symbol", ["market symbol"]],
  candles: [
    "market symbol interval time bar",
    ["market symbol interval -time"],
  ],
  news: ["article at", [], ["-at"]],
  analysis_jobs: ["uid symbol stage at", [], ["uid -at"]],
  risk_reports: ["symbol day report model", [], ["uid symbol -day"]],
  risk_signals: ["symbol day seq signal", ["reportId seq"]],
  model_versions: ["model at"],
  notifications: ["uid at action", [], ["uid -at"]],
  email_logs: ["uid symbol day status", ["uid symbol -day"]],
  audit_logs: ["uid at action", [], ["uid -at"]],
  chart_drawings: ["uid symbol interval shapes", ["uid symbol interval"]],
};
async function schema(db) {
  const names = new Set(
    (await db.listCollections().toArray()).map((c) => c.name),
  );
  if (
    names.has("reports") ||
    names.has("report_mail") ||
    (names.has("users") &&
      (await db.collection("users").findOne({ state: { $exists: true } })))
  )
    throw Error("Legacy database: migrate to a separate database first");
  for (const [name, [fields, unique = [], normal = []]] of Object.entries(
    definitions,
  )) {
    const required = fields.split(" ");
    const validator = {
      $jsonSchema: {
        bsonType: "object",
        required,
        properties: Object.fromEntries(
          required.map((f) => [f, { bsonType: types[f] }]),
        ),
      },
    };
    if (!names.has(name)) await db.createCollection(name, { validator });
    else await db.command({ collMod: name, validator });
    const col = db.collection(name);
    for (const spec of [...unique, ...normal]) {
      const keys = Object.fromEntries(
        spec
          .split(" ")
          .map((k) => [k.replace(/^-/, ""), k.startsWith("-") ? -1 : 1]),
      );
      await col.createIndex(keys, { unique: unique.includes(spec) });
    }
  }
  await db
    .collection("sessions")
    .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  await db
    .collection("conditional_orders")
    .createIndex(
      { uid: 1, symbol: 1, kind: 1 },
      { unique: true, partialFilterExpression: { status: "active" } },
    );
}
module.exports = { schema, definitions };
