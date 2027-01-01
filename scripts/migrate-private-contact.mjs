/* ترحيل بيانات التواصل إلى users/{uid}/private/contact — تشغيل يدوي فقط.
   الاستخدام: FIREBASE_SERVICE_ACCOUNT_JSON='...' node scripts/migrate-private-contact.mjs
   الوضع الافتراضي معاينة (dry-run) لا يكتب شيئًا. الكتابة بـ --apply.
   ينسخ email/parentEmail/parentPhone إلى المستند الخاص ويتحقق، ثم فقط
   يحذفها من المستند العام. لا يحذف أي مستند أو حساب. */
import { adminAccessToken } from '../api/_firestore-admin.js';
const apply = process.argv.includes('--apply');
const token = await adminAccessToken();
if (!token) { console.error('يلزم FIREBASE_SERVICE_ACCOUNT_JSON'); process.exit(1); }
const base = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents';
let pageToken = '', total = 0, migrated = 0;
do {
  const res = await fetch(base + '/users?pageSize=100' + (pageToken ? '&pageToken=' + pageToken : ''),
    { headers: { Authorization: 'Bearer ' + token } });
  const data = await res.json();
  pageToken = data.nextPageToken || '';
  for (const doc of data.documents || []) {
    total++;
    const f = doc.fields || {};
    const get = n => (f[n] && f[n].stringValue) || '';
    if (!get('email') && !get('parentEmail') && !get('parentPhone')) continue;
    const uid = doc.name.split('/').pop();
    console.log((apply ? 'ترحيل ' : 'سيُرحَّل ') + uid);
    if (!apply) { migrated++; continue; }
    const contact = { fields: {
      email: { stringValue: get('email') },
      parentEmail: { stringValue: get('parentEmail') },
      parentPhone: { stringValue: get('parentPhone') },
      updatedAt: { stringValue: new Date().toISOString() } } };
    const w = await fetch(base + '/users/' + uid + '/private/contact?updateMask.fieldPaths=email&updateMask.fieldPaths=parentEmail&updateMask.fieldPaths=parentPhone&updateMask.fieldPaths=updatedAt',
      { method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(contact) });
    if (!w.ok) { console.error('فشل نسخ ' + uid); continue; }
    const del = await fetch(base + '/users/' + uid + '?updateMask.fieldPaths=email&updateMask.fieldPaths=parentEmail&updateMask.fieldPaths=parentPhone',
      { method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: {} }) });
    if (del.ok) migrated++; else console.error('نُسخ ولم يُحذف من العام ' + uid);
  }
} while (pageToken);
console.log('المستخدمون: ' + total + '، ' + (apply ? 'رُحّل' : 'يحتاج ترحيل') + ': ' + migrated);
