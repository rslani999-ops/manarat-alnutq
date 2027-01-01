/* ملف إنجاز المعلم: إضافة شواهد صورة/فيديو مباشرة إلى R2 المجاني.
   الروابط والمرفقات الحالية تبقى كما هي؛ هذا الملف يضيف فقط. */
const EVIDENCE_R2_UPLOAD = 'https://manarat-api-v3.rslani999.workers.dev/api/r2-upload';
const EVIDENCE_R2_PUBLIC = 'https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev';
const EVIDENCE_MAX_IMAGE = 5 * 1024 * 1024;
const EVIDENCE_MAX_VIDEO = 25 * 1024 * 1024;

function evidenceToast(msg) {
  if (typeof window.showToast === 'function') window.showToast(msg);
  else alert(msg);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadEvidence(standardId, file, title) {
  const user = window.state?.user;
  if (!user?.uid) throw new Error('يجب تسجيل الدخول أولًا');
  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');
  if (!isVideo && !isImage) throw new Error('اختر صورة أو فيديو فقط');
  if (isImage && file.size > EVIDENCE_MAX_IMAGE) throw new Error('الصورة أكبر من 5MB، صغّرها وحاول مرة أخرى');
  if (isVideo && file.size > EVIDENCE_MAX_VIDEO) throw new Error('الفيديو أكبر من 25MB، قصّره وحاول مرة أخرى');
  const ext = (file.name.split('.').pop() || (isVideo ? 'mp4' : 'jpg')).toLowerCase().replace(/[^a-z0-9]/g, '');
  const fileName = `teacher-evidence-${user.uid}-${standardId}-${Date.now()}.${ext}`;
  const base64 = await fileToBase64(file);
  const res = await fetch(EVIDENCE_R2_UPLOAD, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName, base64 })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error('تعذر حفظ الشاهد في R2، حاول مرة أخرى');
  const url = `${EVIDENCE_R2_PUBLIC}/${fileName}`;
  await window.addDoc(window.collection(window.db, 'teacher_files'), {
    teacherId: user.uid,
    standardId,
    name: title || file.name,
    url,
    type: isVideo ? 'video' : 'image',
    uploadedAt: new Date().toISOString()
  });
  return url;
}

function injectEvidenceUpload(card) {
  if (card.querySelector('.evidence-upload-box')) return;
  const standardId = Number(card.id.replace('standardCard_', ''));
  if (!standardId) return;
  const box = document.createElement('div');
  box.className = 'evidence-upload-box';
  box.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px;background:#FFFBEB;border:1.5px dashed #F59E0B;border-radius:10px;padding:10px;';
  box.innerHTML = `
    <strong style="font-size:13px;color:#92400E;">📸 إضافة شاهد صورة أو فيديو:</strong>
    <input type="text" class="evidence-title" placeholder="عنوان الشاهد" style="flex-grow:1;min-width:160px;padding:6px 10px;border:1px solid #CBD5E1;border-radius:6px;font-size:12px;">
    <input type="file" class="evidence-file" accept="image/*,video/*" style="font-size:12px;max-width:220px;">
    <button class="btn btn-soft btn-sm evidence-save" style="border-radius:20px;">رفع الشاهد</button>
    <span class="evidence-status" style="font-size:12px;color:#6B7A99;"></span>
    <span style="font-size:11px;color:#92400E;width:100%;">الحد الأقصى: صورة 5MB، فيديو 25MB، والحفظ في R2 المجاني.</span>`;
  const filesList = card.querySelector(`#filesList_${standardId}`);
  if (filesList) card.insertBefore(box, filesList);
  else card.appendChild(box);
  const btn = box.querySelector('.evidence-save');
  btn.onclick = async () => {
    const file = box.querySelector('.evidence-file').files[0];
    const title = box.querySelector('.evidence-title').value.trim();
    const status = box.querySelector('.evidence-status');
    if (!file) return evidenceToast('❌ اختر صورة أو فيديو أولًا');
    btn.disabled = true; status.textContent = '⏳ جاري الرفع والحفظ...';
    try {
      await uploadEvidence(standardId, file, title);
      evidenceToast('✅ تم حفظ الشاهد في ملف إنجازك');
      status.textContent = '✅ تم الحفظ، حدّث الصفحة لعرضه في القائمة';
    } catch (e) {
      evidenceToast('❌ ' + e.message);
      status.textContent = '';
    }
    btn.disabled = false;
  };
}

function enhanceEvidenceList() {
  document.querySelectorAll('[id^="filesList_"] a').forEach(a => {
    if (a.dataset.enhanced) return;
    const url = a.href || '';
    if (!url.includes('.r2.dev/')) return;
    a.dataset.enhanced = '1';
    const row = a.parentElement;
    if (/\.(png|jpe?g|webp|gif)(\?|$)/i.test(url)) {
      const img = document.createElement('img');
      img.src = url; img.loading = 'lazy';
      img.style.cssText = 'width:90px;border-radius:8px;cursor:pointer;';
      img.onclick = () => window.open(url, '_blank');
      row.prepend(img);
    } else if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) {
      const video = document.createElement('video');
      video.src = url; video.controls = true; video.preload = 'metadata';
      video.style.cssText = 'width:220px;max-width:100%;border-radius:8px;';
      row.prepend(video);
    }
  });
}

const evidenceObserver = new MutationObserver(() => {
  document.querySelectorAll('[id^="standardCard_"]').forEach(injectEvidenceUpload);
  enhanceEvidenceList();
});
evidenceObserver.observe(document.body, { childList: true, subtree: true });

