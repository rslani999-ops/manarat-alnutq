/* ========================================
   Manarat Al-Nutq - Vercel Function
   توليد الصور عبر Fanar وحفظها في Cloudflare R2
   v3.0 — فحص R2 أولًا، WebP مضغوط، وتحقق قبل إعلان الحفظ
   ======================================== */

import sharp from 'sharp';
import { createRemoteJWKSet, jwtVerify } from 'jose';

const FANAR_API_KEY = process.env.FANAR_API_KEY;
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL || "https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev";
const R2_UPLOAD_URL = process.env.R2_UPLOAD_URL || "https://manarat-api-v3.rslani999.workers.dev/api/r2-upload";

export function wordToFileName(word, extension = 'webp') {
  let hash = 0;
  for (let i = 0; i < word.length; i++) {
    const char = word.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  const hashStr = Math.abs(hash).toString(36);
  const safeName = word.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '_').substring(0, 20);
  return safeName + '_' + hashStr + '.' + extension;
}

export function isR2ImageUrl(url) {
  return typeof url === 'string'
    && url.startsWith('https://')
    && url.includes('.r2.dev/')
    && url.length < 2000;
}

async function r2FileExists(fileName) {
  try {
    const checkUrl = R2_UPLOAD_URL.replace(/\/r2-upload$/, '/r2-check')
      + '?fileName=' + encodeURIComponent(fileName);
    const response = await fetch(checkUrl);
    if (!response.ok) return false;
    const data = await response.json();
    return data.success === true && data.exists === true;
  } catch {
    return false;
  }
}

async function verifyPublicUrl(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { method: 'HEAD' });
      if (response.ok) return true;
    } catch {
      // نعيد المحاولة مرة واحدة بعد مهلة قصيرة
    }
    if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 500));
  }
  return false;
}

async function imageBytesFromFanar(value) {
  if (value.startsWith('http')) {
    const response = await fetch(value);
    if (!response.ok) throw new Error('تعذر تنزيل الصورة المولدة لحفظها');
    return Buffer.from(await response.arrayBuffer());
  }
  return Buffer.from(value, 'base64');
}

const FIREBASE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const DAILY_IMAGE_LIMIT = 20;

async function verifyUser(req) {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  try {
    const { payload } = await jwtVerify(auth.slice(7), FIREBASE_JWKS, {
      issuer: 'https://securetoken.google.com/manarat-alnutq',
      audience: 'manarat-alnutq'
    });
    return payload.sub || null;
  } catch { return null; }
}

