/* ========================================
   منارة النطق - ميزات الذكاء الاصطناعي
   v21.0 — النسخة الأصلية الكاملة (بدون حذف)
   ======================================== */

console.log('🚀 Starting ai-features.js v21.0...');

const WORKER_BASE = 'https://manarat-api-v3.rslani999.workers.dev';
const VERCEL_API_BASE = 'https://manarat-alnutq.vercel.app';

/* ========================================
   🛠️ الدوال المساعدة
   ======================================== */
function safeToast(msg) {
  if (typeof window.showToast === 'function') window.showToast(msg);
}

function safeRender() {
  if (typeof window.render === 'function') window.render();
}

function getLetterTitle(letter) {
  return window.letterTitleMap?.[letter] || '';
}

function getSessionTypes() {
  return window.SESSION_TYPES || [];
}

function getStudentInfo() {
  const st = window.state?.currentStudent || {};
  return {
    fullName: st.fullName || 'الطالب',
    parentName: st.parentName || 'ولي الأمر',
    parentEmail: st.parentEmail || '',
    parentPhone: st.parentPhone || ''
  };
}

async function getTeacherInfo() {
  const role = window.state?.role || 'teacher';
  const roleLabel = role === 'admin' ? 'مدير المدرسة' : 'معلم تدريبات النطق';
  const user = window.state?.user || {};
  return { fullName: user.displayName || user.email || 'المعلم', roleLabel, schoolName: '' };
}

async function buildParentMessage(sessionData, content, contentType) {
  const student = getStudentInfo();
  const teacher = await getTeacherInfo();
  const sessionTypes = getSessionTypes();
  const typeInfo = sessionTypes.find(t => t.id === sessionData.sessionType) || { name: 'جلسة' };
  const date = sessionData.date || new Date().toISOString().split('T')[0];

  const header = `السلام عليكم ولي أمر ${student.fullName}\n\n📋 تقرير جلسة نطق\n━━━━━━━━━━━━━━━━━━━━\n👤 الطالب: ${student.fullName}\n🔤 الحرف المستهدف: (${sessionData.letter || 'ثروة لغوية'})\n📚 نوع الجلسة: ${typeInfo.name}\n📅 التاريخ: ${date}\n\n🎯 الهدف:\n${sessionData.goal || 'تدريب نطق'}\n\n📊 التقييم: ${sessionData.evaluation || 'غير مقيم'}\n📈 نسبة النجاح: ${sessionData.successRate || 0}%\n`;
  const body = `\n${content}\n`;
  const footer = `━━━━━━━━━━━━━━━━━━━━\n🌹 نرجو متابعة التدريب المنزلي بانتظام\nأ/ ${teacher.fullName} - ${teacher.roleLabel}`;

  return `${header}${body}${footer}`;
}

/* ========================================
   📖 Firebase & Images
   ======================================== */
async function getLetterData(letter) {
  try {
    const fbDb = window.db, fbDoc = window.doc, fbGetDoc = window.getDoc;
    if (!fbDb || !fbDoc || !fbGetDoc) return window.LETTER_DATABASE?.[letter] || null;
    const snap = await fbGetDoc(fbDoc(fbDb, "letters_data", letter));
    if (snap.exists()) return snap.data();
    return window.LETTER_DATABASE?.[letter] || null;
  } catch (e) { return window.LETTER_DATABASE?.[letter] || null; }
}

async function saveLetterData(letter, data) {
  const fbDb = window.db, fbDoc = window.doc, fbSetDoc = window.setDoc;
  if (!fbDb || !fbDoc || !fbSetDoc) throw new Error('Firebase غير جاهز');
  await fbSetDoc(fbDoc(fbDb, "letters_data", letter), data);
  return true;
}

async function generateWordImage(word) {
  const response = await fetch(`${VERCEL_API_BASE}/api/ai-image`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ word: word })
  });
  const data = await response.json();
  if (!data.success || !data.image) throw new Error(data.message || 'لم يتم توليد صورة');
  return data.image;
}

async function getCachedImage(word) {
  try {
    const fbDb = window.db, fbDoc = window.doc, fbGetDoc = window.getDoc;
    if (!fbDb || !fbDoc || !fbGetDoc) return null;
    const snap = await fbGetDoc(fbDoc(fbDb, "images_cache", encodeURIComponent(word)));
    return snap.exists() ? snap.data().imageUrl : null;
  } catch (e) { return null; }
}

async function saveImageToCache(word, imageData) {
  try {
    const fbDb = window.db, fbDoc = window.doc, fbSetDoc = window.setDoc;
    if (!fbDb || !fbDoc || !fbSetDoc) return false;
    await fbSetDoc(fbDoc(fbDb, "images_cache", encodeURIComponent(word)), { word, imageUrl: imageData, createdAt: new Date().toISOString() });
    return true;
  } catch (e) { return false; }
}

async function getOrGenerateImage(word) {
  const cached = await getCachedImage(word);
  if (cached) return { image: cached, fromCache: true };
  const newImage = await generateWordImage(word);
  saveImageToCache(word, newImage).catch(() => {});
  return { image: newImage, fromCache: false };
}