/* الشواهد التلقائية من عمل المعلم الفعلي في الموقع */
async function buildAutoEvidences() {
  const user = window.state?.user;
  if (!user?.uid || !window.db) return null;
  const sessions = [];
  try {
    const snap = await window.getDocs(window.query(
      window.collection(window.db, 'sessions'),
      window.where('teacherId', '==', user.uid)
    ));
    snap.forEach(d => sessions.push({ id: d.id, ...d.data() }));
  } catch (e) { console.warn('auto evidence sessions', e); }
  let studentCount = 0;
  try {
    const snap = await window.getDocs(window.query(
      window.collection(window.db, 'users'),
      window.where('teacherId', '==', user.uid),
      window.where('role', '==', 'student')
    ));
    studentCount = snap.size;
  } catch (e) { console.warn('auto evidence students', e); }

  const byType = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const letters = new Set();
  let evaluated = 0, successSum = 0, withRecommendations = 0, withRecordings = 0;
  const perStudent = {};
  sessions.forEach(s => {
    if (byType[s.sessionType] !== undefined) byType[s.sessionType]++;
    if (s.letter) letters.add(s.letter);
    if (s.evaluation && s.evaluation !== 'none') { evaluated++; successSum += s.successRate || 0; }
    if (s.recommendations) withRecommendations++;
    if (s.beforeAudio || s.afterAudio || s.audioBefore || s.audioAfter) withRecordings++;
    if (s.studentId && typeof s.successRate === 'number') {
      (perStudent[s.studentId] = perStudent[s.studentId] || []).push(s);
    }
  });
  let improved = 0;
  Object.values(perStudent).forEach(list => {
    const sorted = list.sort((a, b) => (a.sessionNumber || 0) - (b.sessionNumber || 0));
    if (sorted.length > 1 && sorted[sorted.length - 1].successRate > sorted[0].successRate) improved++;
  });
  const avg = evaluated ? Math.round(successSum / evaluated) : 0;
  const typeNames = { 1: 'الحرف مجردًا', 2: 'الحرف مع الحركات', 3: 'الحرف في كلمات', 4: 'الحرف في جمل', 5: 'الثروة اللغوية' };
  const typeDetail = Object.keys(byType).map(k => `${typeNames[k]}: ${byType[k]}`).join('، ');

  return {
    stats: { studentCount, totalSessions: sessions.length, evaluated, avg, letters: letters.size, improved },
    byStandard: {
      1: [{ title: 'سجل تنفيذ الجلسات الفردية', detail: `${sessions.length} جلسة موثقة لعدد ${studentCount} طالبًا` }],
      3: [{ title: 'تقارير وتوصيات أولياء الأمور', detail: `${withRecommendations} جلسة موثقة بتوصيات ومتابعة منزلية` }],
      4: [{ title: 'تنويع استراتيجيات تدريب النطق', detail: typeDetail }],
      5: [{ title: 'تحسن نتائج المتعلمين', detail: `متوسط الإتقان ${avg}%، و${improved} طالب تحسن بين أول وآخر جلسة مقيمة` }],
      6: [{ title: 'إعداد وتنفيذ خطط التعلم', detail: `${sessions.length} جلسة بأهداف موثقة على ${letters.size} حرفًا` }],
      7: [
        { title: 'منصة منارة النطق — مجهود شخصي', detail: 'منصة من تصميم وتطوير المعلم كمعلم تدريبات نطق: تشخيص، تدريب حروف وحركات وكلمات وجمل، ثروة لغوية، ألعاب تفاعلية، ذكاء اصطناعي، ومكتبة بطاقات مصورة' },
        { title: 'توظيف التسجيل الصوتي في التدريب', detail: `${withRecordings} جلسة فيها تسجيل قبل أو بعد التدريب` }
      ],
      8: [{ title: 'تهيئة بيئة تعليمية محفزة', detail: 'بطاقات مصورة ملونة وألعاب تفاعلية وملفات إنجاز رقمية للطلاب داخل المنصة' }],
      9: [{ title: 'إدارة الجلسات الفردية وتوثيقها', detail: `${sessions.length} جلسة مرقمة وموثقة بالتاريخ والهدف والتقييم` }],
      10: [{ title: 'تحليل نتائج المتعلمين', detail: `${evaluated} جلسة مقيمة، متوسط الإتقان ${avg}%، ومتابعة تحسن ${improved} طالب` }],
      11: [{ title: 'تنوع أساليب التقويم', detail: 'تقويم قبلي وبعدي بالتسجيل الصوتي، تقييم كل جلسة ونسبة نجاح، وملفات إنجاز فردية للطلاب' }]
    }
  };
}

let autoEvidenceDone = false;
async function injectAutoEvidences() {
  if (autoEvidenceDone) return;
  const firstCard = document.querySelector('[id^="standardCard_"]');
  if (!firstCard) return;
  autoEvidenceDone = true;
  const data = await buildAutoEvidences();
  if (!data) { autoEvidenceDone = false; return; }
  Object.entries(data.byStandard).forEach(([standardId, items]) => {
    const box = document.querySelector(`#autoEvidenceBox_${standardId}`);
    if (!box || box.querySelector('.auto-evidence-extra')) return;
    const wrap = document.createElement('div');
    wrap.className = 'auto-evidence-extra';
    wrap.innerHTML = items.map(item => `
      <div style="background:#ECFDF5;border:1px solid #6EE7B7;padding:10px 12px;border-radius:8px;margin-top:8px;">
        <div style="font-weight:bold;font-size:13px;color:#065F46;">⚡ ${item.title}</div>
        <div style="font-size:12px;color:#475569;margin-top:2px;">${item.detail}</div>
      </div>`).join('');
    box.appendChild(wrap);
  });
  // اقتراحات شواهد عند دخول صفحة الشواهد
  const header = document.querySelector('#autoEvidenceSummaryArea');
  if (header && !document.querySelector('#evidenceSuggestions')) {
    const suggestions = [];
    if (data.stats.improved > 0) suggestions.push(`عندك ${data.stats.improved} طالب تحسن نطقه: وثّق إنجازًا واحدًا بصورة أو فيديو قصير في معيار تحسين نتائج المتعلمين.`);
    suggestions.push('أضف صورة من بيئة التدريب أو الوسائل المستخدمة في معيار تهيئة البيئة التعليمية.');
    suggestions.push('أضف شهادة حضور أو تقرير زيارة تبادلية في معيار التفاعل مع المجتمع المحلي إن توفرت.');
    const box = document.createElement('div');
    box.id = 'evidenceSuggestions';
    box.className = 'card';
    box.style.cssText = 'border:2px solid #F59E0B;background:#FFFBEB;margin-bottom:15px;';
    box.innerHTML = `<h3 style="color:#92400E;margin:0 0 8px 0;">💡 اقتراحات لاستكمال شواهدك</h3>` +
      suggestions.map(s => `<div style="font-size:13px;color:#78350F;margin-bottom:6px;">• ${s}</div>`).join('');
    header.after(box);
  }
}

const autoObserver = new MutationObserver(() => { injectAutoEvidences(); });
autoObserver.observe(document.body, { childList: true, subtree: true });

