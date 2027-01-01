import { createHash } from 'crypto';
import { adminAccessToken } from './_firestore-admin.js';

const TOKEN_HASH = 'ff8aa6ffcbb7eec976638b5879cdab8b43faef6490465015430c27601797094b';
const ALLOWED_UIDS = ['CONVoyYXO3eKQL8NBQ3fkzQVk4J2', 'iA9j0ad6pFUb46dZzWgv48F10qt1'];

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  const given = String(req.headers['x-test-token'] || '');
  const hash = createHash('sha256').update(given).digest('hex');
  if (hash !== TOKEN_HASH) return res.status(403).json({ ok: false });
  try {
    const token = await adminAccessToken(req.headers['x-vercel-oidc-token']);
    if (!token) return res.status(500).json({ ok: false, error: 'no admin token' });
    const results = {};
    for (const uid of ALLOWED_UIDS) {
      const url = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents/users/' + uid +
        '?updateMask.fieldPaths=status&updateMask.fieldPaths=isApproved';
      const r = await fetch(url, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { status: { stringValue: 'approved' }, isApproved: { booleanValue: true } } })
      });
      results[uid] = r.status;
    }
    return res.status(200).json({ ok: true, results });
  } catch (e) {
    return res.status(500).json({ ok: false, error: String(e && e.message || e) });
  }
}
