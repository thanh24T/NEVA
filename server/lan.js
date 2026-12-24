const http = require("node:http");
const { networkInterfaces } = require("node:os");

function lanAddress(
  interfaces = networkInterfaces(),
  preferred = process.env.NEVA_LAN_IP,
) {
  const candidates = [];
  for (const [name, entries] of Object.entries(interfaces)) {
    for (const ip of entries || []) {
      if (
        ip.internal ||
        ip.family !== "IPv4" ||
        !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip.address)
      )
        continue;
      if (preferred === ip.address) return preferred;
      if (
        /virtual|vethernet|vmware|vbox|vpn|tailscale|docker|wsl|loopback|bluetooth|tunnel|wireguard|wi-fi direct/i.test(
          name,
        )
      )
        continue;
      candidates.push({
        address: ip.address,
        wifi: /wi-?fi|wireless|wlan|^wl/i.test(name),
      });
    }
  }
  return (candidates.find((c) => c.wifi) || candidates[0])?.address;
}

function followLan(server, port, resolve = lanAddress, interval = 3000) {
  let current, listener;
  const sockets = new Set();
  function close() {
    current = undefined;
    listener?.close();
    listener = undefined;
    for (const socket of sockets) socket.destroy();
    sockets.clear();
  }
  function refresh() {
    const host = resolve();
    if (host === current) return;
    close();
    if (!host) return;
    current = host;
    const lan = (listener = http.createServer((req, res) =>
      server.emit("request", req, res),
    ));
    lan.on("upgrade", (req, socket, head) =>
      server.emit("upgrade", req, socket, head),
    );
    lan.on("connection", (socket) => {
      sockets.add(socket);
      socket.once("close", () => sockets.delete(socket));
    });
    lan.on("error", (e) => {
      if (lan !== listener) return;
      console.warn("NEVA LAN", host, e.code);
      close();
    });
    lan.listen(port, host, () =>
      console.log("NEVA LAN http://" + host + ":" + port),
    );
  }
  refresh();
  const timer = setInterval(refresh, interval);
  timer.unref();
  server.once("close", () => {
    clearInterval(timer);
    close();
  });
  return { refresh, address: () => listener?.address()?.address };
}
module.exports = { lanAddress, followLan };