/* لوحة متابعة المعلم وتقرير ولي الأمر */
let followUpDone = false;
async function injectTeacherFollowUp() {
  if (followUpDone) return;
  const anchor = document.querySelector('#btnTeacherAchievement');
  if (!anchor || !window.state?.user?.uid || !window.db) return;
  followUpDone = true;
  const uid = window.state.user.uid;
  const students = [], sessions = [];
  try {
    const sSnap = await window.getDocs(window.query(window.collection(window.db, 'users'), window.where('teacherId', '==', uid), window.where('role', '==', 'student')));
    sSnap.forEach(d => students.push({ id: d.id, ...d.data() }));
    const sessSnap = await window.getDocs(window.query(window.collection(window.db, 'sessions'), window.where('teacherId', '==', uid)));
    sessSnap.forEach(d => sessions.push({ id: d.id, ...d.data() }));
  } catch (e) { followUpDone = false; return; }

  const now = Date.now(), week = 7 * 24 * 60 * 60 * 1000;
  const lastByStudent = {}, weakLetters = {};
  let unevaluated = 0;
  sessions.forEach(s => {
    const t = s.createdAt ? new Date(s.createdAt).getTime() : 0;
    if (!lastByStudent[s.studentId] || t > lastByStudent[s.studentId]) lastByStudent[s.studentId] = t;
    if (!s.evaluation || s.evaluation === 'none') unevaluated++;
    if (s.letter && typeof s.successRate === 'number' && s.successRate < 60) weakLetters[s.letter] = (weakLetters[s.letter] || 0) + 1;
  });
  const inactive = students.filter(st => !lastByStudent[st.id] || now - lastByStudent[st.id] > week);
  const weakList = Object.entries(weakLetters).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([l, c]) => `${l} (${c})`).join('، ') || 'لا يوجد';

  const card = document.createElement('div');
  card.className = 'card';
  card.style.cssText = 'border:2px solid #0EA5E9;background:#F0F9FF;margin:15px 0;';
  card.innerHTML = `
    <h3 style="color:#075985;margin:0 0 10px 0;">📌 متابعة سريعة</h3>
    <div style="font-size:14px;line-height:2;">
      <div>👥 طلابي: <b>${students.length}</b> — جلسات موثقة: <b>${sessions.length}</b></div>
      <div>⏰ لم يتدربوا من أسبوع: <b>${inactive.length}</b>${inactive.length ? ' — ' + inactive.slice(0, 5).map(s => s.fullName || 'طالب').join('، ') : ''}</div>
      <div>📝 جلسات ناقصة التقييم: <b>${unevaluated}</b></div>
      <div>🔤 حروف تحتاج تركيزًا: <b>${weakList}</b></div>
    </div>
    <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
      <select id="parentReportStudent" style="padding:10px;border-radius:10px;border:1px solid #BAE6FD;flex:1;min-width:160px;">
        ${students.map(s => `<option value="${s.id}">${s.fullName || 'طالب'}</option>`).join('')}
      </select>
      <input id="parentReportNote" type="text" placeholder="تعليق أو طلب لولي الأمر (اختياري)" style="padding:10px;border-radius:10px;border:1px solid #BAE6FD;flex:1;min-width:200px;">
      <button id="parentReportBtn" class="btn btn-sm" style="background:#0891B2;color:white;border:none;padding:10px 16px;border-radius:10px;cursor:pointer;">📧 إرسال التقرير لبريد الطالب</button>
    </div>`;
  anchor.closest('.card')?.after(card) || anchor.after(card);

  card.querySelector('#parentReportBtn').onclick = () => {
    const id = card.querySelector('#parentReportStudent').value;
    const student = students.find(s => s.id === id);
    const mine = sessions.filter(s => s.studentId === id).sort((a, b) => (a.sessionNumber || 0) - (b.sessionNumber || 0));
    const evaluated = mine.filter(s => typeof s.successRate === 'number');
    const avg = evaluated.length ? Math.round(evaluated.reduce((a, s) => a + s.successRate, 0) / evaluated.length) : 0;
    const letters = [...new Set(mine.map(s => s.letter).filter(Boolean))].join('، ') || '—';
    const last = mine[mine.length - 1];
    const text = `السلام عليكم، تقرير متابعة نطق الطالب ${student?.fullName || ''} من منارة النطق:\n` +
      `عدد الجلسات: ${mine.length}\nالحروف المدربة: ${letters}\nمتوسط الإتقان: ${avg}%\n` +
      (last?.recommendations ? `توصية المتابعة المنزلية: ${last.recommendations}\n` : '') +
      (card.querySelector('#parentReportNote').value.trim() ? `تعليق المعلم: ${card.querySelector('#parentReportNote').value.trim()}\n` : '') +
      `شكرًا لتعاونكم في تدريب ابنكم في المنزل.`;
    const btn = card.querySelector('#parentReportBtn');
    btn.disabled = true;
    (async () => {
      try {
        const token = await window.auth.currentUser.getIdToken();
        const res = await fetch(window.location.origin + '/api/homework-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ studentId: id, studentName: student?.fullName || '', kind: 'report', message: text })
        });
        const data = await res.json().catch(() => ({}));
        btn.textContent = data.success ? '✅ أُرسل التقرير لبريد الطالب' : '⚠️ ' + (data.message || 'تعذر الإرسال');
      } catch (e) { btn.textContent = '⚠️ تعذر الإرسال، حاول مرة أخرى'; }
      btn.disabled = false;
    })();
  };
}
const followUpObserver = new MutationObserver(() => injectTeacherFollowUp());
followUpObserver.observe(document.body, { childList: true, subtree: true });


