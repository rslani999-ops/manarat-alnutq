/* إشعار إيميل للمعلم عند رسالة ولي أمر — Resend المجاني */
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { adminGetDoc } from './_firestore-admin.js';

const FIREBASE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false });
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ success: false, message: 'للمسجلين فقط' });
  let studentUid = '';
  try {
    const { payload } = await jwtVerify(auth.slice(7), FIREBASE_JWKS, {
      issuer: 'https://securetoken.google.com/manarat-alnutq',
      audience: 'manarat-alnutq'
    });
    studentUid = payload.sub || payload.user_id || '';
  } catch { return res.status(401).json({ success: false, message: 'جلسة غير صالحة' }); }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(200).json({ success: false, message: 'خدمة الإيميل غير مفعلة بعد' });
  const { studentName, parentName, message } = req.body || {};
  if (!message || String(message).length > 1000) return res.status(400).json({ success: false });
  // لا يقبل الخادم عنوان بريد من الواجهة: يشتق معلم الطالب من مستنده
  // ويقرأ بريد المعلم من مستند التواصل الخاص بحساب الخدمة.
  const f = (doc, n) => (doc && doc.fields && doc.fields[n] && doc.fields[n].stringValue) || '';
  let to = '';
  try {
    const studentDoc = await adminGetDoc('users/' + encodeURIComponent(studentUid), req.headers['x-vercel-oidc-token']);
    const teacherId = f(studentDoc, 'teacherId');
    if (teacherId) {
      const contact = await adminGetDoc('users/' + encodeURIComponent(teacherId) + '/private/contact', req.headers['x-vercel-oidc-token']);
      to = f(contact, 'email');
      if (!to) { const tDoc = await adminGetDoc('users/' + encodeURIComponent(teacherId), req.headers['x-vercel-oidc-token']); to = f(tDoc, 'email'); }
    }
  } catch (e) {}
  if (!to) to = 'manarat.alnutq@gmail.com';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.RESEND_FROM || 'Manarat Al-Nutq <onboarding@resend.dev>',
      to: [to],
      subject: 'رسالة جديدة من ولي أمر الطالب ' + (studentName || ''),
      text: 'وصلتك رسالة جديدة في منارة النطق.\n\nالطالب: ' + (studentName || '') + '\nولي الأمر: ' + (parentName || '') + '\nالرسالة: ' + message + '\n\nافتح لوحة المعلم للرد: https://manarat-alnutq.vercel.app'
    })
  });
  const detail = await response.json().catch(() => ({}));
  return res.status(response.ok ? 200 : 502).json({ success: response.ok, message: detail.message || detail.name || '' });
}
