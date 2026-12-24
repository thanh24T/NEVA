const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { createAccounts } = require("../server/accounts/accounts");
const { wordlist } = require("@scure/bip39/wordlists/english");
test("registration, isolation, quotes, version and session revocation", async (t) => {
  const uri = process.env.NEVA_TEST_MONGO
    ? require("../server/accounts/local-replica").uri.replace(
        "/neva?",
        "/neva_test_" +
          require("node:crypto").randomUUID().replaceAll("-", "") +
          "?",
      )
    : ":memory:";
  const store = createAccounts(uri);
  await store.init();
  t.after(async () => {
    await store.close();
    if (uri === ":memory:") return;
    const client = new (require("mongodb").MongoClient)(uri);
    try {
      const db = client.db();
      assert.match(db.databaseName, /^neva_test_[a-f0-9]{32}$/);
      await db.dropDatabase();
    } finally {
      await client.close();
    }
  });
  const feed = { status: "online", quotes: { MSFT: { p: 110 } } };
  async function req(route, data, token = "") {
    const request = Object.assign(Readable.from([JSON.stringify(data)]), {
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      socket: { remoteAddress: "test" },
      method: "POST",
    });
    const res = {
      statusCode: 200,
      end(v) {
        this.body = JSON.parse(v);
      },
    };
    await store.handle(request, res, "api/" + route, null, () => feed);
    return res;
  }
  let first;
  for (const email of ["a@example.org", "b@example.org"]) {
    const reg = await req("register", { email });
    const { phrase } = reg.body;
    assert.equal(phrase.split(" ").length, 6);
    assert.ok(phrase.split(" ").every((x) => wordlist.includes(x)));
    assert.equal((await req("register", { email })).statusCode, 409);
    assert.equal(
      (
        await req("login", {
          email,
          phrase: phrase.split(" ").reverse().join(" "),
        })
      ).statusCode,
      401,
    );
    const login = await req("login", { email, phrase });
    const token = login.body.token;
    assert.ok(token);
    assert.deepEqual(login.body.watch, []);
    assert.deepEqual(login.body.account.history, []);
    if (!first) {
      first = token;
      const watch = await req("watch", { id: "MSFT", version: 0 }, token);
      assert.deepEqual(watch.body.watch, ["MSFT"]);
      const order = {
        id: "MSFT",
        product: "xyz",
        sign: 1,
        qty: 2,
        leverage: 10,
        price: 1,
        version: 1,
      };
      assert.equal((await req("trade", order, token)).statusCode, 409);
      feed.updated = Date.now();
      feed.quotes.MSFT.time = new Date().toISOString();
      assert.equal((await req("trade", order, token)).statusCode, 409);
      feed.xyzReady = true;
      feed.perps = {
        MSFT: {
          perp: true,
          p: 109.98,
          ask: 110,
          bid: 109.95,
          time: feed.quotes.MSFT.time,
          quoteTime: feed.quotes.MSFT.time,
        },
      };
      feed.quotes.MSFT.p = 98;
      assert.equal(
        (await req("trade", order, token)).body.account.positions.MSFT.avg,
        110,
      );
      assert.equal((await req("trade", order, token)).statusCode, 409);
      assert.equal(
        (await store.current(token)).state.account.positions.MSFT.margin,
        22,
      );
      feed.perps.XYZ100 = { ...feed.perps.MSFT };
      const indexOrder = { ...order, id: "XYZ100", version: 2 };
      assert.equal(
        (await req("trade", indexOrder, token)).body.account.positions.XYZ100
          .size,
        2,
      );
      delete feed.perps.XYZ100;
      assert.equal(
        (await req("trade", { ...indexOrder, version: 3 }, token)).statusCode,
        400,
      );
      await store.remember(
        (await store.current(token)).id,
        "MSFT",
        "2026-12-15",
      );
    } else
      assert.equal(
        await store.latest((await store.current(token)).id, "MSFT"),
        undefined,
      );
  }
  assert.equal((await store.current(first)).state.account.history.length, 2);
  const edit = { id: "MSFT", version: 3, exits: { tp: 115, sl: 107 } };
  assert.equal((await req("exits", edit, first)).statusCode, 200);
  assert.equal((await req("exits", edit, first)).statusCode, 409);
  Object.assign(feed.perps.MSFT, { bid: 116, ask: 117, p: 116 });
  assert.ok(store.crossed("MSFT", feed.perps.MSFT));
  await store.settlePerps(feed.perps);
  assert.ok(!store.crossed("MSFT", feed.perps.MSFT));
  const settled = (await store.current(first)).state;
  const uid = (await store.current(first)).id;
  const key = [uid, "MSFT", "2026-12-15"];
  assert.equal(await store.latest(uid, "MSFT"), key[2]);
  assert.equal(
    (
      await Promise.all([store.claimMail(...key), store.claimMail(...key)])
    ).filter(Boolean).length,
    1,
  );
  await store.finishMail(...key, "sent");
  assert.equal(await store.mailState(...key), "sent");
  assert.equal(await store.claimMail(...key), false);
  assert.equal(settled.version, 5);
  assert.equal(settled.account.positions.MSFT.size, 0);
  assert.equal(settled.account.history[0].kind, "Chốt lời");
  assert.equal(settled.account.history[0].realized, 12);
  await req("logout", {}, first);
  assert.ok(!(await store.current(first)));
});
