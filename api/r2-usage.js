/* ========================================
   Manarat Al-Nutq - Vercel Function
   قياس تقديري لاستهلاك تخزين R2 — لمدير الموقع فقط
   يقرأ أحجام الملفات المعروفة (HEAD) دون حذف أو تعديل أي ملف،
   وبلا أي مفتاح Cloudflare: الرقم حد أدنى مقاس من الملفات المعروفة،
   وليس رقم الفوترة الرسمي (الملفات القديمة/اليتيمة غير المرتبطة
   بسجلات المنصة لا تظهر فيه).
   ======================================== */

const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || 'https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev').replace(/\/$/, '');
const ADMIN_EMAIL = 'manarat.alnutq@gmail.com';
const QUOTA_BYTES = 10 * 1024 * 1024 * 1024; // الحصة المجانية 10GB
const MAX_URLS = 4000;
const BATCH_SIZE = 60;
const GROUP_NAMES = ['library', 'audio', 'evidence', 'generated'];

/* لا نقبل إلا ملفات حاوية R2 الخاصة بالموقع نفسه، حتى لا تتحول الخدمة إلى وسيط مفتوح. */
export function isAllowedR2Url(url) {
  return typeof url === 'string'
    && url.length < 2000
    && url.startsWith(R2_PUBLIC_URL + '/');
}

export function usageLevel(percent) {
  if (percent >= 95) return 'critical';
  if (percent >= 80) return 'warning';
  return 'ok';
}

export function quotaPercent(totalBytes) {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) return 0;
  return Math.min(100, (totalBytes / QUOTA_BYTES) * 100);
}

async function verifyAdmin(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return false;
  try {
    const { createRemoteJWKSet, jwtVerify } = await import('jose');
    const jwks = createRemoteJWKSet(
      new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
    );
    const { payload } = await jwtVerify(auth.slice(7), jwks, {
      issuer: 'https://securetoken.google.com/manarat-alnutq',
      audience: 'manarat-alnutq'
    });
    return payload.email === ADMIN_EMAIL;
  } catch {
    return false;
  }
}

async function headSize(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
    if (!response.ok) return { ok: false, bytes: 0 };
    const length = Number(response.headers.get('content-length'));
    if (!Number.isFinite(length) || length < 0) return { ok: false, bytes: 0 };
    return { ok: true, bytes: length };
  } catch {
    return { ok: false, bytes: 0 };
  } finally {
    clearTimeout(timer);
  }
}

async function measureGroup(urls, seen) {
  const unique = [...new Set((Array.isArray(urls) ? urls : []).filter(isAllowedR2Url))]
    .filter(url => !seen.has(url));
  unique.forEach(url => seen.add(url));
  let bytes = 0;
  let measured = 0;
  for (let i = 0; i < unique.length; i += BATCH_SIZE) {
    const batch = unique.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(batch.map(headSize));
    results.forEach(result => {
      if (result.ok) {
        measured += 1;
        bytes += result.bytes;
      }
    });
  }
  return { files: unique.length, measured, missing: unique.length - measured, bytes };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'استخدم POST' });
  if (!(await verifyAdmin(req))) {
    return res.status(403).json({ success: false, message: 'هذا المؤشر لمدير الموقع فقط' });
  }

  const groups = req.body?.groups || {};
  const totalUrls = GROUP_NAMES.reduce(
    (sum, name) => sum + (Array.isArray(groups[name]) ? groups[name].length : 0),
    0
  );
  if (totalUrls > MAX_URLS) {
    return res.status(400).json({ success: false, message: 'عدد الملفات أكبر من الحد المسموح للقياس' });
  }

  try {
    const seen = new Set();
    const result = {};
    for (const name of GROUP_NAMES) {
      result[name] = await measureGroup(groups[name], seen);
    }
    const totalBytes = GROUP_NAMES.reduce((sum, name) => sum + result[name].bytes, 0);
    const totalFiles = GROUP_NAMES.reduce((sum, name) => sum + result[name].measured, 0);
    const totalMissing = GROUP_NAMES.reduce((sum, name) => sum + result[name].missing, 0);
    const percent = quotaPercent(totalBytes);
    return res.status(200).json({
      success: true,
      estimated: true,
      measuredAt: new Date().toISOString(),
      groups: result,
      totalBytes,
      totalFiles,
      totalMissing,
      quotaBytes: QUOTA_BYTES,
      percent,
      level: usageLevel(percent)
    });
  } catch (error) {
    console.error('R2 usage error:', error.message);
    return res.status(500).json({ success: false, message: 'تعذر قياس استهلاك التخزين الآن' });
  }
}
