/* إشعار إيميل للمعلم عند رسالة ولي أمر — Resend المجاني */
import { createRemoteJWKSet, jwtVerify } from 'jose';

const FIREBASE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false });
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ success: false, message: 'للمسجلين فقط' });
  try {
    await jwtVerify(auth.slice(7), FIREBASE_JWKS, {
      issuer: 'https://securetoken.google.com/manarat-alnutq',
      audience: 'manarat-alnutq'
    });
  } catch { return res.status(401).json({ success: false, message: 'جلسة غير صالحة' }); }
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(200).json({ success: false, message: 'خدمة الإيميل غير مفعلة بعد' });
  const { to, studentName, parentName, message } = req.body || {};
  if (!to || !message || String(message).length > 1000) return res.status(400).json({ success: false });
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
