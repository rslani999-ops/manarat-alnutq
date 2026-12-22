/* ========================================
   Manarat Al-Nutq - Vercel Function
   تقدير استهلاك تخزين R2 للإدارة فقط
   يقرأ أحجام الملفات المعروفة (HEAD) دون حذف أو تعديل أي ملف.
   ======================================== */

import { createRemoteJWKSet, jwtVerify } from 'jose';

const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || 'https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev').replace(/\/$/, '');
const ADMIN_EMAIL = 'manarat.alnutq@gmail.com';
const MAX_URLS = 2000;
const BATCH_SIZE = 40;

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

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

async function verifyAdmin(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return false;
  try {
    const { payload } = await jwtVerify(auth.slice(7), FIREBASE_JWKS, {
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

async function measureGroup(urls) {
  const unique = [...new Set((Array.isArray(urls) ? urls : []).filter(isAllowedR2Url))];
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
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'استخدم POST' });
  if (!(await verifyAdmin(req))) {
    return res.status(403).json({ success: false, message: 'هذا المؤشر للإدارة فقط' });
  }

  const groups = req.body?.groups || {};
  const names = ['library', 'evidence', 'generated'];
  const totalUrls = names.reduce(
    (sum, name) => sum + (Array.isArray(groups[name]) ? groups[name].length : 0),
    0
  );
  if (totalUrls > MAX_URLS) {
    return res.status(400).json({ success: false, message: 'عدد الملفات أكبر من الحد المسموح للقياس' });
  }

  try {
    const result = {};
    for (const name of names) {
      result[name] = await measureGroup(groups[name]);
    }
    const totalBytes = names.reduce((sum, name) => sum + result[name].bytes, 0);
    return res.status(200).json({
      success: true,
      estimated: true,
      measuredAt: new Date().toISOString(),
      groups: result,
      totalBytes
    });
  } catch (error) {
    console.error('R2 usage error:', error.message);
    return res.status(500).json({ success: false, message: 'تعذر قياس استهلاك التخزين الآن' });
  }
}
