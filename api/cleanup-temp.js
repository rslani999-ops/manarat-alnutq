import { createHash } from 'crypto';
import { adminAccessToken } from './_firestore-admin.js';

const TOKEN_HASH = '9f9ad6c803554fa85d6515f32dae27528c95588ea0fef33f47aa0667e168612a';
const ROOT = 'projects/manarat-alnutq/databases/(default)/documents';
const BASE = 'https://firestore.googleapis.com/v1/' + ROOT;
const DEMO_SCHOOL = 'مدرسة العرض التجريبية';
const TEST_SCHOOL = 'مدرسة اختبار داخلية';
const TEST_SCHOOL_NORM = 'مدرسه اختبار داخليه';
const RELATED = ['sessions', 'iep', 'parent_messages', 'teacher_files', 'admin_alerts', 'ai_usage'];

function sha(s) { return createHash('sha256').update(s).digest('hex'); }
function val(f) {
  if (!f) return null;
  if ('stringValue' in f) return f.stringValue;
  if ('integerValue' in f) return Number(f.integerValue);
  if ('doubleValue' in f) return f.doubleValue;
  if ('booleanValue' in f) return f.booleanValue;
  if ('nullValue' in f) return null;
  if ('timestampValue' in f) return f.timestampValue;
  if ('arrayValue' in f) return (f.arrayValue.values || []).map(val);
  if ('mapValue' in f) return Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, v]) => [k, val(v)]));
  return null;
}
function fields(doc) {
  return Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, val(v)]));
}
function idOf(doc) { return doc.name.split('/').pop(); }