function showImageModal(imageUrl, word) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px;';
  modal.innerHTML = `
    <div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.4);">
      <h3 style="margin:0 0 16px 0;color:#7C3AED;">🖼️ صورة كلمة: ${word}</h3>
      <img src="${imageUrl}" style="max-width:100%;border-radius:12px;">
      <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
        <button id="dlImg" style="border-radius:50px;padding:10px 24px;background:#7C3AED;color:white;border:none;font-weight:bold;">تنزيل</button>
        <button id="clImg" style="border-radius:50px;padding:10px 24px;background:#F0F0F0;border:none;font-weight:bold;">إغلاق</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.querySelector('#clImg').onclick = () => modal.remove();
  modal.querySelector('#dlImg').onclick = () => {
    const a = document.createElement('a'); a.href = imageUrl; a.download = `${word}.png`; a.click();
  };
}

function createImageButton(word) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #7C3AED, #A855F7);color:white;border:none;border-radius:20px;padding:6px 14px;font-weight:bold;cursor:pointer;font-size:12px;';
  btn.innerHTML = `🖼️ صورة`;
  btn.onclick = async (e) => {
    e.stopPropagation();
    btn.disabled = true; btn.innerHTML = '⏳...';
    try {
      const res = await getOrGenerateImage(word);
      showImageModal(res.image, word);
    } catch (e) { safeToast('❌ ' + e.message); }
    btn.disabled = false; btn.innerHTML = `🖼️ صورة`;
  };
  return btn;
}

/* ========================================
   📚 توليد الحروف (إصلاح)
   ======================================== */
async function generateLetterContent(letter, letterTitle) {
  const response = await fetch(`${WORKER_BASE}/api/ai-letter`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ letter, letterTitle })
  });
  const data = await response.json();
  if (!data.success || !data.data) throw new Error('لم يتم توليد المحتوى');
  return data.data;
}

function showGenerateLetterConfirmModal(letter) {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px;';
    modal.innerHTML = `
      <div style="background:white;padding:30px;border-radius:20px;max-width:500px;width:100%;text-align:center;">
        <h2 style="color:#7C3AED;">توليد محتوى حرف (${letter})</h2>
        <p style="color:#555;">سيتم توليد: مخرج الحرف + 4 حركات + 9 كلمات + 3 جمل</p>
        <div style="display:flex;gap:10px;justify-content:center;margin-top:20px;">
          <button id="confirmGenBtn" class="btn btn-primary">🚀 توليد الآن</button>
          <button id="cancelGenBtn" class="btn btn-soft">إلغاء</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const close = (res) => { modal.remove(); resolve(res); };
    modal.querySelector('#confirmGenBtn').onclick = () => close(true);
    modal.querySelector('#cancelGenBtn').onclick = () => close(false);
  });
}

function showLetterSuccessModal(letter) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px;';
  modal.innerHTML = `
    <div style="background:white;padding:30px;border-radius:20px;text-align:center;">
      <div style="font-size:60px;">🎉</div>
      <h2 style="color:#16A34A;">تم بنجاح!</h2>
      <p>تم توليد وحفظ بيانات حرف (${letter})</p>
      <button id="reloadPageBtn" class="btn btn-primary">🔄 تحديث الجلسة</button>
    </div>
  `;
  document.body.appendChild(modal);
  modal.querySelector('#reloadPageBtn').onclick = () => { modal.remove(); safeRender(); };
}

function createGenerateLetterButton(letter, onSuccess) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #A855F7, #7C3AED);color:white;border:none;border-radius:50px;padding:12px 28px;font-weight:bold;cursor:pointer;font-size:14px;';
  btn.innerHTML = `📚 توليد محتوى حرف (${letter}) بالذكاء الاصطناعي`;

  btn.onclick = async () => {
    try {
      const confirmed = await showGenerateLetterConfirmModal(letter);
      if (!confirmed) return;
      btn.disabled = true; btn.innerHTML = '⏳ جاري التوليد...';
      
      const data = await generateLetterContent(letter, getLetterTitle(letter));
      btn.innerHTML = '⏳ جاري الحفظ...';
      await saveLetterData(letter, data);
      
      showLetterSuccessModal(letter);
      safeToast(`✅ تم توليد وحفظ محتوى حرف (${letter})`);
      if (typeof onSuccess === 'function') onSuccess(data);
    } catch (error) {
      console.error('❌ فشل:', error);
      btn.disabled = false; btn.innerHTML = `📚 إعادة محاولة توليد حرف (${letter})`;
      safeToast('❌ فشل التوليد: ' + error.message);
    }
  };
  return btn;
}

/* ========================================
   🤖 التوصيات، التمارين، القصص، التحليل، الخطة
   ======================================== */
async function callAI(prompt, type) {
  const res = await fetch(`${WORKER_BASE}/api/ai`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, type, role: 'teacher' })
  });
  const data = await res.json();
  if (!data.ok || !data.recommendation) throw new Error('لم يتم استلام رد');
  return typeof data.recommendation === 'string' ? data.recommendation : data.recommendation.response;
}

