const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once } = require("node:events");
const { lanAddress, followLan } = require("../server/lan");
const ip = (address) => [{ family: "IPv4", internal: false, address }];

test("Wi-Fi wins over virtual and disconnected adapters after DHCP changes", () => {
  const interfaces = {
    "vEthernet (WSL)": ip("172.19.0.1"),
    Ethernet: ip("169.254.1.2"),
    "Wi-Fi": ip("192.168.1.8"),
  };
  assert.equal(lanAddress(interfaces, "10.60.26.4"), "192.168.1.8");
  interfaces["Wi-Fi"] = ip("10.60.26.4");
  assert.equal(lanAddress(interfaces, "192.168.1.8"), "10.60.26.4");
  delete interfaces["Wi-Fi"];
  assert.equal(lanAddress(interfaces, ""), undefined);
});

test("HTTP and upgrades follow a new address without restarting the main server", async (t) => {
  const main = http.createServer((req, res) => res.end("NEVA"));
  main.on("upgrade", (req, socket) =>
    socket.end(
      "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: test\r\n\r\n",
    ),
  );
  main.listen(0, "127.0.0.1");
  await once(main, "listening");
  t.after(() => main.close());
  const { port } = main.address();
  let host = "127.0.0.2";
  const lan = followLan(main, port, () => host);
  for (const address of ["127.0.0.2", "127.0.0.3"]) {
    host = address;
    lan.refresh();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(lan.address(), host);
    assert.equal(
      await (await fetch("http://" + host + ":" + port)).text(),
      "NEVA",
    );
    const req = http.get({
      host,
      port,
      headers: { Connection: "Upgrade", Upgrade: "test" },
    });
    const [res, socket] = await once(req, "upgrade");
    assert.equal(res.statusCode, 101);
    socket.destroy();
    host = undefined;
    lan.refresh();
    assert.equal(lan.address(), undefined);
  }
});