/* حارس الخصوصية: منع تبادل الجوال/البريد/الروابط في الرسائل، وتنبيه الإدارة عند التكرار */
function contactInfoIn(text) {
  const t = String(text || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  return /[\w.+-]+@[\w-]+\.[\w.]+/.test(t)
    || /(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly)/i.test(t)
    || /(?:\+?966|0)?5\d{8}/.test(t.replace(/[\s-]/g, ''))
    || /\d{9,}/.test(t.replace(/[\s-]/g, ''));
}
async function guardMessage(text, statusEl) {
  if (!contactInfoIn(text)) return true;
  statusEl.textContent = '⚠️ لحماية الجميع، التواصل داخل المنصة فقط: لا يمكن إرسال رقم جوال أو بريد إلكتروني أو رابط خارجي.';
  try {
    const key = 'contactGuardAttempts';
    const n = (parseInt(localStorage.getItem(key) || '0', 10) || 0) + 1;
    localStorage.setItem(key, String(n));
    if (n >= 2) {
      await window.addDoc(window.collection(window.db, 'admin_alerts'), {
        type: 'contact-exchange-attempt', uid: window.state.user.uid,
        role: window.state.role || '', attempts: n, createdAt: new Date().toISOString(), status: 'new'
      });
      localStorage.setItem(key, '0');
    }
  } catch (e) {}
  return false;
}

/* رسائل ولي الأمر: تعليق أو طلب من صفحة الطالب، وتنبيه ورد من المعلم */
let parentMsgStudentDone = false, parentMsgTeacherDone = false;
async function injectParentMessageForm() {
  if (parentMsgStudentDone || window.state?.view !== 'student-menu' || !window.state?.user?.uid) return;
  const container = document.querySelector('#studentContent');
  if (!container || document.querySelector('#parentMessageCard')) return;
  parentMsgStudentDone = true;
  let studentData = {};
  try {
    const snap = await window.getDoc(window.doc(window.db, 'users', window.state.user.uid));
    studentData = snap.data() || {};
  } catch (e) {}
  const card = document.createElement('div');
  card.id = 'parentMessageCard';
  card.className = 'card';
  card.style.cssText = 'border:2px solid #F59E0B;background:#FFFBEB;margin:15px 0;';
  card.innerHTML = `
    <h3 style="color:#92400E;margin:0 0 8px 0;">💬 رسالة ولي الأمر للمعلم</h3>
    <p style="font-size:13px;color:#78350F;">اكتب تعليقك أو طلبك وسيصل المعلم تنبيه للرد عليك هنا.</p>
    <textarea id="parentMessageText" rows="3" placeholder="مثال: نرجو التركيز على حرف الراء في المنزل..." style="width:100%;padding:10px;border-radius:10px;border:1px solid #FDE68A;box-sizing:border-box;"></textarea>
    <label style="display:block;font-size:13px;margin-top:8px;"><input type="checkbox" id="conductCheck"> أوافق على ميثاق السلوك: التواصل داخل المنصة فقط، دون تبادل جوال أو بريد أو روابط خارجية.</label>
    <button id="parentMessageSend" class="btn btn-sm" style="background:#F59E0B;color:white;border:none;padding:10px 18px;border-radius:10px;cursor:pointer;margin-top:8px;">إرسال للمعلم</button>
    <div id="parentMessageStatus" style="font-size:13px;margin-top:8px;"></div>
    <div id="parentMessageList" style="margin-top:12px;"></div>`;
  container.appendChild(card);
  async function loadMine() {
    try {
      const snap = await window.getDocs(window.query(window.collection(window.db, 'parent_messages'), window.where('studentId', '==', window.state.user.uid)));
      const items = [];
      snap.forEach(d => items.push(d.data()));
      items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      card.querySelector('#parentMessageList').innerHTML = items.map(m => `
        <div style="background:white;border:1px solid #FDE68A;border-radius:10px;padding:10px;margin-bottom:8px;font-size:13px;">
          <div>👨‍👩‍👦 ${m.message}</div>
          ${m.reply ? `<div style="margin-top:6px;color:#065F46;">👨‍🏫 رد المعلم: ${m.reply}</div>` : '<div style="margin-top:6px;color:#92400E;">⏳ بانتظار رد المعلم</div>'}
        </div>`).join('');
    } catch (e) {}
  }
  loadMine();
  card.querySelector('#parentMessageSend').onclick = async () => {
    const text = card.querySelector('#parentMessageText').value.trim();
    const status = card.querySelector('#parentMessageStatus');
    if (!text) { status.textContent = 'اكتب الرسالة أولًا'; return; }
    if (!card.querySelector('#conductCheck').checked) { status.textContent = 'وافق على ميثاق السلوك أولًا'; return; }
    if (!(await guardMessage(text, status))) return;
    try {
      await window.addDoc(window.collection(window.db, 'parent_messages'), {
        studentId: window.state.user.uid,
        studentName: studentData.fullName || '',
        parentName: studentData.parentName || '',
        teacherId: studentData.teacherId || null,
        message: text,
        reply: '',
        status: 'new',
        createdAt: new Date().toISOString()
      });
      card.querySelector('#parentMessageText').value = '';
      status.textContent = '✅ وصلت رسالتك للمعلم، وسيظهر رده هنا.';
      try {
        if (window.auth?.currentUser) {
          const token = await window.auth.currentUser.getIdToken();
          const notifyRes = await fetch(window.location.origin + '/api/notify-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ studentName: studentData.fullName || '', parentName: studentData.parentName || '', message: text })
          });
          const notifyData = await notifyRes.json().catch(() => ({}));
          if (notifyData.success) status.textContent += ' وتم إرسال إشعار الإيميل للمعلم.';
        }
      } catch (e) {}
      loadMine();
    } catch (e) { status.textContent = 'تعذر الإرسال، حاول مرة أخرى.'; }
  };
}
async function injectParentMessagesTeacher() {
  if (parentMsgTeacherDone || window.state?.view !== 'teacher-dashboard' || !window.state?.user?.uid) return;
  const anchor = document.querySelector('#btnTeacherAchievement');
  if (!anchor || document.querySelector('#parentMessagesCard')) return;
  parentMsgTeacherDone = true;
  let items = [];
  try {
    const snap = await window.getDocs(window.query(window.collection(window.db, 'parent_messages'), window.where('teacherId', '==', window.state.user.uid)));
    snap.forEach(d => items.push({ id: d.id, ...d.data() }));
  } catch (e) { parentMsgTeacherDone = false; return; }
  items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const newCount = items.filter(m => m.status === 'new').length;
  const card = document.createElement('div');
  card.id = 'parentMessagesCard';
  card.className = 'card';
  card.style.cssText = 'border:2px solid #F59E0B;background:#FFFBEB;margin:15px 0;';
  // إشعار مضغوط بعدد الرسائل الجديدة (قرار ابومعاذ): الرسائل مطوية
  // حتى يضغط المعلم الإشعار، وبلا رسائل جديدة يظهر بهدوء.
  card.style.cssText = newCount
    ? 'border:2px solid #F59E0B;background:#FFFBEB;margin:15px 0;'
    : 'border:1px solid #E2E8F0;background:#F8FAFC;margin:15px 0;';
  card.innerHTML = `<button id="parentMsgToggle" style="width:100%;background:none;border:none;cursor:pointer;text-align:right;font-family:inherit;padding:0;">
      <h3 style="color:${newCount ? '#92400E' : '#64748B'};margin:0;">🔔 رسائل أولياء الأمور ${newCount ? '<span style="background:#DC2626;color:white;border-radius:50px;padding:2px 10px;font-size:13px;">' + newCount + ' جديدة</span>' : '<span style="font-size:13px;font-weight:normal;">لا رسائل جديدة</span>'} <span id="parentMsgArrow" style="font-size:14px;">▾</span></h3>
    </button><div id="parentMsgBody" style="display:none;margin-top:10px;">` +
    (items.length ? items.slice(0, 10).map(m => `
      <div style="background:white;border:1px solid #FDE68A;border-radius:10px;padding:10px;margin-bottom:8px;font-size:13px;">
        <div><b>${m.studentName || 'طالب'}</b>${m.parentName ? ' — ولي الأمر: ' + m.parentName : ''}</div>
        <div style="margin-top:4px;">💬 ${m.message}</div>
        ${m.reply ? `<div style="margin-top:6px;color:#065F46;">👨‍🏫 ردك: ${m.reply}</div>` :
        `<div style="display:flex;gap:6px;margin-top:8px;"><input id="reply_${m.id}" type="text" placeholder="اكتب ردك لولي الأمر" style="flex:1;padding:8px;border-radius:8px;border:1px solid #FDE68A;"><button data-reply="${m.id}" class="btn btn-sm" style="background:#F59E0B;color:white;border:none;padding:8px 14px;border-radius:8px;cursor:pointer;">رد</button></div>`}
      </div>`).join('') : '<div style="font-size:13px;color:#78350F;">لا توجد رسائل بعد.</div>') + '</div>';
  anchor.closest('.card')?.after(card) || anchor.after(card);
  card.querySelector('#parentMsgToggle').onclick = () => {
    const body = card.querySelector('#parentMsgBody');
    const open = body.style.display === 'none';
    body.style.display = open ? 'block' : 'none';
    card.querySelector('#parentMsgArrow').textContent = open ? '▴' : '▾';
  };
  card.querySelectorAll('[data-reply]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.reply;
      const reply = card.querySelector('#reply_' + id).value.trim();
      if (!reply) return;
      if (!(await guardMessage(reply, btn))) { btn.textContent = '⚠️ ممنوع تبادل بيانات التواصل'; return; }
      await window.updateDoc(window.doc(window.db, 'parent_messages', id), { reply, status: 'answered', repliedAt: new Date().toISOString() });
      btn.parentElement.innerHTML = `<span style="color:#065F46;">👨‍🏫 ردك: ${reply}</span>`;
    };
  });
}
const parentMsgObserver = new MutationObserver(() => { injectParentMessageForm(); injectParentMessagesTeacher(); });
parentMsgObserver.observe(document.body, { childList: true, subtree: true });

