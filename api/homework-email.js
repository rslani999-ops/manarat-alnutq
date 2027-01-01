/* إرسال التمارين المنزلية إلى بريد الطالب/ولي الأمر المسجل في حسابه
   دون إظهار بريد الطرفين: الواجهة ترسل معرف الطالب فقط،
   والخادم يقرأ البريد من حساب الطالب ولا يعيده أبدًا. */
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { adminGetDoc } from './_firestore-admin.js';

const FIREBASE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));
const PROJECT = 'manarat-alnutq';

function field(doc, name) {
  const f = doc && doc.fields && doc.fields[name];
  return f && typeof f.stringValue === 'string' ? f.stringValue : '';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ success: false });
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return res.status(401).json({ success: false, message: 'للمسجلين فقط' });
  const token = auth.slice(7);
  let teacherUid = '';
  try {
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: 'https://securetoken.google.com/' + PROJECT,
      audience: PROJECT
    });
    teacherUid = payload.sub || payload.user_id || '';
  } catch { return res.status(401).json({ success: false, message: 'جلسة غير صالحة' }); }

  const { studentId, studentName, letter, message, sessionId, kind } = req.body || {};
  const kinds = { homework: 'تمارين منزلية', report: 'توصيات جلسة', story: 'قصة قصيرة' };
  const kindLabel = kinds[kind] || kinds.homework;
  if (!studentId || !message || String(message).length > 6000) {
    return res.status(400).json({ success: false, message: 'بيانات ناقصة' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return res.status(200).json({ success: false, message: 'خدمة الإيميل غير مفعلة بعد' });

  // قراءة خادمية بحساب الخدمة: مستند الطالب العام للتحقق من الملكية،
  // ومستند التواصل الخاص للبريد. الاحتياط الانتقالي بتوكن المعلم يعمل
  // فقط قبل تفعيل مفتاح الخدمة ويُحذف بعده.
  let studentDoc = await adminGetDoc('users/' + encodeURIComponent(studentId), req.headers['x-vercel-oidc-token']).catch(() => null);
  let contactDoc = studentDoc ? await adminGetDoc('users/' + encodeURIComponent(studentId) + '/private/contact', req.headers['x-vercel-oidc-token']).catch(() => null) : null;
  if (!studentDoc) {
    const docRes = await fetch(
      'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents/users/' + encodeURIComponent(studentId),
      { headers: { Authorization: 'Bearer ' + token } }
    );
    if (!docRes.ok) return res.status(403).json({ success: false, message: 'لا صلاحية لقراءة حساب الطالب' });
    studentDoc = await docRes.json().catch(() => null);
  }
  const ownerTeacher = field(studentDoc, 'teacherId');
  if (ownerTeacher && ownerTeacher !== teacherUid) {
    return res.status(403).json({ success: false, message: 'الطالب ليس من طلابك' });
  }
  const to = field(contactDoc, 'parentEmail') || field(contactDoc, 'email') || field(studentDoc, 'parentEmail') || field(studentDoc, 'email');
  if (!to || !to.includes('@')) {
    return res.status(200).json({ success: false, message: 'لا بريد مسجل في حساب الطالب' });
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.RESEND_FROM || 'Manarat Al-Nutq <onboarding@resend.dev>',
      to: [to],
      subject: kindLabel + ' - ' + (studentName || field(studentDoc, 'fullName') || 'الطالب') + (letter ? ' - حرف ' + letter : ''),
      text: String(message) + (kindLabel === kinds.homework && sessionId && /^[A-Za-z0-9_-]{1,128}$/.test(String(sessionId))
        ? '\n\n⭐ قيّم أداء طفلك في التمارين المنزلية: https://' + (req.headers.host || 'www.alnutq.com') + '/?homeworkRating=' + encodeURIComponent(String(sessionId))
        : '\n\nللدخول إلى منارة النطق: https://www.alnutq.com')
    })
  });
  const detail = await response.json().catch(() => ({}));
  if (!response.ok) {
    return res.status(502).json({ success: false, message: 'تعذر الإرسال: ' + (detail.message || detail.name || response.status) });
  }
  return res.status(200).json({ success: true, message: 'أُرسلت إلى بريد الطالب المسجل' });
}
