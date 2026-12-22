/* مؤشر استهلاك تخزين R2 في لوحة المدير العام.
   إضافة فقط: لا يحذف أي ملف أو ميزة، ولا يغيّر رفع الشواهد أو إضافة الروابط.
   الرقم تقديري: يحسب الملفات المعروفة من المكتبة وسجلات الموقع فقط. */
(function () {
  const QUOTA_BYTES = 10 * 1024 * 1024 * 1024; // الحصة المجانية 10GB
  const CACHE_KEY = 'manarat_r2_usage_v1';
  const CACHE_MS = 6 * 60 * 60 * 1000;
  const API_URL = 'https://manarat-alnutq.vercel.app/api/r2-usage';

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes < 1024) return bytes + ' بايت';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function levelFor(percent) {
    if (percent >= 95) return 'critical';
    if (percent >= 80) return 'warning';
    return 'ok';
  }

  function isR2Url(url) {
    return typeof url === 'string' && url.startsWith('https://') && url.includes('.r2.dev/');
  }

  async function collectUrls() {
    const library = Array.isArray(window.MANARAT_LIBRARY_CARD_URLS)
      ? window.MANARAT_LIBRARY_CARD_URLS.filter(isR2Url)
      : [];
    const seen = new Set(library);
    const evidence = [];
    const generated = [];

    // شواهد الصور والفيديو المرفوعة مباشرة (الروابط الخارجية لا تُحسب لأنها ليست في R2)
    try {
      const snap = await window.getDocs(window.collection(window.db, 'teacher_files'));
      snap.forEach(d => {
        const url = d.data()?.url;
        if (isR2Url(url) && !seen.has(url)) { seen.add(url); evidence.push(url); }
      });
    } catch (e) { console.warn('r2 usage teacher_files', e); }

    // الصور المولدة والمحفوظة في R2 والمرتبطة بكاش الموقع
    try {
      const snap = await window.getDocs(window.collection(window.db, 'images_cache'));
      snap.forEach(d => {
        const url = d.data()?.imageUrl;
        if (isR2Url(url) && !seen.has(url)) { seen.add(url); generated.push(url); }
      });
    } catch (e) { console.warn('r2 usage images_cache', e); }

    return { library, evidence, generated };
  }

  async function fetchUsage() {
    const groups = await collectUrls();
    const token = window.auth?.currentUser ? await window.auth.currentUser.getIdToken() : null;
    if (!token) throw new Error('سجل الدخول أولًا');
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ groups })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) throw new Error(data.message || 'تعذر قياس الاستهلاك');
    return data;
  }

  function readCache() {
    try {
      const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.savedAt < CACHE_MS) return cached.data;
    } catch (e) { /* نتجاهل كاشًا تالفًا ونقيس من جديد */ }
    return null;
  }

  function saveCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data })); } catch (e) { /* الكاش اختياري */ }
  }

  function renderCard(container, data, previewPercent) {
    const totalBytes = previewPercent == null
      ? data.totalBytes
      : Math.round(QUOTA_BYTES * previewPercent / 100);
    const percent = Math.min(100, (totalBytes / QUOTA_BYTES) * 100);
    const remaining = Math.max(0, QUOTA_BYTES - totalBytes);
    const level = levelFor(percent);
    const colors = { ok: '#0F766E', warning: '#D97706', critical: '#DC2626' };
    const alert = level === 'critical'
      ? '<div style="background:#FEF2F2;border:2px solid #DC2626;color:#991B1B;border-radius:12px;padding:12px;font-weight:bold;margin:12px 0;">🚨 تنبيه شديد: الاستهلاك التقديري تجاوز 95% من الحصة المجانية. راجع التخزين قبل رفع ملفات كبيرة جديدة.</div>'
      : level === 'warning'
        ? '<div style="background:#FFFBEB;border:2px solid #D97706;color:#92400E;border-radius:12px;padding:12px;font-weight:bold;margin:12px 0;">⚠️ تنبيه: الاستهلاك التقديري تجاوز 80% من الحصة المجانية واقترب من الحد.</div>'
        : '<div style="background:#ECFDF5;border:1px solid #6EE7B7;color:#065F46;border-radius:12px;padding:10px;margin:12px 0;">✅ الاستهلاك التقديري بعيد عن حد الحصة المجانية.</div>';

    const row = (label, group) =>
      '<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid #E2E8F0;font-size:14px;">' +
      '<span>' + label + ' <span style="color:#64748B;">(' + group.measured + ' ملف)</span></span>' +
      '<strong>' + formatBytes(group.bytes) + '</strong></div>';

    container.innerHTML =
      '<h3 style="margin:0 0 6px 0;">🗄️ استهلاك تخزين R2 (تقديري)</h3>' +
      (previewPercent != null
        ? '<div style="font-size:13px;color:#92400E;font-weight:bold;">معاينة فقط لشكل التنبيه عند ' + previewPercent + '% — لا علاقة لها ببياناتك الحقيقية ولم يتغير أي شيء.</div>'
        : '') +
      alert +
      '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:15px;">' +
      '<span>المستهلك تقديريًا: <strong>' + formatBytes(totalBytes) + '</strong> من 10 GB</span>' +
      '<span>النسبة: <strong style="color:' + colors[level] + ';">' + percent.toFixed(2) + '%</strong></span>' +
      '<span>المتبقي تقديريًا: <strong>' + formatBytes(remaining) + '</strong></span></div>' +
      '<div style="background:#E2E8F0;border-radius:50px;height:16px;margin:12px 0;overflow:hidden;">' +
      '<div style="background:' + colors[level] + ';height:100%;width:' + Math.max(percent, 0.6) + '%;border-radius:50px;"></div></div>' +
      row('🖼️ صور المكتبة', data.groups.library) +
      row('📸 شواهد الصور والفيديو', data.groups.evidence) +
      row('🎨 صور مولدة محفوظة', data.groups.generated) +
      '<p style="font-size:12px;color:#64748B;line-height:1.8;margin:10px 0;">' +
      'هذا الرقم <strong>تقديري</strong> وليس ضمان فوترة: يحسب الملفات المعروفة من مكتبة الموقع وسجلاته، ' +
      'وقد توجد ملفات قديمة في R2 غير مرتبطة بسجل في الموقع فلا تظهر هنا. ' +
      'آخر قياس: ' + new Date(data.measuredAt).toLocaleString('ar-SA') + '</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
      '<button class="btn btn-sm r2-refresh" style="border-radius:50px;">🔄 تحديث القياس</button>' +
      '<button class="btn btn-sm r2-preview80" style="border-radius:50px;">معاينة تنبيه 80%</button>' +
      '<button class="btn btn-sm r2-preview95" style="border-radius:50px;">معاينة تنبيه 95%</button>' +
      (previewPercent != null ? '<button class="btn btn-sm r2-real" style="border-radius:50px;">العودة للرقم الحقيقي</button>' : '') +
      '</div>';

    container.querySelector('.r2-refresh').onclick = () => load(container, true);
    container.querySelector('.r2-preview80').onclick = () => renderCard(container, data, 80);
    container.querySelector('.r2-preview95').onclick = () => renderCard(container, data, 95);
    const realBtn = container.querySelector('.r2-real');
    if (realBtn) realBtn.onclick = () => renderCard(container, data, null);
  }

  async function load(container, force) {
    container.innerHTML = '<h3 style="margin:0 0 6px 0;">🗄️ استهلاك تخزين R2 (تقديري)</h3><p class="muted">⏳ جاري قياس أحجام الملفات المعروفة...</p>';
    try {
      let data = force ? null : readCache();
      if (!data) {
        data = await fetchUsage();
        saveCache(data);
      }
      if (container.isConnected) renderCard(container, data, null);
    } catch (e) {
      if (!container.isConnected) return;
      container.innerHTML =
        '<h3 style="margin:0 0 6px 0;">🗄️ استهلاك تخزين R2 (تقديري)</h3>' +
        '<p style="color:#B45309;font-size:14px;">⚠️ تعذر قياس الاستهلاك الآن (' + e.message + '). بقية لوحة الإدارة تعمل كما هي.</p>' +
        '<button class="btn btn-sm r2-retry" style="border-radius:50px;">حاول مرة أخرى</button>';
      container.querySelector('.r2-retry').onclick = () => load(container, true);
    }
  }

  window.renderR2UsageCard = function (container) {
    if (!container) return;
    if (window.state?.user?.email !== 'manarat.alnutq@gmail.com') { container.remove(); return; }
    load(container, false);
  };
})();
