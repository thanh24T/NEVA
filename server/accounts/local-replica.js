const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { MongoClient } = require("mongodb");

const uri =
  "mongodb://127.0.0.1:27018/neva?replicaSet=nevaRS&directConnection=true";
async function ensureReplica() {
  const dir = path.join(require("../paths"), ".neva-mongo");
  let child,
    probe,
    initiated = false;
  try {
    for (let i = 0; i < 40; i++) {
      probe = new MongoClient(
        "mongodb://127.0.0.1:27018/?directConnection=true",
        { serverSelectionTimeoutMS: 700 },
      );
      const admin = probe.db("admin");
      let hello;
      try {
        hello = await admin.command({ hello: 1 });
      } catch (e) {
        if (!i && e.message.includes("ECONNREFUSED")) {
          fs.mkdirSync(dir, { recursive: true });
          const windows = path.join(
            process.env.ProgramFiles || "C:/Program Files",
            "MongoDB/Server/8.0/bin/mongod.exe",
          );
          const exe =
            process.env.NEVA_MONGOD ||
            (fs.existsSync(windows) ? windows : "mongod");
          child = spawn(
            exe,
            [
              "--dbpath",
              dir,
              "--bind_ip",
              "127.0.0.1",
              "--port",
              "27018",
              "--replSet",
              "nevaRS",
              "--logpath",
              path.join(dir, "mongod.log"),
              "--logappend",
              "--oplogSize",
              "128",
            ],
            { detached: true, windowsHide: true, stdio: "ignore" },
          );
          await require("node:events").once(child, "spawn");
          child.unref();
        } else if (!child || child.exitCode !== null) throw e;
      }
      if (hello?.setName === "nevaRS" && hello.isWritablePrimary) return;
      if (hello && !hello.setName && !initiated) {
        const opts = await admin.command({ getCmdLineOpts: 1 });
        if (
          !hello.isreplicaset ||
          path.resolve(opts.parsed.storage.dbPath) !== dir ||
          opts.parsed.replication.replSet !== "nevaRS"
        )
          throw Error("Unexpected MongoDB on 27018");
        await admin.command({
          replSetInitiate: {
            _id: "nevaRS",
            members: [{ _id: 0, host: "localhost:27018" }],
          },
        });
        initiated = true;
      }
      await probe.close();
      await delay(350);
    }
    throw Error("NEVA replica not ready");
  } finally {
    await probe.close();
  }
}
module.exports = { uri, ensureReplica };
