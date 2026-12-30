// Serves the onnxruntime-web WASM runtime (MIT) for the experimental
// listening assistant from R2, same-origin so the browser can load it.
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL || "https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev";
const ALLOWED = {
  "ort-wasm-simd-threaded.wasm": "application/wasm",
  "ort-wasm-simd-threaded.mjs": "text/javascript; charset=utf-8"
};

export default async function handler(req, res) {
  const file = req.query && req.query.file;
  if (!ALLOWED[file]) {
    return res.status(404).json({ success: false, message: "غير موجود" });
  }
  try {
    const upstream = await fetch(`${R2_PUBLIC_URL}/listening-assistant/ort/${file}`);
    if (!upstream.ok || !upstream.body) {
      return res.status(502).json({ success: false, message: "تعذر جلب ملف التشغيل" });
    }
    res.setHeader("Content-Type", ALLOWED[file]);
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
    console.error("listening-ort proxy error:", error.message);
    return res.status(502).json({ success: false, message: "تعذر جلب ملف التشغيل" });
  }
}
