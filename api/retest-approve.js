/* نقطة مؤقتة لإعادة اختبار المتاحين: اعتماد معلم تجريبي فقط، تُحذف بعد الاختبار. */
import { createHash } from 'crypto';
import { adminAccessToken } from './_firestore-admin.js';
const TOKEN_HASH = '67963d11865e97b95dc23b0f3642ca87d83ad4b20cfeabddf360612e0749026d';
const BASE = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false });
  const given = String(req.headers['x-retest-token'] || '');
  if (createHash('sha256').update(given).digest('hex') !== TOKEN_HASH) return res.status(403).json({ success: false });
  const uid = String((req.body && req.body.uid) || '');
  if (!/^[A-Za-z0-9]{10,64}$/.test(uid)) return res.status(400).json({ success: false });
  const token = await adminAccessToken(req.headers['x-vercel-oidc-token']).catch(() => null);
  if (!token) return res.status(503).json({ success: false, message: 'no-wif' });
  const H = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const r = await fetch(BASE + '/users/' + uid, { headers: H });
  if (!r.ok) return res.status(404).json({ success: false });
  const doc = await r.json(); const f = doc.fields || {};
  const name = (f.fullName && f.fullName.stringValue) || '';
  const role = (f.role && f.role.stringValue) || '';
  const status = (f.status && f.status.stringValue) || '';
  if (role !== 'teacher' || status !== 'pending' || !name.startsWith('معلم اختبار إعادة')) return res.status(403).json({ success: false, message: 'not-test-teacher' });
  const url = BASE + '/users/' + uid + '?updateMask.fieldPaths=status&updateMask.fieldPaths=isApproved';
  const p = await fetch(url, { method: 'PATCH', headers: H, body: JSON.stringify({ fields: { status: { stringValue: 'approved' }, isApproved: { booleanValue: true } } }) });
  return res.status(p.ok ? 200 : 502).json({ success: p.ok });
}