/* صفحة الطالب: تدريب منزلي يومي اختياري + مكافآت ونجوم */
let homeTrainingDone = false;
async function injectHomeTraining() {
  if (homeTrainingDone || window.state?.view !== 'student-menu' || !window.state?.user?.uid) return;
  const container = document.querySelector('#studentContent');
  if (!container || document.querySelector('#homeTrainingCard')) return;
  homeTrainingDone = true;
  let studentData = {};
  try {
    const snap = await window.getDoc(window.doc(window.db, 'users', window.state.user.uid));
    studentData = snap.data() || {};
  } catch (e) {}
  const diag = studentData.diagnostic || {};
  const need = Object.keys(diag).filter(l => diag[l]?.status === 'need' || diag[l]?.status === 'unclear');
  const dayIndex = Math.floor(Date.now() / 86400000);
  const letter = need.length ? need[dayIndex % need.length] : 'ب';
  const today = new Date().toISOString().slice(0, 10);
  const doneToday = studentData.homeTraining?.date === today;
  const stars = studentData.homeStars || 0;
  const card = document.createElement('div');
  card.id = 'homeTrainingCard';
  card.className = 'card';
  card.style.cssText = 'border:3px solid #F59E0B;background:linear-gradient(135deg,#FFFBEB,#FEF3C7);margin:15px 0;text-align:center;';
  card.innerHTML = `
    <div style="font-size:40px;">⭐🏆⭐</div>
    <h3 style="color:#92400E;margin:6px 0;">تدريبي المنزلي اليومي</h3>
    <p style="font-size:14px;color:#78350F;">تدريب قصير واختياري، خمس دقائق فقط. حرف اليوم: <b style="font-size:22px;">${letter}</b></p>
    <div style="font-size:18px;margin:10px 0;">نجومي: ${'⭐'.repeat(Math.min(stars, 10)) || '—'} <b>(${stars})</b></div>
    <button id="homeTrainingStart" class="btn" style="background:#F59E0B;color:white;border:none;padding:12px 26px;border-radius:50px;font-size:16px;cursor:pointer;">▶️ ابدأ تدريب اليوم</button>
    <div id="homeTrainingArea" style="margin-top:14px;"></div>
    ${doneToday ? '<div style="margin-top:10px;color:#065F46;font-weight:bold;">🎉 أحسنت! أكملت تدريب اليوم وحصلت على نجمة.</div>' : ''}`;
  container.prepend(card);
  card.querySelector('#homeTrainingStart').onclick = async () => {
    const area = card.querySelector('#homeTrainingArea');
    let words = [];
    try {
      const data = await window.getLetterData(letter === 'ه' ? 'هـ' : letter);
      words = [...(data.words.start || []), ...(data.words.middle || []), ...(data.words.end || [])].slice(0, 9);
    } catch (e) {}
    area.innerHTML = words.map(w => `<span class="home-word" data-word="${w}" style="display:inline-block;background:white;border:2px solid #FDE68A;border-radius:16px;padding:10px 16px;margin:5px;font-size:18px;font-weight:bold;cursor:pointer;">${w} 🔊</span>`).join('') +
      `<div style="margin-top:14px;"><button id="homeTrainingFinish" class="btn" style="background:#10B981;color:white;border:none;padding:12px 26px;border-radius:50px;font-size:16px;cursor:pointer;">✅ أنهيت تدريبي</button></div>`;
    area.querySelectorAll('.home-word').forEach(el => {
      el.onclick = () => {
        if (typeof window.speakText === 'function') window.speakText(el.dataset.word);
        el.style.background = '#ECFDF5';
      };
    });
    area.querySelector('#homeTrainingFinish').onclick = async () => {
      if (!doneToday) {
        try {
          await window.updateDoc(window.doc(window.db, 'users', window.state.user.uid), {
            homeTraining: { date: today, letter },
            homeStars: stars + 1
          });
        } catch (e) {}
      }
      celebrate();
      area.innerHTML = '<div style="font-size:44px;">🎉⭐🏆⭐🎉</div><div style="font-size:18px;font-weight:bold;color:#065F46;">رائع! حصلت على نجمة جديدة</div>';
    };
  };
}


