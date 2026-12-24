const { fail } = require("./request");
const { createHash } = require("node:crypto");
const hash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
function resources(db, atomic) {
  const c = (name) => db.collection(name);
  async function remember(uid, symbol, day, data = {}, session = null) {
    if (!session) return atomic((tx) => remember(uid, symbol, day, data, tx));
    const { points = [], ...report } = data;
    const model = String(report.model || "unknown"),
      at = new Date();
    const modelId = hash([
      model,
      report.analysis_model,
      report.analysis_version,
    ]);
    const reportId = hash([uid, symbol, day, data]);
    const options = { session, upsert: true };
    await c("model_versions").updateOne(
      { _id: modelId },
      {
        $setOnInsert: {
          at,
          model,
          llm: report.analysis_model ?? null,
          version: report.analysis_version ?? null,
        },
      },
      options,
    );
    const inserted = await c("risk_reports").updateOne(
      { _id: reportId },
      { $setOnInsert: { uid, symbol, day, model, modelId, at, report } },
      options,
    );
    if (inserted.upsertedCount && points.length) {
      await c("risk_signals").insertMany(
        points.map((signal, seq) => ({ reportId, seq, symbol, day, signal })),
        { session },
      );
      if (uid != null)
        await c("notifications").insertOne(
          {
            uid,
            action: "risk_report",
            symbol,
            day,
            reportId,
            at,
            read: false,
          },
          { session },
        );
    }
    return reportId;
  }
  async function retrieve(reportId, uid) {
    const row = await c("risk_reports").findOne({ _id: reportId, uid });
    if (!row) return null;
    const points = await c("risk_signals")
      .find({ reportId })
      .sort({ seq: 1 })
      .toArray();
    return { ...row.report, points: points.map((p) => p.signal) };
  }
  async function job(job, stage) {
    const { report, id, ...fields } = job;
    const at = new Date();
    await c("analysis_jobs").updateOne(
      { _id: id },
      {
        $set: { ...fields, stage, at },
        $push: { steps: { at, stage, message: fields.message } },
      },
      { upsert: true },
    );
  }
  const cache = new Map();
  async function market(name, key, items) {
    if (!items?.length) return;
    const now = Date.now();
    if (now - (cache.get(key) || 0) < (name === "instruments" ? 600000 : 15000))
      return;
    cache.set(key, now);
    try {
      const ops = items.map((item) => ({
        updateOne: {
          filter: { _id: item._id },
          update: { $set: item },
          upsert: true,
        },
      }));
      await c(name).bulkWrite(ops, { ordered: false });
    } catch (e) {
      cache.delete(key);
      throw e;
    }
  }
  function drawingKey(uid, symbol, r) {
    if (
      !/^[A-Z0-9][a-zA-Z0-9._-]{0,30}$/.test(symbol) ||
      typeof symbol !== "string" ||
      !Number.isInteger(r) ||
      r < 0 ||
      r > 4
    )
      fail(400, "Mã hoặc khung giá không hợp lệ.");
    return { uid, symbol, interval: r };
  }
  return {
    remember,
    retrieve,
    job,
    latest: async (uid, symbol) =>
      (
        await c("risk_reports").findOne(
          { uid, symbol },
          { sort: { day: -1, at: -1 } },
        )
      )?.day,
    latestReport: async (uid, symbol) => {
      const row = await c("risk_reports").findOne(
        { uid, symbol },
        { sort: { day: -1, at: -1 } },
      );
      return row ? retrieve(row._id, uid) : null;
    },
    async getJob(uid, id) {
      const row = await c("analysis_jobs").findOne({ _id: id, uid });
      if (!row) return;
      return {
        ...row,
        id,
        report: row.reportId ? await retrieve(row.reportId, uid) : undefined,
      };
    },
    async drawings(uid, symbol, r, shapes) {
      const key = drawingKey(uid, symbol, r);
      if (shapes !== undefined) {
        if (
          !Array.isArray(shapes) ||
          shapes.length > 100 ||
          !shapes.every(
            (s) =>
              s &&
              (s.kind === "horizontal"
                ? Number.isFinite(s.value)
                : s.kind === "trend" &&
                  Array.isArray(s.points) &&
                  s.points.length === 2 &&
                  s.points[0]?.time < s.points[1]?.time &&
                  s.points.every(
                    (p) =>
                      Number.isSafeInteger(p?.time) && Number.isFinite(p.value),
                  )),
          )
        )
          fail(400, "Bản vẽ không hợp lệ.");
        await c("chart_drawings").updateOne(
          key,
          { $set: { shapes, at: new Date() } },
          { upsert: true },
        );
      }
      return { shapes: (await c("chart_drawings").findOne(key))?.shapes || [] };
    },
    async activity(uid, kind) {
      if (
        ![
          "notifications",
          "equity_snapshots",
          "orders",
          "executions",
          "transactions",
          "conditional_orders",
          "audit_logs",
        ].includes(kind)
      )
        fail(404, "Không hỗ trợ.");
      return {
        items: await c(kind)
          .find({ uid })
          .sort({ at: -1, seq: -1 })
          .limit(100)
          .toArray(),
      };
    },
    instruments: (marketName, rows) =>
      market(
        "instruments",
        marketName,
        rows.map(({ id, name, exchange }) => ({
          _id: marketName + ":" + id,
          symbol: id,
          market: marketName,
          name: name || id,
          exchange: exchange || marketName,
        })),
      ),
    candles: (venue, symbol, interval, rows) => {
      const key = [venue, symbol, interval].join(":");
      return market(
        "candles",
        key,
        rows.map((bar) => ({
          market: venue,
          symbol,
          interval,
          time: Date.parse(bar.t),
          bar,
          _id: key + ":" + bar.t,
        })),
      );
    },
    news: (items) =>
      market(
        "news",
        "headlines",
        items.map((article) => ({ _id: article.id, article, at: new Date() })),
      ),
    translation: (id, text) =>
      c("news").updateOne(
        { _id: id },
        { $set: { "article.translation": text } },
      ),
  };
}
module.exports = { resources };
