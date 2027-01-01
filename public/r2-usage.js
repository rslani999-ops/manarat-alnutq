/* مؤشر استهلاك تخزين R2 في لوحة المدير العام فقط.
   إضافة فقط: لا يحذف أي ملف أو ميزة.
   الرقم قياس تقديري (حد أدنى) لأحجام الملفات المعروفة للمنصة:
   صور المكتبة والمفردات والموقع، ملفات الصوت، شواهد المعلمين،
   والصور المولدة المحفوظة. لا يشمل ملفات قديمة/يتيمة غير مرتبطة
   بسجلات المنصة، وليس رقم الفوترة الرسمي من Cloudflare. */
(function () {
  var ADMIN_EMAIL = 'manarat.alnutq@gmail.com';
  var QUOTA_BYTES = 10 * 1024 * 1024 * 1024; // الحصة المجانية 10GB
  var CACHE_KEY = 'manarat_r2_usage_v2';
  var CACHE_MS = 6 * 60 * 60 * 1000;
  var R2_BASE = 'https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/';
  var SITE_IMAGES = [
    'manarat-logo-icon.webp', 'manarat-logo-vertical-v2.webp',
    'manarat-section-letters.webp', 'manarat-section-training.webp',
    'manarat-section-games.webp', 'manarat-section-parents.webp',
    'manarat-section-shapes.webp', 'manarat-section-colors.webp',
    'manarat-section-fruits.webp', 'manarat-section-vegetables.webp',
    'manarat-section-animals.webp', 'manarat-section-plants.webp',
    'manarat-section-body.webp', 'manarat-section-furniture.webp',
    'manarat-section-insects.webp', 'manarat-section-birds.webp'
  ];

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '—';
    if (bytes < 1024) return bytes + ' بايت';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function percentOf(totalBytes) {
    if (!Number.isFinite(totalBytes) || totalBytes <= 0) return 0;
    return Math.min(100, (totalBytes / QUOTA_BYTES) * 100);
  }

  function levelFor(percent) {
    if (percent >= 95) return 'critical';
    if (percent >= 80) return 'warning';
    return 'ok';
  }

  function isAdmin() {
    return !!(window.state && window.state.user && window.state.user.email === ADMIN_EMAIL);
  }

  function isR2Url(url) {
    return typeof url === 'string' && url.startsWith(R2_BASE);
  }

  function escapeHtml(text) {
    return String(text || '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  async function collectUrls() {
    var library = [];
    if (Array.isArray(window.MANARAT_LIBRARY_CARD_URLS)) library = library.concat(window.MANARAT_LIBRARY_CARD_URLS);
    // صور قوائم المفردات (manarat-vocabimg-…)
    if (window.VOCAB_LISTS) {
      Object.keys(window.VOCAB_LISTS).forEach(function (category) {
        (window.VOCAB_LISTS[category] || []).forEach(function (item) {
          if (item && item.word) {
            library.push(R2_BASE + 'manarat-vocabimg-' + encodeURIComponent(category) + '-' + encodeURIComponent(item.word) + '.webp');
          }
        });
      });
    }
    SITE_IMAGES.forEach(function (name) { library.push(R2_BASE + name); });

    var audio = Array.isArray(window.MANARAT_AUDIO_FILE_URLS) ? window.MANARAT_AUDIO_FILE_URLS.slice() : [];
    var seen = new Set(library.concat(audio));
    var evidence = [];
    var generated = [];

    // شواهد الصور والفيديو المرفوعة إلى R2 (الروابط الخارجية ليست في R2 فلا تُحسب)
    try {
      var snap = await window.getDocs(window.collection(window.db, 'teacher_files'));
      snap.forEach(function (d) {
        var url = d.data() && d.data().url;
        if (isR2Url(url) && !seen.has(url)) { seen.add(url); evidence.push(url); }
      });
    } catch (e) { console.warn('r2 usage teacher_files', e); }

    // الصور المولدة والمحفوظة في R2 والمرتبطة بكاش الموقع
    try {
      var snap2 = await window.getDocs(window.collection(window.db, 'images_cache'));
      snap2.forEach(function (d) {
        var url = d.data() && d.data().imageUrl;
        if (isR2Url(url) && !seen.has(url)) { seen.add(url); generated.push(url); }
      });
    } catch (e) { console.warn('r2 usage images_cache', e); }

    return { library: library, audio: audio, evidence: evidence, generated: generated };
  }

  async function fetchUsage() {
    var groups = await collectUrls();
    var token = window.auth && window.auth.currentUser ? await window.auth.currentUser.getIdToken() : null;
    if (!token) throw new Error('سجل الدخول أولًا');
    var res = await fetch('/api/r2-usage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ groups: groups })
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.success) throw new Error(data.message || 'تعذر قياس الاستهلاك');
    return data;
  }

  function readCache() {
    try {
      var cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.savedAt < CACHE_MS) return cached.data;
    } catch (e) { /* كاش تالف: نقيس من جديد */ }
    return null;
  }

  function saveCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: data })); } catch (e) { /* الكاش اختياري */ }
  }

  function renderCard(container, data) {
    var totalBytes = data.totalBytes || 0;
    var percent = percentOf(totalBytes);
    var remaining = Math.max(0, QUOTA_BYTES - totalBytes);
    var level = levelFor(percent);
    var colors = { ok: '#0F766E', warning: '#D97706', critical: '#DC2626' };
    var alert = level === 'critical'
      ? '<div style="background:#FEF2F2;border:2px solid #DC2626;color:#991B1B;border-radius:12px;padding:12px;font-weight:bold;margin:12px 0;">🚨 تنبيه شديد: القياس التقديري تجاوز 95% من الحصة المجانية. راجع التخزين قبل رفع ملفات كبيرة جديدة.</div>'
      : level === 'warning'
        ? '<div style="background:#FFFBEB;border:2px solid #D97706;color:#92400E;border-radius:12px;padding:12px;font-weight:bold;margin:12px 0;">⚠️ تنبيه: القياس التقديري تجاوز 80% من الحصة المجانية واقترب من الحد.</div>'
        : '<div style="background:#ECFDF5;border:1px solid #6EE7B7;color:#065F46;border-radius:12px;padding:10px;margin:12px 0;">✅ القياس التقديري بعيد عن حد الحصة المجانية.</div>';

    function row(label, group) {
      group = group || { measured: 0, bytes: 0 };
      return '<div style="display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid #E2E8F0;font-size:14px;">'
        + '<span>' + label + ' <span style="color:#64748B;">(' + group.measured + ' ملف)</span></span>'
        + '<strong>' + formatBytes(group.bytes) + '</strong></div>';
    }

    container.innerHTML =
      '<h3 style="margin:0 0 6px 0;">🗄️ استهلاك تخزين R2 (قياس تقديري)</h3>'
      + alert
      + '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:15px;">'
      + '<span>المقاس على الأقل: <strong>' + formatBytes(totalBytes) + '</strong> من 10 GB</span>'
      + '<span>النسبة: <strong style="color:' + colors[level] + ';">' + percent.toFixed(2) + '%</strong></span>'
      + '<span>المتبقي تقريبًا: <strong>' + formatBytes(remaining) + '</strong></span>'
      + '<span>الملفات المقاسة: <strong>' + (data.totalFiles || 0) + '</strong></span></div>'
      + '<div style="background:#E2E8F0;border-radius:50px;height:16px;margin:12px 0;overflow:hidden;">'
      + '<div style="background:' + colors[level] + ';height:100%;width:' + Math.max(percent, 0.6) + '%;border-radius:50px;"></div></div>'
      + row('🖼️ صور المكتبة والمفردات والموقع', data.groups && data.groups.library)
      + row('🔊 ملفات الصوت المسجلة', data.groups && data.groups.audio)
      + row('📸 شواهد الصور والفيديو', data.groups && data.groups.evidence)
      + row('🎨 صور مولدة محفوظة', data.groups && data.groups.generated)
      + (data.totalMissing > 0
        ? '<p style="font-size:12px;color:#B45309;margin:10px 0 0;">⚠️ ' + data.totalMissing + ' ملفًا معروفًا لم يُقَس (غير موجود أو تعذر الوصول إليه)، فالرقم أقل من الحقيقي بمقدارها.</p>'
        : '')
      + '<p style="font-size:12px;color:#64748B;margin:10px 0 0;line-height:1.8;">هذا قياس تقديري (حد أدنى) لأحجام الملفات المعروفة للمنصة فقط، '
      + 'ولا يشمل أي ملفات قديمة أو يتيمة في R2 غير مرتبطة بسجلات المنصة، وليس رقم الفوترة الرسمي من Cloudflare. '
      + 'آخر قياس: ' + escapeHtml(data.measuredAt ? new Date(data.measuredAt).toLocaleString('ar-SA') : '—') + '</p>'
      + '<button class="btn btn-sm r2-refresh" style="border-radius:50px;margin-top:10px;">🔄 تحديث القياس</button>';
    container.querySelector('.r2-refresh').onclick = function () { load(container, true); };
  }

  async function load(container, force) {
    if (!force) {
      var cached = readCache();
      if (cached) { renderCard(container, cached); return; }
    }
    container.innerHTML = '<h3 style="margin:0 0 6px 0;">🗄️ استهلاك تخزين R2 (قياس تقديري)</h3>'
      + '<p style="color:#64748B;font-size:14px;">⏳ جارٍ قياس أحجام الملفات المعروفة…</p>';
    try {
      var data = await fetchUsage();
      if (!container.isConnected) return;
      saveCache(data);
      renderCard(container, data);
    } catch (e) {
      if (!container.isConnected) return;
      container.innerHTML =
        '<h3 style="margin:0 0 6px 0;">🗄️ استهلاك تخزين R2 (قياس تقديري)</h3>'
        + '<p style="color:#B45309;font-size:14px;">⚠️ تعذر قياس الاستهلاك الآن (' + escapeHtml(e.message) + '). بقية لوحة الإدارة تعمل كما هي.</p>'
        + '<button class="btn btn-sm r2-retry" style="border-radius:50px;">حاول مرة أخرى</button>';
      container.querySelector('.r2-retry').onclick = function () { load(container, true); };
    }
  }

  // لمدير الموقع فقط: المعلم ومدير المدرسة لا يريان البطاقة أصلًا،
  // والخادم يتحقق من البريد أيضًا قبل أي قياس.
  window.renderR2UsageCard = function (container) {
    if (!container) return;
    if (!isAdmin()) { container.remove(); return; }
    load(container, false);
  };

  window.MANARAT_R2_USAGE_CALC = { formatBytes: formatBytes, percentOf: percentOf, levelFor: levelFor, isAdmin: isAdmin };
})();