/* احتفال نجوم وبالونات يملأ الصفحة */
function celebrate() {
  const emojis = ['⭐', '🌟', '🎉', '🎊', '🎁', '🎈', '🏆', '✨'];
  const layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99999;overflow:hidden;';
  document.body.appendChild(layer);
  for (let i = 0; i < 60; i++) {
    const el = document.createElement('div');
    el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
    const size = 22 + Math.random() * 36;
    el.style.cssText = `position:absolute;top:-60px;left:${Math.random() * 100}%;font-size:${size}px;transition:transform ${1.8 + Math.random() * 1.6}s ease-in,opacity 2.6s;`;
    layer.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = `translateY(${window.innerHeight + 120}px) rotate(${Math.random() * 540 - 270}deg)`;
      el.style.opacity = '0';
    });
  }
  const banner = document.createElement('div');
  banner.textContent = '🎉 أحسنت! 🌟';
  banner.style.cssText = 'position:absolute;top:38%;left:50%;transform:translate(-50%,-50%) scale(0.6);background:linear-gradient(135deg,#F59E0B,#F97316);color:white;font-size:34px;font-weight:bold;padding:18px 40px;border-radius:50px;box-shadow:0 12px 40px rgba(0,0,0,0.3);transition:transform 0.35s;white-space:nowrap;';
  layer.appendChild(banner);
  requestAnimationFrame(() => { banner.style.transform = 'translate(-50%,-50%) scale(1)'; });
  setTimeout(() => layer.remove(), 3600);
}
window.celebrate = celebrate;

/* نجوم تحفيزية داخل الجلسة مع الحفاظ على شكلها */
function injectSessionStars() {
  document.querySelectorAll('.word-chip').forEach(chip => {
    if (chip.dataset.starAdded) return;
    chip.dataset.starAdded = '1';
    const star = document.createElement('span');
    star.textContent = ' ⭐';
    star.style.cssText = 'cursor:pointer;font-size:18px;';
    star.title = 'أحسنت!';
    star.onclick = (e) => {
      e.stopPropagation();
      star.textContent = ' 🌟';
      celebrate();
      star.style.transform = 'scale(1.4)';
      setTimeout(() => { star.style.transform = 'scale(1)'; }, 300);
    };
    chip.appendChild(star);
  });
}
const studentFunObserver = new MutationObserver(() => { injectHomeTraining(); injectSessionStars(); });
studentFunObserver.observe(document.body, { childList: true, subtree: true });

/* إحصائيات الإدارة ومدير المدرسة + نسخة احتياطية */
let adminStatsDone = false;
async function injectAdminStats() {
  const view = window.state?.view;
  if (adminStatsDone || (view !== 'admin-dashboard' && view !== 'school-dashboard') || !window.state?.user?.uid) return;
  const app = document.querySelector('#app') || document.body;
  if (document.querySelector('#adminStatsCard')) return;
  adminStatsDone = true;
  const users = [], sessions = [];
  try {
    const uSnap = await window.getDocs(window.collection(window.db, 'users'));
    uSnap.forEach(d => users.push({ id: d.id, ...d.data() }));
    const sSnap = await window.getDocs(window.collection(window.db, 'sessions'));
    sSnap.forEach(d => sessions.push({ id: d.id, ...d.data() }));
  } catch (e) { adminStatsDone = false; return; }
  const teachers = users.filter(u => u.role === 'teacher');
  const students = users.filter(u => u.role === 'student');
  const pending = teachers.filter(u => u.status === 'pending');
  const evaluated = sessions.filter(s => typeof s.successRate === 'number');
  const avg = evaluated.length ? Math.round(evaluated.reduce((a, s) => a + s.successRate, 0) / evaluated.length) : 0;
  const card = document.createElement('div');
  card.id = 'adminStatsCard';
  card.className = 'card';
  card.style.cssText = 'border:2px solid #7C3AED;background:#F5F3FF;margin:15px 0;';
  card.innerHTML = `
    <h3 style="color:#5B21B6;margin:0 0 10px 0;">📊 إحصائيات المنصة</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;text-align:center;">
      <div style="background:white;border-radius:12px;padding:14px;"><div style="font-size:26px;font-weight:bold;color:#7C3AED;">${teachers.length}</div><div style="font-size:13px;">معلم</div></div>
      <div style="background:white;border-radius:12px;padding:14px;"><div style="font-size:26px;font-weight:bold;color:#7C3AED;">${students.length}</div><div style="font-size:13px;">طالب</div></div>
      <div style="background:white;border-radius:12px;padding:14px;"><div style="font-size:26px;font-weight:bold;color:#7C3AED;">${sessions.length}</div><div style="font-size:13px;">جلسة</div></div>
      <div style="background:white;border-radius:12px;padding:14px;"><div style="font-size:26px;font-weight:bold;color:#7C3AED;">${avg}%</div><div style="font-size:13px;">متوسط الإتقان</div></div>
      <div style="background:white;border-radius:12px;padding:14px;"><div style="font-size:26px;font-weight:bold;color:#F59E0B;">${pending.length}</div><div style="font-size:13px;">معلم بانتظار الاعتماد</div></div>
    </div>
    ${pending.length ? '<div style="margin-top:10px;font-size:13px;color:#92400E;">بانتظار الاعتماد: ' + pending.map(u => u.fullName || u.email || '').join('، ') + '</div>' : ''}
    <button id="backupBtn" class="btn btn-sm" style="background:#7C3AED;color:white;border:none;padding:10px 18px;border-radius:10px;cursor:pointer;margin-top:14px;">⬇️ تنزيل نسخة احتياطية (JSON)</button>`;
  app.prepend(card);
  card.querySelector('#backupBtn').onclick = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), users, sessions }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'manarat-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };
}
const adminStatsObserver = new MutationObserver(() => injectAdminStats());
adminStatsObserver.observe(document.body, { childList: true, subtree: true });

