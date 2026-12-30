// Proxy for the experimental listening-assistant model parts stored in R2.
// R2 public URLs send no CORS headers, so the browser fetches same-origin
// here and this function streams the part from R2. Preview feature:
// model zipformer_p-arabic-v2 int8 under Quran-Lab No-Profit License 1.1
// (free platform only); LICENSE.txt sits beside the parts in R2.
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL || "https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev";
const PARTS = 9;

export default async function handler(req, res) {
  const part = Number((req.query && req.query.part) || 0);
  if (!Number.isInteger(part) || part < 0 || part >= PARTS) {
    return res.status(400).json({ success: false, message: "part غير صالح" });
  }
  const name = `listening-assistant/model-v2.int8.onnx.part${String(part).padStart(2, "0")}`;
  try {
    const upstream = await fetch(`${R2_PUBLIC_URL}/${name}`);
    if (!upstream.ok || !upstream.body) {
      return res.status(502).json({ success: false, message: "تعذر جلب جزء النموذج" });
    }
    res.setHeader("Content-Type", "application/octet-stream");
    const len = upstream.headers.get("content-length");
    if (len) res.setHeader("Content-Length", len);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    const reader = upstream.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
    return res.end();
  } catch (error) {
    console.error("listening-model proxy error:", error.message);
    return res.status(502).json({ success: false, message: "تعذر جلب جزء النموذج" });
  }
}