async function checkDailyLimit(uid, token) {
  const day = new Date().toISOString().slice(0, 10);
  const docId = uid + '_' + day + '_image';
  const base = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents/ai_usage/' + encodeURIComponent(docId);
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  try {
    const getRes = await fetch(base, { headers });
    let count = 0;
    if (getRes.ok) {
      const doc = await getRes.json();
      count = parseInt(doc.fields?.count?.integerValue || '0', 10);
    }
    if (count >= DAILY_IMAGE_LIMIT) return false;
    await fetch(base + '?updateMask.fieldPaths=count&updateMask.fieldPaths=uid&updateMask.fieldPaths=day', {
      method: 'PATCH', headers,
      body: JSON.stringify({ fields: { count: { integerValue: String(count + 1) }, uid: { stringValue: uid }, day: { stringValue: day } } })
    });
    return true;
  } catch { return true; }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false, message: 'استخدم POST' });

  const uid = await verifyUser(req);
  if (!uid) return res.status(401).json({ success: false, message: 'توليد الصور للمسجلين فقط، سجل الدخول أولًا' });
  const word = typeof req.body?.word === 'string' ? req.body.word.trim() : '';
  if (!word) return res.status(400).json({ success: false, message: 'الكلمة مطلوبة' });
  if (word.length > 50) return res.status(400).json({ success: false, message: 'الكلمة طويلة جداً' });

  const webpFileName = wordToFileName(word, 'webp');
  const legacyPngFileName = wordToFileName(word, 'png');
  const webpPublicUrl = `${R2_PUBLIC_URL}/${webpFileName}`;
  const legacyPngPublicUrl = `${R2_PUBLIC_URL}/${legacyPngFileName}`;

  try {
    // 1) صورة محفوظة أصلًا؟ نرجعها بدون استهلاك Fanar وبدون الكتابة فوقها.
    if (await r2FileExists(webpFileName)) {
      return res.status(200).json({ success: true, saved: true, image: webpPublicUrl, word, source: 'r2-cache' });
    }
    if (await r2FileExists(legacyPngFileName)) {
      return res.status(200).json({ success: true, saved: true, image: legacyPngPublicUrl, word, source: 'r2-cache-legacy' });
    }

    if (!FANAR_API_KEY) {
      return res.status(500).json({ success: false, saved: false, message: 'مفتاح Fanar غير مُعدّ في إعدادات Vercel (FANAR_API_KEY)' });
    }

    if (!(await checkDailyLimit(uid, (req.headers.authorization || '').slice(7)))) {
      return res.status(429).json({ success: false, message: 'وصلت حد توليد الصور اليومي (20)، جرّب غدًا أو استخدم صور المكتبة الجاهزة' });
    }
    // 2) توليد صورة جديدة من Fanar.
    const fanarResponse = await fetch('https://api.fanar.qa/v1/images/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${FANAR_API_KEY}`
      },
      body: JSON.stringify({ model: 'Fanar-Oryx-IG-2', prompt: word, n: 1, size: '1024x1024' })
    });

    if (!fanarResponse.ok) {
      console.error(`Fanar API Error (${fanarResponse.status})`);
      return res.status(502).json({ success: false, saved: false, message: 'فشل توليد الصورة من Fanar' });
    }

    const fanarData = await fanarResponse.json();
    const generated = fanarData.data?.[0]?.b64_json || fanarData.data?.[0]?.url;
    if (!generated) {
      return res.status(502).json({ success: false, saved: false, message: 'لم يتم استلام صورة من Fanar' });
    }

    // 3) ضغط الصورة إلى WebP قبل الحفظ، حفاظًا على حصة R2 المجانية.
    let uploadBuffer;
    try {
      const originalBuffer = await imageBytesFromFanar(generated);
      uploadBuffer = await sharp(originalBuffer)
        .resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch (conversionError) {
      console.error('Image conversion error:', conversionError.message);
      return res.status(502).json({
        success: true,
        saved: false,
        image: generated.startsWith('http') ? generated : 'data:image/png;base64,' + generated,
        word,
        source: 'fanar-unsaved',
        message: 'تولدت الصورة لكن تعذر تجهيزها للحفظ في الموقع'
      });
    }

    // 4) الرفع إلى R2 ثم التحقق من الرابط العام قبل إعلان الحفظ.
    try {
      const uploadResponse = await fetch(R2_UPLOAD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: webpFileName, base64: uploadBuffer.toString('base64') })
      });
      const uploadData = await uploadResponse.json().catch(() => ({}));

      if (uploadResponse.ok && uploadData.success && await verifyPublicUrl(webpPublicUrl)) {
        return res.status(200).json({
          success: true,
          saved: true,
          image: webpPublicUrl,
          word,
          source: 'fanar-new',
          size: uploadBuffer.length
        });
      }
      console.error('R2 upload/verify failed:', uploadData);
    } catch (r2Error) {
      console.error('R2 connection error:', r2Error.message);
    }

    // الصورة تظهر للمعلم، لكن بوضوح أنها لم تُحفظ، ولا تُكتب في الكاش.
    return res.status(200).json({
      success: true,
      saved: false,
      image: 'data:image/webp;base64,' + uploadBuffer.toString('base64'),
      word,
      source: 'fanar-unsaved',
      message: 'تولدت الصورة لكن لم تُحفظ في الموقع؛ حاول مرة أخرى'
    });
  } catch (error) {
    console.error('Image service error:', error.message);
    return res.status(500).json({ success: false, saved: false, message: 'خطأ في خدمة الصور' });
  }
}
