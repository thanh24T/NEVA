const { spawn } = require("node:child_process");
const { lanAddress } = require("../server/lan");
const { setTimeout: delay } = require("node:timers/promises");

const args = process.argv.slice(2);
const auto = !args.some((v) =>
  ["--localhost", "--tunnel", "localhost", "tunnel"].includes(v),
);

async function ready(host) {
  try {
    const response = await fetch(`http://${host}:8787/api/me`, {
      signal: AbortSignal.timeout(1500),
    });
    return (
      response.status === 401 &&
      (await response.json()).message === "Vui lòng đăng nhập lại."
    );
  } catch {
    return false;
  }
}

let backend;
async function start() {
  if (!(await ready("127.0.0.1"))) {
    backend = spawn(
      process.execPath,
      [
        "--env-file-if-exists=.env",
        "--env-file-if-exists=.env.risk.local",
        "server/index.js",
        "--web",
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          NEVA_AUTO_LAN: auto ? "1" : "0",
          NEVA_LAN_IP: auto ? process.env.NEVA_LAN_IP || "" : "",
        },
      },
    );
    for (let i = 0; i < 40 && !(await ready("127.0.0.1")); i++) {
      if (backend.exitCode !== null)
        throw Error("Không thể khởi động máy chủ NEVA.");
      await delay(250);
    }
    if (!(await ready("127.0.0.1")))
      throw Error("NEVA chưa phản hồi trên cổng 8787.");
  }
  runExpo(auto ? lanAddress() : undefined);
}
function runExpo(lan) {
  if (lan) console.log("NEVA trên điện thoại: http://" + lan + ":8787");
  else if (auto) console.warn("Đang chờ kết nối mạng LAN hoặc Wi-Fi.");
  let restart = false;
  const expo = spawn(
    process.execPath,
    [require.resolve("expo/bin/cli"), "start", ...args],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        ...(lan && { REACT_NATIVE_PACKAGER_HOSTNAME: lan }),
      },
    },
  );
  const timer =
    auto &&
    setInterval(() => {
      const next = lanAddress();
      if (!next || next === lan || restart) return;
      console.log("Wi-Fi đã đổi. Quét lại mã QR mới trong Expo Go.");
      restart = true;
      expo.kill();
    }, 3500);
  expo.once("exit", (code) => {
    if (timer) clearInterval(timer);
    if (restart) return runExpo(lanAddress());
    backend?.kill();
    process.exitCode = code ?? 0;
  });
}
start().catch((error) => {
  backend?.kill();
  console.error(error.message);
  process.exitCode = 1;
});
