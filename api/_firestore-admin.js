/* قراءة خادمية آمنة من Firestore دون أي سر محفوظ:
   Workload Identity Federation بين Vercel OIDC وGoogle Cloud.
   توكن OIDC قصير العمر من ترويسة x-vercel-oidc-token يُبدَّل عند
   Google STS، ثم يُنتحل حساب خدمة مخصص عبر generateAccessToken
   للحصول على توكن وصول قصير العمر لقراءة Firestore REST.
   متغيرات بيئة غير سرية في Vercel (Production + Preview):
   GCP_PROJECT_NUMBER, GCP_WORKLOAD_IDENTITY_POOL_ID,
   GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID, GCP_SERVICE_ACCOUNT_EMAIL.
   بدونها أو بدون توكن OIDC ترجع الدالة null فيستخدم المستدعي
   القراءة الانتقالية بتوكن المستخدم (تُحذف بعد إثبات WIF والترحيل). */

let cachedToken = null, cachedExp = 0;

export async function adminAccessToken(oidcToken) {
  const projectNumber = process.env.GCP_PROJECT_NUMBER;
  const poolId = process.env.GCP_WORKLOAD_IDENTITY_POOL_ID;
  const providerId = process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID;
  const serviceAccount = process.env.GCP_SERVICE_ACCOUNT_EMAIL;
  const subjectToken = oidcToken || process.env.VERCEL_OIDC_TOKEN || '';
  if (!projectNumber || !poolId || !providerId || !serviceAccount || !subjectToken) return null;
  if (cachedToken && Date.now() < cachedExp - 60000) return cachedToken;

  const audience = '//iam.googleapis.com/projects/' + projectNumber +
    '/locations/global/workloadIdentityPools/' + poolId +
    '/providers/' + providerId;

  // 1) تبديل توكن Vercel OIDC عند Google STS
  const stsRes = await fetch('https://sts.googleapis.com/v1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      audience,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
      subject_token: subjectToken,
      subject_token_type: 'urn:ietf:params:oauth:token-type:jwt'
    })
  });
  const sts = await stsRes.json().catch(() => ({}));
  if (!stsRes.ok || !sts.access_token) throw new Error('WIF STS exchange ' + stsRes.status);

  // 2) انتحال حساب الخدمة المخصص لتوكن وصول قصير العمر
  const iamRes = await fetch(
    'https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/' +
      encodeURIComponent(serviceAccount) + ':generateAccessToken',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + sts.access_token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        scope: ['https://www.googleapis.com/auth/datastore'],
        lifetime: '3600s'
      })
    });
  const iam = await iamRes.json().catch(() => ({}));
  if (!iamRes.ok || !iam.accessToken) throw new Error('WIF generateAccessToken ' + iamRes.status);

  cachedToken = iam.accessToken;
  cachedExp = iam.expireTime ? Date.parse(iam.expireTime) : Date.now() + 3600000;
  return cachedToken;
}

export async function adminGetDoc(path, oidcToken) {
  const token = await adminAccessToken(oidcToken);
  if (!token) return null;
  const res = await fetch(
    'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents/' + path,
    { headers: { Authorization: 'Bearer ' + token } });
  if (res.status === 404) return {};
  if (!res.ok) throw new Error('Firestore admin read ' + res.status);
  return res.json();
}

const FS_BASE = 'https://firestore.googleapis.com/v1/projects/manarat-alnutq/databases/(default)/documents/';

export async function adminListDocs(collection, oidcToken) {
  const token = await adminAccessToken(oidcToken);
  if (!token) return null;
  const docs = [];
  let pageToken = '';
  do {
    const url = FS_BASE + collection + '?pageSize=300' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } });
    if (!res.ok) throw new Error('Firestore admin list ' + res.status);
    const data = await res.json();
    for (const d of data.documents || []) docs.push(d);
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return docs;
}

// كتابة حقول محددة فقط (updateMask): الحقول في القناع وغير الموجودة
// في fields تُحذف من المستند، وبقية الحقول لا تُمس.
export async function adminPatchDoc(path, fields, maskPaths, oidcToken) {
  const token = await adminAccessToken(oidcToken);
  if (!token) return null;
  const mask = maskPaths.map(p => 'updateMask.fieldPaths=' + encodeURIComponent(p)).join('&');
  const res = await fetch(FS_BASE + path + '?' + mask, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) throw new Error('Firestore admin patch ' + path + ' ' + res.status);
  return res.json();
}
