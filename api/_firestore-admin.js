/* قراءة خادمية آمنة من Firestore بحساب خدمة Firebase (مجاني ضمن حصة Spark).
   يحتاج متغير بيئة في Vercel: FIREBASE_SERVICE_ACCOUNT_JSON = محتوى ملف JSON
   لحساب الخدمة كاملًا في سطر واحد. لا يُرسل المفتاح في المحادثة أبدًا؛
   يلصقه ابومعاذ بنفسه في إعدادات Vercel. بدون المتغير ترجع الدالة null
   فيستخدم المستدعي القراءة الانتقالية بتوكن المستخدم (تُحذف بعد تفعيل المفتاح). */
import { SignJWT, importPKCS8 } from 'jose';

let cachedToken = null, cachedExp = 0;

export async function adminAccessToken() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  if (cachedToken && Date.now() < cachedExp - 60000) return cachedToken;
  const sa = JSON.parse(raw);
  const key = await importPKCS8(sa.private_key, 'RS256');
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/datastore'
  }).setProtectedHeader({ alg: 'RS256' })
    .setIssuer(sa.client_email).setSubject(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now).setExpirationTime(now + 3600).sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error('تعذر الحصول على توكن حساب الخدمة');
  cachedToken = data.access_token;
  cachedExp = Date.now() + (data.expires_in || 3600) * 1000;
  return cachedToken;
}

export async function adminGetDoc(path) {
  const token = await adminAccessToken();
  if (!token) return null;
  const res = await fetch(
    'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents/' + path,
    { headers: { Authorization: 'Bearer ' + token } });
  if (res.status === 404) return {};
  if (!res.ok) throw new Error('Firestore admin read ' + res.status);
  return res.json();
}
