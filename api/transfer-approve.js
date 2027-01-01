/* نقطة اعتماد مؤقتة لاختبار انتقال الطالب: معلم تجريبي فقط،
   محمية برمز لمرة واحدة (تجزئته فقط) وتُحذف بعد الاختبار. */
import { createHash } from 'crypto';
import { adminAccessToken } from './_firestore-admin.js';

const TOKEN_HASH = '6655eab971c3029fe4acee4e2dffb051a20ac79a1de04f98f6aff4d18b7a3970';
const BASE = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false });
  const given = String(req.headers['x-approve-token'] || '');
  if (createHash('sha256').update(given).digest('hex') !== TOKEN_HASH) {
    return res.status(403).json({ success: false });
  }
  const uid = String((req.body && req.body.uid) || '');
  if (!/^[A-Za-z0-9]{10,64}$/.test(uid)) return res.status(400).json({ success: false });
  const token = await adminAccessToken(req.headers['x-vercel-oidc-token']).catch(() => null);
  if (!token) return res.status(503).json({ success: false, message: 'no-wif' });
  const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const getRes = await fetch(BASE + '/users/' + uid, { headers: H });
  if (!getRes.ok) return res.status(404).json({ success: false, stage: 'get', status: getRes.status });
  const doc = await getRes.json();
  const f = doc.fields || {};
  const role = f.role && f.role.stringValue;
  const school = (f.schoolName && f.schoolName.stringValue) || '';
  if (role !== 'teacher' || !school.startsWith('Transfer Test School ')) {
    return res.status(403).json({ success: false, stage: 'guard' });
  }
  const patchRes = await fetch(BASE + '/users/' + uid +
    '?updateMask.fieldPaths=status&updateMask.fieldPaths=isApproved', {
    method: 'PATCH', headers: H,
    body: JSON.stringify({ fields: {
      status: { stringValue: 'approved' },
      isApproved: { booleanValue: true }
    } })
  });
  if (!patchRes.ok) return res.status(502).json({ success: false, stage: 'patch', status: patchRes.status });
  return res.status(200).json({ success: true });
}
