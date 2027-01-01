/* نقطة تدقيق مؤقتة: أعداد مجمعة فقط، لا أسماء ولا بريد ولا أرقام.
   محمية برمز لمرة واحدة (يُحفظ تجزئته فقط) وتُحذف بعد التدقيق. */
import { createHash } from 'crypto';
import { adminAccessToken } from './_firestore-admin.js';

const TOKEN_HASH = '108752187f0e0eb2a9f39f9922885c3e7dd85a72e70810126ca515875397b6ea';
const BASE = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents';

function str(doc, name) {
  const f = doc && doc.fields && doc.fields[name];
  return f && typeof f.stringValue === 'string' ? f.stringValue : '';
}
function validEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
}
function domainCategory(v) {
  const d = String(v || '').split('@')[1] || '';
  if (!d) return 'none';
  if (d === 'example.com' || d.endsWith('.example.com') || d.startsWith('example.')) return 'example';
  if (d === 'gmail.com') return 'gmail';
  return 'other';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ success: false });
  const given = String(req.headers['x-audit-token'] || '');
  if (createHash('sha256').update(given).digest('hex') !== TOKEN_HASH) {
    return res.status(403).json({ success: false });
  }
  const token = await adminAccessToken(req.headers['x-vercel-oidc-token']).catch(() => null);
  if (!token) return res.status(503).json({ success: false, message: 'no-wif' });
  const H = { Authorization: 'Bearer ' + token };

  async function listAll(collection) {
    const docs = [];
    let pageToken = '';
    do {
      const url = BASE + '/' + collection + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
      const r = await fetch(url, { headers: H });
      if (!r.ok) throw new Error('list ' + collection + ' ' + r.status);
      const j = await r.json();
      (j.documents || []).forEach(d => docs.push(d));
      pageToken = j.nextPageToken || '';
    } while (pageToken);
    return docs;
  }
  async function getDoc(path) {
    const r = await fetch(BASE + '/' + path, { headers: H });
    if (r.status === 404) return {};
    if (!r.ok) throw new Error('get ' + r.status);
    return r.json();
  }

  const users = await listAll('users');
  const byId = {};
  users.forEach(d => { byId[d.name.split('/').pop()] = d; });
  const students = users.filter(d => str(d, 'role') === 'student');
  const teachers = users.filter(d => str(d, 'role') === 'teacher');

  // تصنيف كل طالب من مستند التواصل الخاص فقط
  const classified = [];
  for (let i = 0; i < students.length; i += 10) {
    const batch = students.slice(i, i + 10);
    const contacts = await Promise.all(batch.map(d =>
      getDoc('users/' + encodeURIComponent(d.name.split('/').pop()) + '/private/contact').catch(() => ({}))));
    batch.forEach((d, k) => {
      const c = contacts[k];
      const parentEmail = str(c, 'parentEmail');
      const email = str(c, 'email');
      const phone = str(c, 'parentPhone').replace(/\D/g, '');
      const sendable = [parentEmail, email].some(v => validEmail(v) && domainCategory(v) !== 'example');
      const exampleOnly = !sendable && [parentEmail, email].some(v => validEmail(v));
      classified.push({
        teacherId: str(d, 'teacherId') || '(none)',
        createdAt: str(d, 'createdAt').slice(0, 10),
        schoolDemo: /تجريبي/.test(str(d, 'schoolName')),
        cls: sendable ? 'withEmail' : (phone.length >= 9 ? 'phoneOnly' : 'neither'),
        exampleOnly,
        hasPhone: phone.length >= 9,
        hasParentEmail: validEmail(parentEmail) && domainCategory(parentEmail) !== 'example',
        hasAccountEmail: validEmail(email) && domainCategory(email) !== 'example',
        parentEmailDomain: domainCategory(parentEmail),
        accountEmailDomain: domainCategory(email),
        parentEqualsAccount: !!parentEmail && parentEmail === email,
        dest: parentEmail
          ? (validEmail(parentEmail) ? (domainCategory(parentEmail) === 'example' ? 'destExample' : 'destParent') : (parentEmail.includes('@') ? 'destInvalidParentWithAt' : 'destInvalidParentNoAt'))
          : (email ? (validEmail(email) ? (domainCategory(email) === 'example' ? 'destExample' : 'destAccount') : 'destInvalidAccount') : 'destNone'),
        parentPresent: !!parentEmail,
        studentId: d.name.split('/').pop(),
        teacherIdRaw: str(d, 'teacherId')
      });
    });
  }

  // معلومات مجمعة عن المعلمين (فئة النطاق فقط، بلا بريد)
  const teacherInfo = {};
  for (let i = 0; i < teachers.length; i += 10) {
    const batch = teachers.slice(i, i + 10);
    const contacts = await Promise.all(batch.map(d =>
      getDoc('users/' + encodeURIComponent(d.name.split('/').pop()) + '/private/contact').catch(() => ({}))));
    batch.forEach((d, k) => {
      teacherInfo[d.name.split('/').pop()] = {
        emailDomain: domainCategory(str(contacts[k], 'email')),
        schoolDemo: /تجريبي/.test(str(d, 'schoolName')),
        managed: !!str(d, 'managedSchool'),
        createdAt: str(d, 'createdAt').slice(0, 10)
      };
    });
  }

  const groups = {};
  classified.forEach(s => {
    const g = groups[s.teacherId] || (groups[s.teacherId] = {
      students: 0, withEmail: 0, phoneOnly: 0, neither: 0,
      exampleOnly: 0, hasPhone: 0, hasParentEmail: 0, hasAccountEmail: 0,
      schoolDemoStudents: 0, earliestStudent: '', latestStudent: ''
    });
    g.students++;
    g[s.cls]++;
    if (s.exampleOnly) g.exampleOnly++;
    if (s.hasPhone) g.hasPhone++;
    if (s.hasParentEmail) g.hasParentEmail++;
    if (s.hasAccountEmail) g.hasAccountEmail++;
    if (s.schoolDemo) g.schoolDemoStudents++;
    if (s.createdAt && (!g.earliestStudent || s.createdAt < g.earliestStudent)) g.earliestStudent = s.createdAt;
    if (s.createdAt && s.createdAt > g.latestStudent) g.latestStudent = s.createdAt;
  });

  // عدد الجلسات لكل مجموعة (مجمع فقط) لتمييز طلاب التجربة الحقيقية
  const sessions = await listAll('sessions').catch(() => []);
  const sessByStudent = {};
  sessions.forEach(s => { const sid = str(s, 'studentId'); sessByStudent[sid] = (sessByStudent[sid] || 0) + 1; });
  classified.forEach(s => {
    const g = groups[s.teacherId];
    g.sessions = (g.sessions || 0) + (sessByStudent[s.studentId] || 0);
    g.parentGmail = (g.parentGmail || 0) + (s.parentEmailDomain === 'gmail' ? 1 : 0);
    g.parentOtherDomain = (g.parentOtherDomain || 0) + (s.parentEmailDomain === 'other' ? 1 : 0);
    g.accountGmail = (g.accountGmail || 0) + (s.accountEmailDomain === 'gmail' ? 1 : 0);
    g.accountOtherDomain = (g.accountOtherDomain || 0) + (s.accountEmailDomain === 'other' ? 1 : 0);
    g.parentEqualsAccount = (g.parentEqualsAccount || 0) + (s.parentEqualsAccount ? 1 : 0);
    g[s.dest] = (g[s.dest] || 0) + 1;
    g.parentPresent = (g.parentPresent || 0) + (s.parentPresent ? 1 : 0);
  });

  const groupList = Object.entries(groups).map(([tid, g]) => ({
    ...g,
    teacherKnown: !!byId[tid],
    teacherEmailDomain: (teacherInfo[tid] || {}).emailDomain || 'unknown',
    teacherSchoolDemo: !!(teacherInfo[tid] || {}).schoolDemo,
    teacherManaged: !!(teacherInfo[tid] || {}).managed,
    teacherCreatedAt: (teacherInfo[tid] || {}).createdAt || ''
  })).sort((a, b) => b.students - a.students);

  return res.status(200).json({
    success: true,
    totalUsers: users.length,
    totalTeachers: teachers.length,
    totalStudents: students.length,
    totalSessions: sessions.length,
    groups: groupList
  });
}