async function req(token, url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(opts.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((opts.label || url.split('/').pop()) + ' ' + res.status + ' ' + JSON.stringify(data).slice(0, 300));
  return data;
}
async function listAll(token, coll) {
  const docs = [];
  let pageToken = '';
  do {
    const url = BASE + '/' + coll + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const data = await req(token, url, { label: coll + ' list' });
    docs.push(...(data.documents || []));
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return docs;
}
async function listSub(token, path) {
  try { return await listAll(token, path); } catch (e) {
    if (/ 404 /.test(String(e.message))) return [];
    throw e;
  }
}

function classify(users, sessions) {
  const sessByStudent = {}, sessByTeacher = {};
  for (const s of sessions) {
    const f = fields(s);
    if (f.studentId) sessByStudent[f.studentId] = (sessByStudent[f.studentId] || 0) + 1;
    if (f.teacherId) sessByTeacher[f.teacherId] = (sessByTeacher[f.teacherId] || 0) + 1;
  }
  const testRe = /تجريب|اختبار|وهمي|معاينة|demo|test/i;
  const groups = { uncertain: [], demo: [], homeworkRating: [], candidates: [] };
  for (const doc of users) {
    const f = fields(doc);
    const item = { doc, id: idOf(doc), f, name: String(f.fullName || ''), school: String(f.schoolName || ''), managed: String(f.managedSchool || '') };
    item.sessions = f.role === 'student' ? (sessByStudent[item.id] || 0) : (sessByTeacher[item.id] || 0);
    const isDemoOriginal =
      /^(معلم|مدير) العرض التجريبي$/.test(item.name) ||
      /^طالب العرض التجريبي [1-4١-٤]$/.test(item.name);
    const isHomeworkRating = /طالب اختبار (التمارين|التقييم) التجريبي/.test(item.name);
    const obvious = testRe.test(item.name) || testRe.test(item.school) || testRe.test(item.managed);
    if (isDemoOriginal) groups.demo.push(item);
    else if (isHomeworkRating) groups.homeworkRating.push(item);
    else if (obvious) groups.candidates.push(item);
    else groups.uncertain.push(item);
  }
  return { groups, sessByStudent, sessByTeacher };
}

function metrics(state, users, sessions) {
  const { groups } = state;
  const uncertainIds = groups.uncertain.map(x => x.id).sort();
  const teacher111 = groups.uncertain.filter(x => x.f.role === 'teacher').sort((a, b) => b.sessions - a.sessions)[0];
  const linkedTo111 = teacher111 ? groups.uncertain.filter(x => x.f.teacherId === teacher111.id).length : 0;
  const demoTeacher = groups.demo.find(x => x.f.role === 'teacher' && !x.managed);
  const demoStudents = groups.demo.filter(x => x.f.role === 'student');
  return {
    totalUsers: users.length,
    totalSessions: sessions.length,
    uncertain: groups.uncertain.length,
    demo: groups.demo.length,
    homeworkRating: groups.homeworkRating.length,
    candidates: groups.candidates.length,
    protectedTeacherSessions: teacher111 ? teacher111.sessions : 0,
    protectedLinkedStudents: linkedTo111,
    protectedIdsHash: sha(uncertainIds.join(',')),
    demoStudentSessions: demoStudents.reduce((n, x) => n + x.sessions, 0),
    demoTeacherSessions: demoTeacher ? demoTeacher.sessions : 0,
    demoTeacherLinked: demoTeacher ? users.filter(d => fields(d).teacherId === demoTeacher.id).length : 0,
    demoSchoolUsers: users.filter(d => {
      const f = fields(d);
      return f.schoolName === DEMO_SCHOOL || f.managedSchool === DEMO_SCHOOL;
    }).length
  };
}

function assertExpected(m) {
  const expected = {
    totalUsers: 71, uncertain: 14, demo: 6, homeworkRating: 2, candidates: 49,
    protectedTeacherSessions: 111, protectedLinkedStudents: 8,
    demoStudentSessions: 21, demoSchoolUsers: 24
  };
  for (const [k, v] of Object.entries(expected)) {
    if (m[k] !== v) throw new Error('assert ' + k + ' expected ' + v + ' got ' + m[k]);
  }
}

async function collectRelated(token, candidateIds) {
  const set = new Set(candidateIds);
  const related = {};
  for (const coll of RELATED) {
    const docs = await listAll(token, coll);
    related[coll] = docs.filter(doc => {
      const f = fields(doc);
      return set.has(idOf(doc)) || set.has(f.studentId) || set.has(f.teacherId) || set.has(f.uid) ||
        candidateIds.some(id => idOf(doc).startsWith(id + '_'));
    });
  }
  const privates = [];
  for (const id of candidateIds) {
    const docs = await listSub(token, 'users/' + id + '/private');
    privates.push(...docs);
  }
  related.private = privates;
  return related;
}

async function backup(token, candidateDocs, related, candidateIds) {
  const payload = JSON.stringify({
    createdAt: new Date().toISOString(),
    candidateIds,
    users: candidateDocs,
    related
  });
  const digest = sha(payload);
  const backupId = 'cleanup-' + new Date().toISOString().replace(/[:.]/g, '-');
  const chunkSize = 300000;
  const chunks = [];
  for (let i = 0; i < payload.length; i += chunkSize) chunks.push(payload.slice(i, i + chunkSize));
  for (let i = 0; i < chunks.length; i++) {
    await req(token, BASE + '/_cleanup_backups/' + backupId + '/chunks/' + String(i).padStart(4, '0'), {
      method: 'PATCH', label: 'backup chunk',
      body: JSON.stringify({ fields: {
        index: { integerValue: String(i) },
        data: { stringValue: chunks[i] },
        sha256: { stringValue: sha(chunks[i]) }
      } })
    });
  }
  const counts = Object.fromEntries(Object.entries(related).map(([k, v]) => [k, v.length]));
  await req(token, BASE + '/_cleanup_backups/' + backupId, {
    method: 'PATCH', label: 'backup manifest',
    body: JSON.stringify({ fields: {
      createdAt: { stringValue: new Date().toISOString() },
      candidateCount: { integerValue: String(candidateIds.length) },
      candidateIds: { arrayValue: { values: candidateIds.map(id => ({ stringValue: id })) } },
      payloadSha256: { stringValue: digest },
      payloadChars: { integerValue: String(payload.length) },
      chunkCount: { integerValue: String(chunks.length) },
      relatedCountsJson: { stringValue: JSON.stringify(counts) }
    } })
  });
  // تحقق قراءة راجعة كاملة
  const manifest = await req(token, BASE + '/_cleanup_backups/' + backupId, { label: 'backup verify manifest' });
  const mf = fields(manifest);
  const readChunks = await listAll(token, '_cleanup_backups/' + backupId + '/chunks');
  readChunks.sort((a, b) => fields(a).index - fields(b).index);
  const restored = readChunks.map(d => fields(d).data).join('');
  if (mf.payloadSha256 !== digest || readChunks.length !== chunks.length || sha(restored) !== digest) {
    throw new Error('backup verification failed');
  }
  return { backupId, digest, chunks: chunks.length, counts, payloadChars: payload.length };
}

async function commitDeletes(token, names) {
  let deleted = 0;
  for (let i = 0; i < names.length; i += 400) {
    const batch = names.slice(i, i + 400);
    await req(token, 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents:commit', {
      method: 'POST', label: 'commit delete',
      body: JSON.stringify({ writes: batch.map(name => ({ delete: name })) })
    });
    deleted += batch.length;
  }
  return deleted;
}

export default async function handler(reqIn, res) {
  const given = reqIn.headers['x-cleanup-token'] || '';
  if (sha(String(given)) !== TOKEN_HASH) return res.status(403).json({ error: 'forbidden' });
  const mode = String(reqIn.headers['x-cleanup-mode'] || 'dry');
  try {
    const token = await adminAccessToken(reqIn.headers['x-vercel-oidc-token']);
    if (!token) return res.status(503).json({ error: 'wif unavailable' });
    const users = await listAll(token, 'users');
    const sessions = await listAll(token, 'sessions');
    const state = classify(users, sessions);
    const before = metrics(state, users, sessions);
    if (mode !== 'authretry') assertExpected(before);
    const candidateIds = state.groups.candidates.map(x => x.id);
    const related = await collectRelated(token, candidateIds);
    const relatedCounts = Object.fromEntries(Object.entries(related).map(([k, v]) => [k, v.length]));
    const candidateNames = {};
    for (const c of state.groups.candidates) candidateNames[c.name || '(بلا اسم)'] = (candidateNames[c.name || '(بلا اسم)'] || 0) + 1;

    if (mode === 'dry') {
      return res.status(200).json({ mode, before, relatedCounts, candidateNames,
        homeworkRating: state.groups.homeworkRating.map(x => ({ name: x.name, school: x.school, linked: !!x.f.teacherId, sessions: x.sessions })) });
    }
    if (mode === 'authretry') {
      const manifest = await req(token, BASE + '/_cleanup_backups/cleanup-2027-01-02T13-33-10-180Z', { label: 'backup manifest' });
      const ids = fields(manifest).candidateIds || [];
      // توكن WIF بنطاق أوسع لمحاولة حذف Auth
      const oidc = reqIn.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN || '';
      const audience = '//iam.googleapis.com/projects/' + process.env.GCP_PROJECT_NUMBER + '/locations/global/workloadIdentityPools/' + process.env.GCP_WORKLOAD_IDENTITY_POOL_ID + '/providers/' + process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID;
      const stsRes = await fetch('https://sts.googleapis.com/v1/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange', audience, scope: 'https://www.googleapis.com/auth/cloud-platform', requested_token_type: 'urn:ietf:params:oauth:token-type:access_token', subject_token: oidc, subject_token_type: 'urn:ietf:params:oauth:token-type:jwt' }) });
      const sts = await stsRes.json().catch(() => ({}));
      if (!stsRes.ok) return res.status(200).json({ auth: { attempted: ids.length, deleted: 0, error: 'sts ' + stsRes.status } });
      const iamRes = await fetch('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' + encodeURIComponent(process.env.GCP_SERVICE_ACCOUNT_EMAIL) + ':generateAccessToken', { method: 'POST', headers: { Authorization: 'Bearer ' + sts.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify({ scope: ['https://www.googleapis.com/auth/cloud-platform', 'https://www.googleapis.com/auth/firebase'], lifetime: '3600s' }) });
      const iam = await iamRes.json().catch(() => ({}));
      if (!iamRes.ok) return res.status(200).json({ auth: { attempted: ids.length, deleted: 0, error: 'iam ' + iamRes.status + ' ' + JSON.stringify(iam).slice(0,200) } });
      const r = await fetch('https://identitytoolkit.googleapis.com/v1/projects/manarat-alnutq/accounts:batchDelete', { method: 'POST', headers: { Authorization: 'Bearer ' + iam.accessToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ localIds: ids, force: true }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return res.status(200).json({ auth: { attempted: ids.length, deleted: 0, error: 'batchDelete ' + r.status + ' ' + JSON.stringify(data).slice(0,300) } });
      const errors = data.errors || [];
      return res.status(200).json({ auth: { attempted: ids.length, deleted: ids.length - errors.length, error: errors.length ? JSON.stringify(errors.slice(0,3)).slice(0,300) : null } });
    }
    if (mode !== 'execute') return res.status(400).json({ error: 'bad mode' });

    const bk = await backup(token, state.groups.candidates.map(x => x.doc), related, candidateIds);

    // نقل طالبَي الواجبات والتقييم خارج مدرسة العرض وفك الارتباط
    for (const item of state.groups.homeworkRating) {
      const masks = ['schoolName', 'schoolNameNormalized', 'teacherId']
        .map(p => 'updateMask.fieldPaths=' + p).join('&');
      await req(token, BASE + '/users/' + item.id + '?' + masks, {
        method: 'PATCH', label: 'move homework/rating',
        body: JSON.stringify({ fields: {
          schoolName: { stringValue: TEST_SCHOOL },
          schoolNameNormalized: { stringValue: TEST_SCHOOL_NORM },
          teacherId: { nullValue: null }
        } })
      });
    }

    const names = [];
    for (const coll of [...RELATED, 'private']) names.push(...related[coll].map(d => d.name));
    names.push(...state.groups.candidates.map(x => x.doc.name));
    const deletedDocs = await commitDeletes(token, [...new Set(names)]);

    // محاولة حذف حسابات Auth المقابلة
    let auth = { attempted: candidateIds.length, deleted: 0, error: null };
    try {
      const r = await fetch('https://identitytoolkit.googleapis.com/v1/projects/manarat-alnutq/accounts:batchDelete', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ localIds: candidateIds, force: true })
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) auth.error = 'batchDelete ' + r.status + ' ' + JSON.stringify(data).slice(0, 300);
      else {
        const errors = data.errors || [];
        auth.deleted = candidateIds.length - errors.length;
        if (errors.length) auth.error = errors.length + ' auth errors: ' + JSON.stringify(errors.slice(0, 3)).slice(0, 300);
      }
    } catch (e) { auth.error = String(e.message || e); }

    const usersAfter = await listAll(token, 'users');
    const sessionsAfter = await listAll(token, 'sessions');
    const stateAfter = classify(usersAfter, sessionsAfter);
    const after = metrics(stateAfter, usersAfter, sessionsAfter);
    const relatedAfter = await collectRelated(token, candidateIds);
    const relatedAfterCounts = Object.fromEntries(Object.entries(relatedAfter).map(([k, v]) => [k, v.length]));
    const checks = {
      protectedIdsUnchanged: before.protectedIdsHash === after.protectedIdsHash,
      protectedTeacherSessions: after.protectedTeacherSessions,
      protectedLinkedStudents: after.protectedLinkedStudents,
      demoSchoolUsers: after.demoSchoolUsers,
      demoTeacherLinked: after.demoTeacherLinked,
      demoStudentSessions: after.demoStudentSessions,
      candidatesRemaining: after.candidates,
      homeworkRatingMoved: stateAfter.groups.homeworkRating.map(x => ({
        name: x.name, school: x.school, linked: !!x.f.teacherId, sessions: x.sessions
      }))
    };
    return res.status(200).json({ mode, before, after, backup: bk, relatedCounts, relatedAfterCounts, deletedDocs, auth, checks });
  } catch (e) {
    return res.status(500).json({ error: String(e && e.message || e) });
  }
}
// auth retry marker
