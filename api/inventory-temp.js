import { createHash } from 'crypto';
import { adminAccessToken } from './_firestore-admin.js';

const TOKEN_HASH = '56b0b1fbebdad312d072d5e3b6138b555d97111f8699c8479755a28ccde67e03';
const BASE = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents';

function val(f) {
  if (!f) return null;
  if ('stringValue' in f) return f.stringValue;
  if ('integerValue' in f) return Number(f.integerValue);
  if ('doubleValue' in f) return f.doubleValue;
  if ('booleanValue' in f) return f.booleanValue;
  if ('nullValue' in f) return null;
  if ('timestampValue' in f) return f.timestampValue;
  return null;
}
async function listAll(token, coll) {
  const docs = [];
  let pageToken = '';
  do {
    const url = BASE + '/' + coll + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) throw new Error(coll + ' list ' + res.status);
    const data = await res.json();
    for (const d of data.documents || []) {
      const fields = {};
      for (const [k, v] of Object.entries(d.fields || {})) fields[k] = val(v);
      docs.push({ id: d.name.split('/').pop(), createTime: d.createTime || null, ...fields });
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return docs;
}

export default async function handler(req, res) {
  const given = req.headers['x-inventory-token'] || '';
  const hash = createHash('sha256').update(String(given)).digest('hex');
  if (hash !== TOKEN_HASH) return res.status(403).json({ error: 'forbidden' });
  try {
    const token = await adminAccessToken(req.headers['x-vercel-oidc-token']);
    if (!token) return res.status(503).json({ error: 'wif unavailable' });
    const users = await listAll(token, 'users');
    const sessions = await listAll(token, 'sessions');
    const sessByStudent = {}, sessByTeacher = {};
    for (const s of sessions) {
      if (s.studentId) sessByStudent[s.studentId] = (sessByStudent[s.studentId] || 0) + 1;
      if (s.teacherId) sessByTeacher[s.teacherId] = (sessByTeacher[s.teacherId] || 0) + 1;
    }
    const testRe = /تجريب|اختبار|وهمي|معاينة|demo|test/i;
    const demoSchool = 'مدرسة العرض التجريبية';
    const out = { totalUsers: users.length, totalSessions: sessions.length, real: { teachers: 0, students: 0, other: 0 }, demoOriginal: [], homeworkRating: [], excess: [], uncertain: [] };
    for (const u of users) {
      const name = String(u.fullName || '');
      const school = String(u.schoolName || '');
      const managed = String(u.managedSchool || '');
      const sessionsCount = u.role === 'student' ? (sessByStudent[u.id] || 0) : (sessByTeacher[u.id] || 0);
      const item = { name: name || '(بلا اسم)', role: u.role || '', school: school || managed || '', city: u.schoolCity || '', status: u.status || '', sessions: sessionsCount, createdAt: u.createdAt || u.createTime || null, linkedTeacher: !!u.teacherId, isManager: !!managed };
      const isDemoSchool = school === demoSchool || managed === demoSchool;
      const isHomeworkRating = /واجبات|تمارين|تقييم/.test(name) && testRe.test(name + ' ' + school);
      const obviousTest = testRe.test(name) || testRe.test(school) || testRe.test(managed);
      if (isHomeworkRating) { out.homeworkRating.push(item); continue; }
      if (isDemoSchool && !/واجبات|تمارين|تقييم/.test(name)) {
        // الأصلية: معلم ومدير وأربعة طلاب؛ أي زائد في مدرسة العرض يظهر منفصلًا بعلامة
        out.demoOriginal.push(item); continue;
      }
      if (obviousTest) { out.excess.push(item); continue; }
      // غير واضح: قد يكون حقيقيًا، لا نعرض الاسم
      out.uncertain.push({ role: item.role, sessions: item.sessions, createdAt: item.createdAt, linkedTeacher: item.linkedTeacher, isManager: item.isManager, hasSchool: !!item.school });
      if (u.role === 'teacher') out.real.teachers++;
      else if (u.role === 'student') out.real.students++;
      else out.real.other++;
    }
    const byDate = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    out.demoOriginal.sort(byDate); out.homeworkRating.sort(byDate); out.excess.sort(byDate); out.uncertain.sort(byDate);
    return res.status(200).json(out);
  } catch (e) {
    return res.status(500).json({ error: String(e && e.message || e) });
  }
}