/* نافذة تقييم ولي الأمر للطالب في كل جلسة */
let sessionEvalDone = false;
function injectSessionParentEval() {
  const session = window.state?.currentSession;
  if (sessionEvalDone || !session || !window.state?.user?.uid) return;
  if (document.querySelector('#sessionParentEval')) return;
  sessionEvalDone = true;
  let rating = 0;
  const card = document.createElement('div');
  card.id = 'sessionParentEval';
  card.className = 'card';
  card.style.cssText = 'border:2px solid #F59E0B;background:#FFFBEB;margin:15px 0;';
  card.innerHTML = `
    <h3 style="color:#92400E;margin:0 0 8px 0;">👨‍👩‍👧 تقييم ولي الأمر للطالب في هذه الجلسة</h3>
    <div id="parentEvalStars" style="display:flex;flex-direction:row-reverse;justify-content:flex-end;gap:4px;"></div>
    <textarea id="parentEvalText" rows="2" placeholder="اكتب تقييمك أو ملاحظتك على أداء الطالب في هذه الجلسة..." style="width:100%;padding:10px;border-radius:10px;border:1px solid #FDE68A;margin-top:8px;"></textarea>
    <button id="parentEvalSave" class="btn btn-sm" style="background:#F59E0B;color:white;border:none;padding:10px 20px;border-radius:10px;cursor:pointer;margin-top:8px;">حفظ تقييم ولي الأمر</button>
    <div id="parentEvalStatus" style="font-size:13px;margin-top:8px;"></div>`;
  const app = document.querySelector('#app') || document.body;
  app.appendChild(card);
  const starsEl = card.querySelector('#parentEvalStars');
  const starBtns = [];
  for (let v = 1; v <= 5; v++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.value = String(v);
    b.setAttribute('aria-label', v + ' من 5 نجوم');
    b.textContent = '☆';
    b.style.cssText = 'font-size:34px;line-height:1;background:none;border:none;cursor:pointer;color:#D97706;padding:4px 6px;';
    b.onclick = () => {
      rating = v;
      starBtns.forEach(x => { x.textContent = Number(x.dataset.value) <= rating ? '★' : '☆'; });
    };
    starBtns.push(b);
    starsEl.appendChild(b);
  }
  card.querySelector('#parentEvalSave').onclick = async () => {
    const text = card.querySelector('#parentEvalText').value.trim();
    const status = card.querySelector('#parentEvalStatus');
    if (!text && !rating) { status.textContent = 'اختر النجوم أو اكتب التقييم أولًا.'; return; }
    if (text && !(await guardMessage(text, status))) return;
    try {
      await window.addDoc(window.collection(window.db, 'parent_messages'), {
        studentId: session.studentId || '',
        studentName: session.studentName || '',
        parentName: 'ولي الأمر',
        teacherId: session.teacherId || window.state.user.uid,
        message: (window.__homeworkRatingSessionId === session.id ? 'تقييم ولي الأمر للتمارين المنزلية لجلسة ' : 'تقييم ولي الأمر لجلسة ') + (session.letter || '') + ' (' + (rating ? rating + '/5 نجوم' : 'بدون نجوم') + '): ' + text,
        reply: '', status: 'new', createdAt: new Date().toISOString()
      });
      status.textContent = '✅ تم حفظ تقييم ولي الأمر، ويظهر للمعلم في رسائل أولياء الأمور.';
      card.querySelector('#parentEvalText').value = '';
    } catch (e) { status.textContent = 'تعذر الحفظ، حاول مرة أخرى.'; }
  };
}
const sessionEvalObserver = new MutationObserver(() => injectSessionParentEval());

