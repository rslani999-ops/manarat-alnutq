/* نقطة نهاية مؤقتة لترحيل حقول التواصل من users العامة إلى
   users/{uid}/private/contact عبر WIF. تُستخدم من المعاينة فقط
   ثم تُحذف قبل أي دمج. لا تُرجع أي بيانات شخصية، أعدادًا فقط.
   الأوضاع: audit | backup | migrate */
import { adminListDocs, adminGetDoc, adminPatchDoc } from './_firestore-admin.js';

const CONTACT = ['email', 'parentEmail', 'parentPhone'];
const str = (doc, n) => {
  const f = doc && doc.fields && doc.fields[n];
  return f && typeof f.stringValue === 'string' ? f.stringValue : '';
};
const has = (doc, n) => !!(doc && doc.fields && n in doc.fields);

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false });
  const mode = (req.body && req.body.mode) || 'audit';
  const oidc = req.headers['x-vercel-oidc-token'];
  try {
    const users = await adminListDocs('users', oidc);
    if (!users) return res.status(500).json({ success: false, message: 'WIF غير مهيأ' });
    const withContact = users.filter(u => CONTACT.some(c => has(u, c)));
    const nonEmpty = users.filter(u => CONTACT.some(c => str(u, c)));
    if (mode === 'audit') {
      return res.status(200).json({ success: true, mode, totalUsers: users.length,
        withContactFields: withContact.length, withNonEmptyContact: nonEmpty.length });
    }
    if (mode === 'backup') {
      const snapshot = {};
      for (const u of users) {
        const uid = u.name.split('/').pop();
        snapshot[uid] = { role: str(u, 'role') };
        for (const c of CONTACT) if (has(u, c)) snapshot[uid][c] = str(u, c);
      }
      const id = 'backup-' + new Date().toISOString().replace(/[:.]/g, '-');
      await adminPatchDoc('_migration_backups/' + id, {
        createdAt: { stringValue: new Date().toISOString() },
        purpose: { stringValue: 'نسخة قبل ترحيل حقول التواصل إلى private/contact' },
        usersJson: { stringValue: JSON.stringify(snapshot) }
      }, ['createdAt', 'purpose', 'usersJson'], oidc);
      return res.status(200).json({ success: true, mode, backupId: id, totalUsers: users.length });
    }
    if (mode === 'migrate') {
      let migrated = 0, cleaned = 0;
      for (const u of withContact) {
        const uid = u.name.split('/').pop();
        const existing = await adminGetDoc('users/' + encodeURIComponent(uid) + '/private/contact', oidc);
        const merged = {};
        for (const c of CONTACT) {
          const v = str(existing, c) || str(u, c);
          if (v) merged[c] = { stringValue: v };
        }
        if (Object.keys(merged).length) {
          merged.updatedAt = { stringValue: new Date().toISOString() };
          await adminPatchDoc('users/' + encodeURIComponent(uid) + '/private/contact',
            merged, Object.keys(merged), oidc);
          migrated++;
        }
        // حذف حقول التواصل من المستند العام فقط، دون مس بقية الحقول
        await adminPatchDoc('users/' + encodeURIComponent(uid), {}, CONTACT, oidc);
        cleaned++;
      }
      return res.status(200).json({ success: true, mode, totalUsers: users.length, migrated, cleaned });
    }
    return res.status(400).json({ success: false, message: 'وضع غير معروف' });
  } catch (e) {
    return res.status(500).json({ success: false, message: String(e && e.message || e) });
  }
}
