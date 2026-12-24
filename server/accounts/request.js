const fail = (status, message) => {
  throw Object.assign(Error(message), { status });
};
async function readBody(req, maxLength = 4096) {
  if (req.method !== "POST") fail(405, "Phương thức không hỗ trợ.");
  if (!req.headers["content-type"]?.startsWith("application/json"))
    fail(415, "Cần dữ liệu JSON.");
  let raw = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > maxLength) fail(413, "Yêu cầu quá dài.");
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {}
  if (!data || typeof data !== "object") fail(400, "Yêu cầu không hợp lệ.");
  return data;
}
module.exports = { fail, readBody };