/* رابط عميق من بريد التمارين: ?homeworkRating=<sessionId> يفتح تقييم الجلسة نفسها بحساب الطالب */
let homeworkRatingLoading = false;
async function injectHomeworkRatingFromLink() {
  const sid = new URLSearchParams(window.location.search).get('homeworkRating');
  if (!sid || homeworkRatingLoading || window.__homeworkRatingSessionId === sid) return;
  if (!window.state?.user?.uid) {
    if (!document.querySelector('#homeworkRatingLoginHint')) {
      const hint = document.createElement('div');
      hint.id = 'homeworkRatingLoginHint';
      hint.style.cssText = 'position:fixed;top:12px;right:12px;left:12px;z-index:99998;background:#FFFBEB;border:2px solid #F59E0B;border-radius:14px;padding:12px;text-align:center;font-weight:bold;color:#92400E;';
      hint.textContent = '⭐ سجّل الدخول بحساب الطالب لتقييم التمارين المنزلية';
      document.body.appendChild(hint);
    }
    return;
  }
  homeworkRatingLoading = true;
  try {
    const snap = await window.getDoc(window.doc(window.db, 'sessions', sid));
    if (!snap.exists()) return;
    const sess = { id: snap.id, ...snap.data() };
    if (sess.studentId && sess.studentId !== window.state.user.uid) return;
    window.__homeworkRatingSessionId = sid;
    document.querySelector('#homeworkRatingLoginHint')?.remove();
    window.state.currentSession = sess;
    sessionEvalDone = false;
    injectSessionParentEval();
    const card = document.querySelector('#sessionParentEval');
    if (card) {
      const h = card.querySelector('h3');
      if (h) h.textContent = '⭐ قيّم أداء طفلك في التمارين المنزلية (جلسة حرف ' + (sess.letter || '') + ')';
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  } catch (e) {} finally { homeworkRatingLoading = false; }
}
const homeworkRatingObserver = new MutationObserver(() => injectHomeworkRatingFromLink());
homeworkRatingObserver.observe(document.body, { childList: true, subtree: true });
injectHomeworkRatingFromLink();

sessionEvalObserver.observe(document.body, { childList: true, subtree: true });

/* تنبيهات الإدارة: محاولات تبادل بيانات التواصل (للمدير العام فقط) */
let adminAlertsDone = false;
function escapeAlertHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
async function injectAdminAlerts() {
  if (adminAlertsDone || window.state?.view !== 'admin-dashboard') return;
  if (window.state?.user?.email !== 'manarat.alnutq@gmail.com') return;
  const anchor = document.querySelector('.summary-dashboard');
  if (!anchor || document.querySelector('#adminAlertsCard')) return;
  adminAlertsDone = true;
  let items = [];
  try {
    const snap = await window.getDocs(window.collection(window.db, 'admin_alerts'));
    snap.forEach(d => items.push({ id: d.id, ...d.data() }));
  } catch (e) { adminAlertsDone = false; return; }
  items.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  // اسم صاحب التنبيه ومدرسته من مستنده العام فقط (بلا بريد/هاتف)
  const names = {};
  await Promise.all([...new Set(items.map(a => a.uid).filter(Boolean))].map(async uid => {
    try {
      const s = await window.getDoc(window.doc(window.db, 'users', uid));
      const u = s.data() || {};
      names[uid] = { fullName: u.fullName || '', schoolName: u.schoolName || '' };
    } catch (e) {}
  }));
  const roleLabel = r => r === 'teacher' ? '👨‍🏫 معلم' : r === 'student' ? '👨‍👩‍👦 ولي أمر/طالب' : escapeAlertHtml(r || 'مستخدم');
  const typeLabel = t => t === 'contact-exchange-attempt' ? 'محاولة تبادل بيانات تواصل (رقم/بريد/رابط)' : escapeAlertHtml(t || 'تنبيه');
  const when = iso => {
    const d = new Date(iso);
    return isNaN(d) ? escapeAlertHtml(iso || '') : d.toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' });
  };
  const card = document.createElement('div');
  card.id = 'adminAlertsCard';
  card.className = 'card';
  const renderCard = () => {
    const newCount = items.filter(a => a.status !== 'handled').length;
    card.style.cssText = newCount
      ? 'border:2px solid #DC2626;background:#FEF2F2;margin:15px 0;'
      : 'border:1px solid #E2E8F0;background:#F8FAFC;margin:15px 0;';
    card.innerHTML = `<button id="adminAlertsToggle" style="width:100%;background:none;border:none;cursor:pointer;text-align:right;font-family:inherit;padding:0;">
        <h3 style="color:${newCount ? '#991B1B' : '#64748B'};margin:0;">🚨 تنبيهات الإدارة ${newCount ? '<span style="background:#DC2626;color:white;border-radius:50px;padding:2px 10px;font-size:13px;">' + newCount + ' جديدة</span>' : '<span style="font-size:13px;font-weight:normal;">لا تنبيهات جديدة</span>'} <span id="adminAlertsArrow" style="font-size:14px;">▾</span></h3>
      </button><div id="adminAlertsBody" style="display:none;margin-top:10px;">` +
      (items.length ? items.map(a => {
        const who = names[a.uid] || {};
        const handled = a.status === 'handled';
        return `<div style="background:white;border:1px solid ${handled ? '#E2E8F0' : '#FECACA'};border-radius:10px;padding:10px;margin-bottom:8px;font-size:13px;${handled ? 'opacity:.65;' : ''}">
          <div><b>${roleLabel(a.role)}</b>${who.fullName ? ': ' + escapeAlertHtml(who.fullName) : ''}${who.schoolName ? ' — ' + escapeAlertHtml(who.schoolName) : ''}</div>
          <div style="margin-top:4px;">${typeLabel(a.type)} — عدد المحاولات: ${Number(a.attempts) || '—'}</div>
          <div style="margin-top:4px;color:#64748B;">🕐 ${when(a.createdAt)}${handled ? ' — ✅ عولج' : ''}</div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            ${handled ? '' : `<button data-handled="${a.id}" class="btn btn-sm" style="background:#059669;color:white;border:none;padding:6px 14px;border-radius:8px;cursor:pointer;">تعليم كمعالَج</button>`}
            <button data-delete-alert="${a.id}" class="btn btn-sm" style="background:white;color:#DC2626;border:1px solid #FECACA;padding:6px 14px;border-radius:8px;cursor:pointer;">حذف</button>
          </div>
        </div>`;
      }).join('') : '<div style="font-size:13px;color:#64748B;">لا تنبيهات.</div>') + '</div>';
    card.querySelector('#adminAlertsToggle').onclick = () => {
      const body = card.querySelector('#adminAlertsBody');
      const open = body.style.display === 'none';
      body.style.display = open ? 'block' : 'none';
      card.querySelector('#adminAlertsArrow').textContent = open ? '▴' : '▾';
    };
    card.querySelectorAll('[data-handled]').forEach(btn => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          await window.updateDoc(window.doc(window.db, 'admin_alerts', btn.dataset.handled),
            { status: 'handled', handledAt: new Date().toISOString() });
          const a = items.find(x => x.id === btn.dataset.handled);
          if (a) a.status = 'handled';
          const wasOpen = card.querySelector('#adminAlertsBody').style.display !== 'none';
          renderCard();
          if (wasOpen) { card.querySelector('#adminAlertsBody').style.display = 'block'; card.querySelector('#adminAlertsArrow').textContent = '▴'; }
        } catch (e) { btn.disabled = false; btn.textContent = 'تعذر الحفظ'; }
      };
    });
    card.querySelectorAll('[data-delete-alert]').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('حذف هذا التنبيه نهائيًا؟')) return;
        btn.disabled = true;
        try {
          await window.deleteDoc(window.doc(window.db, 'admin_alerts', btn.dataset.deleteAlert));
          items = items.filter(x => x.id !== btn.dataset.deleteAlert);
          const wasOpen = card.querySelector('#adminAlertsBody').style.display !== 'none';
          renderCard();
          if (wasOpen) { card.querySelector('#adminAlertsBody').style.display = 'block'; card.querySelector('#adminAlertsArrow').textContent = '▴'; }
        } catch (e) { btn.disabled = false; btn.textContent = 'تعذر الحذف'; }
      };
    });
  };
  renderCard();
  anchor.after(card);
}
const adminAlertsObserver = new MutationObserver(() => injectAdminAlerts());
adminAlertsObserver.observe(document.body, { childList: true, subtree: true });