function createAIButton(sessionData, studentData) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #7C3AED, #4F46E5);color:white;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;';
  btn.innerHTML = '🤖 توصيات ذكية (AI)';
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '⏳ جاري التحليل...';
    try {
      const prompt = `توصيات لجلسة الطالب ${studentData.fullName} لحرف ${sessionData.letter}`;
      const rec = await callAI(prompt, 'session-recommendations');
      const msg = await buildParentMessage(sessionData, rec, 'recommendations');
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
      modal.innerHTML = `<div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;"><h3>🤖 التوصيات</h3><textarea rows="10" style="width:100%;margin:10px 0;">${msg}</textarea><button onclick="this.parentElement.parentElement.remove()" class="btn btn-primary">إغلاق</button></div>`;
      document.body.appendChild(modal);
    } catch (e) { safeToast('❌ ' + e.message); }
    btn.disabled = false; btn.innerHTML = '🤖 توصيات ذكية (AI)';
  };
  return btn;
}

function createHomeworkButton(sessionData, studentData) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #F97316, #EA580C);color:white;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;';
  btn.innerHTML = '📝 تمارين منزلية (AI)';
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '⏳...';
    try {
      const prompt = `تمارين منزلية لحرف ${sessionData.letter}`;
      const hw = await callAI(prompt, 'homework');
      const msg = await buildParentMessage(sessionData, hw, 'homework');
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
      modal.innerHTML = `<div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;"><h3>📝 التمارين</h3><textarea rows="10" style="width:100%;margin:10px 0;">${msg}</textarea><button onclick="this.parentElement.parentElement.remove()" class="btn btn-primary">إغلاق</button></div>`;
      document.body.appendChild(modal);
    } catch (e) { safeToast('❌ ' + e.message); }
    btn.disabled = false; btn.innerHTML = '📝 تمارين منزلية (AI)';
  };
  return btn;
}

function createShortStoryButton(sessionData, studentData) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #EC4899, #DB2777);color:white;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;';
  btn.innerHTML = '📖 قصة قصيرة (AI)';
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '⏳...';
    try {
      const prompt = `قصة قصيرة لحرف ${sessionData.letter}`;
      const story = await callAI(prompt, 'short-story');
      const msg = await buildParentMessage(sessionData, story, 'story');
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
      modal.innerHTML = `<div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;"><h3>📖 القصة</h3><textarea rows="10" style="width:100%;margin:10px 0;">${msg}</textarea><button onclick="this.parentElement.parentElement.remove()" class="btn btn-primary">إغلاق</button></div>`;
      document.body.appendChild(modal);
    } catch (e) { safeToast('❌ ' + e.message); }
    btn.disabled = false; btn.innerHTML = '📖 قصة قصيرة (AI)';
  };
  return btn;
}

function createProgressAnalysisButton(studentData) {
  const btn = document.createElement('button');
  btn.innerHTML = '📊 تحليل التقدم (AI)';
  btn.onclick = async () => {
    try {
      const analysis = await callAI(`تحليل تقدم ${studentData.fullName}`, 'progress-analysis');
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
      modal.innerHTML = `<div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;"><h3>📊 التحليل</h3><textarea rows="10" style="width:100%;margin:10px 0;">${analysis}</textarea><button onclick="this.parentElement.parentElement.remove()" class="btn btn-primary">إغلاق</button></div>`;
      document.body.appendChild(modal);
    } catch (e) { safeToast('❌ ' + e.message); }
  };
  return btn;
}

function createCustomPlanButton(studentData) {
  const btn = document.createElement('button');
  btn.innerHTML = '🎯 خطة مخصصة (AI)';
  btn.onclick = async () => {
    try {
      const plan = await callAI(`خطة مخصصة لـ ${studentData.fullName}`, 'custom-plan');
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
      modal.innerHTML = `<div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;"><h3>🎯 الخطة</h3><textarea rows="10" style="width:100%;margin:10px 0;">${plan}</textarea><button onclick="this.parentElement.parentElement.remove()" class="btn btn-primary">إغلاق</button></div>`;
      document.body.appendChild(modal);
    } catch (e) { safeToast('❌ ' + e.message); }
  };
  return btn;
}

/* ========================================
   🌐 التصدير
   ======================================== */
window.callAI = callAI;
window.getLetterData = getLetterData;
window.saveLetterData = saveLetterData;
window.generateWordImage = generateWordImage;
window.getOrGenerateImage = getOrGenerateImage;
window.createImageButton = createImageButton;
window.generateLetterContent = generateLetterContent;
window.createGenerateLetterButton = createGenerateLetterButton;
window.createAIButton = createAIButton;
window.createHomeworkButton = createHomeworkButton;
window.createShortStoryButton = createShortStoryButton;
window.createProgressAnalysisButton = createProgressAnalysisButton;
window.createCustomPlanButton = createCustomPlanButton;
window.buildParentMessage = buildParentMessage;
window.safeToast = safeToast;

console.log('✅ AI Features loaded — v21.0 (Original & Complete)');
