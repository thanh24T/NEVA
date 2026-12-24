const projectRoot = require("../paths");
const { spawn } = require("node:child_process");

function sendMail(email, report) {
  const { summary, analysis, points } = report;
  const payload = JSON.stringify({
    email,
    symbol: summary.symbol,
    day: summary.day,
    analysis,
    alerts: points.filter((p) => p.alert).length,
    minutes: points.length,
    closing: points.at(-1).alert,
  });
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.NEVA_PYTHON || "python",
      ["-I", "-B", "AI_MODEL/report_mail.py"],
      {
        cwd: projectRoot,
        windowsHide: true,
        timeout: 45000,
        stdio: ["pipe", "ignore", "ignore"],
      },
    );
    child.once("error", reject);
    child.stdin.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(Error("SMTP")),
    );
    child.stdin.end(payload, "utf8");
  });
}

async function deliver(accounts, user, report, send = sendMail) {
  if (!report?.analysis?.trim() || !report.points?.length) return;
  const key = [user.id, report.summary.symbol, report.summary.day];
  const state = await accounts.mailState(...key);
  if (state === "sent" || state === "sending") return state;
  if (
    !["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"].every((k) =>
      process.env[k]?.trim(),
    )
  )
    return "unconfigured";
  if (!(await accounts.claimMail(...key))) return accounts.mailState(...key);
  let status;
  try {
    await send(user.email, report);
    status = "sent";
  } catch {
    status = "failed";
  }
  await accounts.finishMail(...key, status);
  return status;
}
module.exports = { deliver };
