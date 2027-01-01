/* ========================================
   منارة النطق - ميزات الذكاء الاصطناعي
   v26.0 — النسخة النهائية المستقرة (الجزء 1)
   ======================================== */

window.addEventListener('unhandledrejection', event => {
  if (event.reason && event.reason.name === 'AbortError') {
    event.preventDefault();
    console.warn('⚠️ تم إلغاء طلب غير مكتمل (AbortError) - تم تجاهله بنجاح.');
  }
});

const WORKER_BASE = 'https://manarat-api-v3.rslani999.workers.dev';
const VERCEL_API_BASE = 'https://manarat-alnutq.vercel.app';

function safeToast(msg) {
  if (typeof window.showToast === 'function') window.showToast(msg);
  else console.log('TOAST:', msg);
}

function safeRender() {
  if (typeof window.render === 'function') window.render();
  else console.warn('⚠️ render() غير متوفرة في window');
}

function safeNotify(msg, type = 'info') {
  if (typeof window.showNotification === 'function') window.showNotification(msg, type);
}

function getLetterTitle(letter) {
  return window.letterTitleMap?.[letter] || '';
}

function getSessionTypes() {
  return window.SESSION_TYPES || [
    { id: 1, name: 'الحرف مجرداً', icon: '🔊' },
    { id: 2, name: 'الحرف مع الحركات', icon: '📖' },
    { id: 3, name: 'الحرف في كلمات', icon: '📝' },
    { id: 4, name: 'الحرف في جمل', icon: '✍️' }
  ];
}

/* ========================================
   👤 بيانات المعلم والطالب والجلسة
   ======================================== */
async function getTeacherInfo() {
  const role = window.state?.role || 'teacher';
  const roleLabel = role === 'admin' ? 'مدير المدرسة' : 'معلم تدريبات النطق';
  const user = window.state?.user || {};
  const email = user.email || '';

  let fullName = 'المعلم';
  let schoolName = '';

  try {
    const fbDb = window.db, fbDoc = window.doc, fbGetDoc = window.getDoc;
    if (fbDb && fbDoc && fbGetDoc && user.uid) {
      const ref = fbDoc(fbDb, "users", user.uid);
      const snap = await fbGetDoc(ref);
      if (snap.exists()) {
        const data = snap.data();
        fullName = data.fullName || email || 'المعلم';
        schoolName = data.schoolName || '';
      }
    }
  } catch (e) {
    fullName = user.displayName || email || 'المعلم';
  }
  return { fullName, roleLabel, schoolName };
}

function getStudentInfo() {
  const st = window.state?.currentStudent || {};
  return {
    id: st.id || '',
    fullName: st.fullName || 'الطالب',
    parentName: st.parentName || 'ولي الأمر',
    parentEmail: st.parentEmail || '',
    parentPhone: st.parentPhone || ''
  };
}

/* إرسال بريد لولي الأمر من داخل المنصة دون كشف بريده للمعلم */
async function sendParentEmailViaPlatform(student, sessionData, kind, message, btn) {
  if (!student.id) { safeToast('⚠️ لا معرف للطالب'); return; }
  const old = btn.innerHTML;
  btn.disabled = true; btn.innerHTML = '⏳ جاري الإرسال...';
  try {
    const token = await window.auth.currentUser.getIdToken();
    const res = await fetch(window.location.origin + '/api/homework-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ studentId: student.id, studentName: student.fullName, letter: sessionData.letter, kind, message })
    });
    const data = await res.json().catch(() => ({}));
    safeToast(data.success ? '✅ ' + data.message : '⚠️ ' + (data.message || 'تعذر الإرسال'));
  } catch (e) { safeToast('⚠️ تعذر الإرسال، حاول مرة أخرى'); }
  btn.disabled = false; btn.innerHTML = old;
}

function getSessionDetails(sessionData) {
  const sessionTypes = getSessionTypes();
  const typeInfo = sessionTypes.find(t => t.id === sessionData.sessionType) || sessionTypes[0];
  const evalLabels = {
    'passed': '✅ اجتاز', 'trained': '🔄 اجتاز بعد تدريب', 'need': '⚠️ يحتاج تدريب',
    'unclear': '❌ غير واضح', 'none': '⏳ قيد التقييم'
  };
  return {
    student: sessionData.studentName || 'الطالب',
    letter: sessionData.letter || '',
    typeName: typeInfo.name,
    date: sessionData.date || new Date().toISOString().split('T')[0],
    duration: sessionData.duration || '15 دقيقة',
    goal: sessionData.goal || 'تدريب نطق الحرف',
    evaluation: evalLabels[sessionData.evaluation] || '⏳ قيد التقييم',
    successRate: sessionData.successRate || 0
  };
}

async function buildParentMessage(sessionData, content, contentType) {
  const student = getStudentInfo();
  const teacher = await getTeacherInfo();
  const details = getSessionDetails(sessionData);

  const header = `السلام عليكم ولي أمر ${student.fullName}\n\n📋 تقرير جلسة نطق\n━━━━━━━━━━━━━━━━━━━━\n👤 الطالب: ${details.student}\n🔤 الحرف المستهدف: (${details.letter})\n📚 نوع الجلسة: ${details.typeName}\n📅 التاريخ: ${details.date}\n⏱️ المدة: ${details.duration}\n\n🎯 الهدف:\n${details.goal}\n\n📊 التقييم: ${details.evaluation}\n📈 نسبة النجاح: ${details.successRate}%\n`;
  const body = `\n${content}\n`;
  const schoolLine = teacher.schoolName ? ` - ${teacher.schoolName}` : '';
  const footer = `━━━━━━━━━━━━━━━━━━━━\n🌹 نرجو متابعة التدريب المنزلي بانتظام\nأ/ ${teacher.fullName} - ${teacher.roleLabel}${schoolLine}`;

  return `${header}${body}${footer}`;
}

/* ========================================
   📖 Firebase — بيانات الحروف (الإصلاح الجذري)
   ======================================== */
async function getLetterData(letter) {
  try {
    const fbDb = window.db, fbDoc = window.doc, fbGetDoc = window.getDoc;
    if (!fbDb || !fbDoc || !fbGetDoc) return window.LETTER_DATABASE?.[letter] || null;
    
    const ref = fbDoc(fbDb, "letters_data", letter);
    const snap = await fbGetDoc(ref);
    
    if (snap.exists()) {
      const data = snap.data();
      // ✅ الإصلاح: التحقق من أن الكلمات ليست فارغة
      const hasWords = data.words && (
        (data.words.start && data.words.start.length > 0) || 
        (data.words.middle && data.words.middle.length > 0) || 
        (data.words.end && data.words.end.length > 0)
      );
      
      if (hasWords) return data;
      
      console.warn(`⚠️ بيانات حرف (${letter}) موجودة ولكن الكلمات فارغة. سيتم استخدام البيانات الافتراضية.`);
      return window.LETTER_DATABASE?.[letter] || null;
    }
    return window.LETTER_DATABASE?.[letter] || null;
  } catch (e) { 
    return window.LETTER_DATABASE?.[letter] || null; 
  }
}

async function saveLetterData(letter, data) {
  try {
    const fbDb = window.db, fbDoc = window.doc, fbSetDoc = window.setDoc;
    if (!fbDb || !fbDoc || !fbSetDoc) throw new Error('Firebase غير جاهز');
    
    // ✅ التحقق قبل الحفظ
    const hasWords = data.words && (
      (data.words.start && data.words.start.length > 0) || 
      (data.words.middle && data.words.middle.length > 0) || 
      (data.words.end && data.words.end.length > 0)
    );
    
    if (!hasWords) {
      console.warn('⚠️ محاولة حفظ بيانات فارغة، سيتم رفضها.');
      throw new Error('لم يتم توليد كلمات صالحة. يرجى المحاولة مرة أخرى.');
    }

    await fbSetDoc(fbDoc(fbDb, "letters_data", letter), data);
    return true;
  } catch (e) { 
    throw e; 
  }
}/* ========================================
   🎨 توليد الصور
   ======================================== */
async function generateWordImageResult(word) {
  if (!word) throw new Error('الكلمة مطلوبة');
  const token = window.auth?.currentUser ? await window.auth.currentUser.getIdToken() : null;
  if (!token) throw new Error('توليد الصور للمسجلين فقط، سجل الدخول أولًا');
  const response = await fetch(`${VERCEL_API_BASE}/api/ai-image`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ word: word })
  });
  const data = await response.json();
  if (!data.success || !data.image) throw new Error(data.message || 'لم يتم توليد صورة');
  return data;
}

async function generateWordImage(word) {
  const data = await generateWordImageResult(word);
  return data.image;
}

function isSavedR2ImageUrl(url) {
  return typeof url === 'string' && url.startsWith('https://') && url.includes('.r2.dev/') && url.length < 2000;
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
  // الكاش للروابط المحفوظة في R2 فقط؛ لا Base64 ولا روابط مؤقتة.
  if (!isSavedR2ImageUrl(imageData)) return false;
  try {
    const fbDb = window.db, fbDoc = window.doc, fbSetDoc = window.setDoc;
    if (!fbDb || !fbDoc || !fbSetDoc) return false;
    await fbSetDoc(
      fbDoc(fbDb, "images_cache", encodeURIComponent(word)),
      { word, imageUrl: imageData, createdAt: new Date().toISOString() },
      { merge: true }
    );
    return true;
  } catch (e) { return false; }
}

async function getOrGenerateImage(word) {
  const cached = await getCachedImage(word);
  if (cached) return { image: cached, fromCache: true, saved: true };
  const data = await generateWordImageResult(word);
  if (data.saved && isSavedR2ImageUrl(data.image)) {
    const cachedNow = await saveImageToCache(word, data.image);
    if (!cachedNow) safeToast('⚠️ الصورة محفوظة في R2، لكن تعذر ربطها بكاش الموقع');
    return { image: data.image, fromCache: false, saved: true, cached: cachedNow, source: data.source };
  }
  safeToast('⚠️ ' + (data.message || 'تولدت الصورة لكن لم تُحفظ في الموقع'));
  return { image: data.image, fromCache: false, saved: false, cached: false, source: data.source };
}

function showImageModal(imageUrl, word) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px;';
  modal.innerHTML = `
    <div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.4);">
      <h3 style="margin:0 0 16px 0;color:#7C3AED;">🖼️ صورة كلمة: ${word}</h3>
      <img src="${imageUrl}" style="max-width:100%;border-radius:12px;">
      <div style="display:flex;gap:10px;justify-content:center;margin-top:16px;">
        <button id="dlImg" style="border-radius:50px;padding:10px 24px;background:#7C3AED;color:white;border:none;font-weight:bold;cursor:pointer;">تنزيل</button>
        <button id="clImg" style="border-radius:50px;padding:10px 24px;background:#F0F0F0;border:none;font-weight:bold;cursor:pointer;">إغلاق</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  modal.querySelector('#clImg').onclick = () => modal.remove();
  modal.querySelector('#dlImg').onclick = () => {
    const a = document.createElement('a'); a.href = imageUrl; a.download = `${word}.png`; a.click();
  };
}

function stripHarakat(text) {
  return String(text || '').replace(/[\u064B-\u0652]/g, '');
}

const LIBRARY_CARD_LETTERS = {"باب": "ب", "بيت": "ب", "بقرة": "ب", "جبل": "ب", "حبل": "ب", "سبورة": "ب", "عنب": "ب", "كلب": "ب", "حليب": "ب", "ماء": "م", "مدرسة": "م", "موز": "م", "سمكة": "م", "قمر": "م", "شمس": "م", "قلم": "م", "علم": "م", "حلم": "م", "وردة": "و", "ولد": "و", "وجه": "و", "حوض": "و", "لون": "و", "دلو": "و", "هو": "و", "ذو": "و", "فيل": "ف", "فراشة": "ف", "فم": "ف", "عصفور": "ف", "دفتر": "ف", "سفينة": "ف", "خروف": "ف", "رغيف": "ف", "ظرف": "ف", "تاج": "ت", "تفاح": "ت", "تمر": "ت", "كتاب": "ت", "مفتاح": "ت", "ستارة": "ت", "بنت": "ت", "زيت": "ت", "ثعلب": "ث", "ثوب": "ث", "ثمرة": "ث", "أثاث": "ث", "مثلجات": "ث", "كثيب": "ث", "مثلث": "ث", "ثلث": "ث", "حرث": "ث", "دجاجة": "د", "دب": "د", "حديقة": "د", "يدي": "د", "قرد": "د", "يد": "د", "برد": "د", "ذئب": "ذ", "ذرة": "ذ", "ذيل": "ذ", "أذن": "ذ", "حذاء": "ذ", "بذرة": "ذ", "لذيذ": "ذ", "أستاذ": "ذ", "تلميذ": "ذ", "رمان": "ر", "رجل": "ر", "ريشة": "ر", "برتقال": "ر", "كرسي": "ر", "مطر": "ر", "بحر": "ر", "زرافة": "ز", "زهرة": "ز", "زيتون": "ز", "أزرق": "ز", "جزرة": "ز", "موزة": "ز", "أرز": "ز", "خبز": "ز", "سلة": "س", "ساعة": "س", "أسد": "س", "مسجد": "س", "عسل": "س", "رأس": "س", "حارس": "س", "شجرة": "ش", "شمعة": "ش", "عشرة": "ش", "مشط": "ش", "عش": "ش", "فراش": "ش", "ريش": "ش", "صقر": "ص", "صورة": "ص", "صندوق": "ص", "أصفر": "ص", "مصباح": "ص", "مقص": "ص", "قميص": "ص", "فحص": "ص", "ضفدع": "ض", "ضرس": "ض", "ضحك": "ض", "أخضر": "ض", "بيضة": "ض", "رضيع": "ض", "أبيض": "ض", "مريض": "ض", "بيض": "ض", "طائرة": "ط", "طفل": "ط", "طاولة": "ط", "بطيخ": "ط", "قطار": "ط", "قط": "ط", "خيط": "ط", "نشاط": "ط", "ظبي": "ظ", "ظهر": "ظ", "نظارة": "ظ", "عظمة": "ظ", "محفظة": "ظ", "حفظ": "ظ", "لفظ": "ظ", "حظ": "ظ", "ليمون": "ل", "لعبة": "ل", "ليل": "ل", "قلب": "ل", "هلال": "ل", "نجمة": "ن", "نحلة": "ن", "نهر": "ن", "أرنب": "ن", "قنفذ": "ن", "عين": "ن", "جمل": "ج", "جزر": "ج", "عجلة": "ج", "برج": "ج", "ثلج": "ج", "دجاج": "ج", "مكتب": "ك", "سكر": "ك", "سمك": "ك", "ديك": "ك", "ملك": "ك", "قطة": "ق", "ورق": "ق", "طبق": "ق", "سوق": "ق", "ياسمين": "ي", "يوم": "ي", "سيارة": "ي", "جدي": "ي", "أمي": "ي", "فأر": "أ", "كأس": "أ", "سماء": "أ", "هواء": "أ", "هاتف": "ه", "هدية": "ه", "سهل": "ه", "مياه": "ه", "تنبيه": "ه", "أصبع": "ع", "مربع": "ع", "شارع": "ع", "حصان": "ح", "لحم": "ح", "ملح": "ح", "خيمة": "خ", "نخلة": "خ", "مخدة": "خ", "فرخ": "خ", "شيخ": "خ", "غيمة": "غ", "غزال": "غ", "غرفة": "غ", "ببغاء": "غ", "صغير": "غ", "أغنية": "غ", "دماغ": "غ", "فراغ": "غ", "صمغ": "غ"};

const VOCAB_CARD_CATEGORIES = {"أب": "الأسرة", "أم": "الأسرة", "أخ": "الأسرة", "أخت": "الأسرة", "جد": "الأسرة", "جدة": "الأسرة", "ابن": "الأسرة", "ابنة": "الأسرة", "عم": "الأسرة", "عمة": "الأسرة", "خال": "الأسرة", "خالة": "الأسرة", "حفيد": "الأسرة", "حفيدة": "الأسرة", "رضيع": "الأسرة", "زوج": "الأسرة", "زوجة": "الأسرة", "صديق": "الأسرة", "توأم": "الأسرة", "جار": "الأسرة", "معلم": "المهن", "طالب": "المدرسة", "فصل": "المدرسة", "كتاب": "المدرسة", "دفتر": "المدرسة", "قلم": "المدرسة", "سبورة": "المدرسة", "مقلمة": "المدرسة", "حقيبة": "المدرسة", "فسحة": "المدرسة", "مدير": "المدرسة", "مكتب": "المدرسة", "كرسي": "المدرسة", "حاسوب": "المدرسة", "مكتبة": "المدرسة", "نشاط": "المدرسة", "اختبار": "المدرسة", "جرس": "المدرسة", "مقصف": "المدرسة", "طابور": "المدرسة", "مجلس": "المنزل", "دكة": "المنزل", "مسبح": "المنزل", "فناء": "المنزل", "فرن": "المنزل", "قدر": "المنزل", "دلة": "المنزل", "فنجان": "المنزل", "مبخرة": "المنزل", "سجادة": "المنزل", "ستارة": "المنزل", "وسادة": "المنزل", "مرآة": "المنزل", "خزانة": "المنزل", "نجفة": "المنزل", "مغسلة": "المنزل", "سطح": "المنزل", "ملحق": "المنزل", "قبو": "المنزل", "ممر": "المنزل", "تمر": "السوبرماركت", "لبن": "السوبرماركت", "خبز": "السوبرماركت", "لحم": "السوبرماركت", "أرز": "السوبرماركت", "خضار": "السوبرماركت", "فاكهة": "السوبرماركت", "زيت": "السوبرماركت", "بهار": "السوبرماركت", "عسل": "السوبرماركت", "سمن": "السوبرماركت", "مكسرات": "السوبرماركت", "شاي": "السوبرماركت", "قهوة": "السوبرماركت", "عصير": "السوبرماركت", "جبن": "السوبرماركت", "معلب": "السوبرماركت", "بيض": "السوبرماركت", "دقيق": "السوبرماركت", "سكر": "السوبرماركت", "كبسة": "الأطعمة", "جريش": "الأطعمة", "مرقوق": "الأطعمة", "حنيذ": "الأطعمة", "مقلوبة": "الأطعمة", "هريس": "الأطعمة", "سليق": "الأطعمة", "مقلقل": "الأطعمة", "سمك": "الأطعمة", "دجاج": "الأطعمة", "تونة": "الأطعمة", "فطيرة": "الأطعمة", "بيتزا": "الأطعمة", "شوربة": "الأطعمة", "سلطة": "الأطعمة", "ساندويتش": "الأطعمة", "مطازيز": "الأطعمة", "قرصان": "الأطعمة", "مثلوثة": "الأطعمة", "عصيدة": "الأطعمة", "ثوب": "الملابس", "شماغ": "الملابس", "طاقية": "الملابس", "عقال": "الملابس", "فروة": "الملابس", "بشت": "الملابس", "عباية": "الملابس", "طرحة": "الملابس", "نقاب": "الملابس", "خمار": "الملابس", "جورب": "الملابس", "حذاء": "الملابس", "دقلة": "الملابس", "سديرية": "الملابس", "فانيلة": "الملابس", "سروال": "الملابس", "فستان": "الملابس", "تنورة": "الملابس", "قميص": "الملابس", "معطف": "الملابس", "جمل": "الحيوانات", "صقر": "الحيوانات", "خروف": "الحيوانات", "ماعز": "الحيوانات", "ضب": "الحيوانات", "ذئب": "الحيوانات", "ثعلب": "الحيوانات", "صرد": "الحيوانات", "مها": "الحيوانات", "أرنب": "الحيوانات", "قط": "الحيوانات", "كلب": "الحيوانات", "حمار": "الحيوانات", "حصان": "الحيوانات", "غزال": "الحيوانات", "فراشة": "الحيوانات", "سلحفاة": "الحيوانات", "بطة": "الحيوانات", "حمامة": "الحيوانات", "نعامة": "الحيوانات", "سيارة": "وسائل النقل", "شاحنة": "وسائل النقل", "حافلة": "وسائل النقل", "دراجة": "وسائل النقل", "طائرة": "وسائل النقل", "قطار": "وسائل النقل", "سفينة": "وسائل النقل", "قارب": "وسائل النقل", "هليكوبتر": "وسائل النقل", "تريلا": "وسائل النقل", "دباب": "وسائل النقل", "مترو": "وسائل النقل", "تاكسي": "وسائل النقل", "بيكب": "وسائل النقل", "شاص": "وسائل النقل", "جيب": "وسائل النقل", "فان": "وسائل النقل", "عربة": "وسائل النقل", "سكوتر": "وسائل النقل", "يخت": "وسائل النقل", "فرح": "المشاعر", "حزن": "المشاعر", "خوف": "المشاعر", "دهشة": "المشاعر", "غضب": "المشاعر", "قلق": "المشاعر", "حب": "المشاعر", "هدوء": "المشاعر", "حيرة": "المشاعر", "فخر": "المشاعر", "خجل": "المشاعر", "ملل": "المشاعر", "راحة": "المشاعر", "حماس": "المشاعر", "نعاس": "المشاعر", "حنين": "المشاعر", "أمل": "المشاعر", "صبر": "المشاعر", "ندم": "المشاعر", "مفاجأة": "المشاعر", "طبيب": "المهن", "مهندس": "المهن", "طيار": "المهن", "شرطي": "المهن", "جندي": "المهن", "إمام": "المهن", "مؤذن": "المهن", "محامي": "المهن", "محاسب": "المهن", "طباخ": "المهن", "خباز": "المهن", "نجار": "المهن", "حداد": "المهن", "سباك": "المهن", "كهربائي": "المهن", "مزارع": "المهن", "خياط": "المهن", "بائع": "المهن", "حارس": "المهن", "شمس": "الطقس", "غيم": "الطقس", "مطر": "الطقس", "رياح": "الطقس", "عاصفة": "الطقس", "ضباب": "الطقس", "برد": "الطقس", "ثلج": "الطقس", "حرارة": "الطقس", "رطوبة": "الطقس", "جو": "الطقس", "سماء": "الطقس", "صيف": "الطقس", "شتاء": "الطقس", "ربيع": "الطقس", "خريف": "الطقس", "ظل": "الطقس", "سراب": "الطقس", "غبار": "الطقس", "سحاب": "الطقس"};

function libraryCardUrl(word, letter) {
  const plain = stripHarakat(word);
  if (!letter) {
    const sessionLetter = window.state?.currentSession?.letter; const titleMatch = sessionLetter ? [null, sessionLetter] : document.body.innerText.match(/حرف \((.+?)\)/);
    if (titleMatch && CORRECTED_LIBRARY_WORDS[titleMatch[1]]) {
      const w = CORRECTED_LIBRARY_WORDS[titleMatch[1]];
      if ([...w.start, ...w.middle, ...w.end].includes(plain)) letter = titleMatch[1];
    }
  }
  letter = letter || LIBRARY_CARD_LETTERS[plain];
  const normalizedLetter = letter === 'هـ' ? 'ه' : letter;
  const letterWords = normalizedLetter && typeof CORRECTED_LIBRARY_WORDS !== 'undefined' ? CORRECTED_LIBRARY_WORDS[normalizedLetter] : null;
  if (normalizedLetter && (LIBRARY_CARD_LETTERS[plain] === normalizedLetter || (letterWords && [...letterWords.start, ...letterWords.middle, ...letterWords.end].includes(plain)))) {
    letter = normalizedLetter;
    return 'https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-card-' + encodeURIComponent(letter) + '-' + encodeURIComponent(plain) + '.webp';
  }
  const category = VOCAB_CARD_CATEGORIES[plain];
  if (category) {
    return 'https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-vocab-' + encodeURIComponent(category) + '-' + encodeURIComponent(plain) + '.webp';
  }
  return null;
}

function createImageButton(word, letter) {
  // صورة المكتبة المعتمدة تظهر تلقائيًا؛ زر التوليد يبقى احتياطيًا عند غيابها.
  const cardUrl = libraryCardUrl(word, letter);
  if (cardUrl) {
    const wrap = document.createElement('span');
    wrap.style.cssText = 'display:inline-block;text-align:center;';
    const img = document.createElement('img');
    img.src = cardUrl;
    img.alt = word;
    img.loading = 'lazy';
    img.style.cssText = 'width:120px;max-width:100%;border-radius:14px;cursor:pointer;display:block;';
    img.title = 'اضغط للتكبير';
    img.onclick = (e) => { e.stopPropagation(); showImageModal(cardUrl, word); };
    img.onerror = () => { wrap.replaceWith(createGenerateImageButton(word)); };
    wrap.appendChild(img);
    return wrap;
  }
  return createGenerateImageButton(word);
}

function createGenerateImageButton(word) {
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
   📚 توليد الحروف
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
   🤖 التوصيات الذكية (مع أزرار الإرسال)
   ======================================== */
async function callAI(prompt, type = 'general') {
  const response = await fetch(`${WORKER_BASE}/api/ai`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, type, role: 'teacher' })
  });
  const data = await response.json();
  if (!data.ok || !data.recommendation) throw new Error('لم يتم استلام رد');
  return typeof data.recommendation === 'string' ? data.recommendation : data.recommendation.response;
}

async function generateSessionRecommendations(sessionData, studentData) {
  const typeInfo = getSessionTypes().find(t => t.id === sessionData.sessionType) || getSessionTypes()[0];
  const prompt = `أنت مساعد تعليمي. الطالب: ${studentData.fullName}، الحرف: ${sessionData.letter}، نوع الجلسة: ${typeInfo.name}، النجاح: ${sessionData.successRate}%، التقييم: ${sessionData.evaluation}. أعط تحليلاً و4 توصيات.`;
  return await callAI(prompt, 'session-recommendations');
}

function showAIRecommendationsModal(recommendations, sessionData) {
  (async () => {
    const student = getStudentInfo();
    const parentEmail = student.parentEmail;
    const parentPhone = student.parentPhone;
    const fullMessage = await buildParentMessage(sessionData, recommendations, 'recommendations');

    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
    modal.innerHTML = `
      <div style="background:white;padding:25px;border-radius:20px;max-width:650px;width:100%;max-height:85vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
          <h3 style="margin:0;color:#7C3AED;">🤖 توصيات الذكاء الاصطناعي</h3>
          <button id="closeAIModal" style="background:none;border:none;font-size:24px;cursor:pointer;color:#666;">×</button>
        </div>
        <textarea id="aiTextarea" rows="12" style="width:100%;padding:12px;border-radius:12px;border:1.5px solid #DDD;font-family:'Tajawal';font-size:14px;line-height:1.6;background:#FAF5FF;resize:vertical;margin-bottom:12px;">${fullMessage}</textarea>

        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;justify-content:center;">
          <button id="copyAIBtn" style="border-radius:50px;padding:10px 20px;background:#7C3AED;color:white;border:none;cursor:pointer;font-weight:bold;">📋 نسخ</button>
          ${parentPhone ? `<button id="sendWhatsappAiBtn" style="border-radius:50px;padding:10px 20px;background:#25D366;color:white;border:none;cursor:pointer;font-weight:bold;">📱 واتساب</button>` : ''}
          <button id="sendEmailAiBtn" style="border-radius:50px;padding:10px 20px;background:#0891B2;color:white;border:none;cursor:pointer;font-weight:bold;">📧 إرسال لبريد الطالب</button>
          <button id="closeAIModalBtn" style="border-radius:50px;padding:10px 20px;background:#F0F0F0;color:#333;border:none;cursor:pointer;font-weight:bold;">إغلاق</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#closeAIModal').onclick = () => modal.remove();
    modal.querySelector('#closeAIModalBtn').onclick = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.querySelector('#copyAIBtn').onclick = () => {
      const txt = modal.querySelector('#aiTextarea');
      txt.select();
      navigator.clipboard.writeText(txt.value).then(() => safeToast('✅ تم نسخ التوصيات'));
    };

    const waBtn = modal.querySelector('#sendWhatsappAiBtn');
    if (waBtn) {
      waBtn.onclick = () => {
        const txt = modal.querySelector('#aiTextarea');
        let phone = parentPhone.replace(/\D/g, '');
        if (phone.startsWith('0')) phone = '966' + phone.substring(1);
        if (!phone.startsWith('966') && phone.length === 9) phone = '966' + phone;
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(txt.value)}`, '_blank');
      };
    }

    const emailBtn = modal.querySelector('#sendEmailAiBtn');
    if (emailBtn) {
      emailBtn.onclick = () => sendParentEmailViaPlatform(student, sessionData, 'report', modal.querySelector('#aiTextarea').value, emailBtn);
    }
  })();
}

function createAIButton(sessionData, studentData) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #7C3AED, #4F46E5);color:white;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;';
  btn.innerHTML = '🤖 توصيات ذكية (AI)';
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '⏳ جاري التحليل...';
    try {
      const rec = await generateSessionRecommendations(sessionData, studentData);
      showAIRecommendationsModal(rec, sessionData);
      btn.disabled = false; btn.innerHTML = '🤖 توصيات ذكية (AI)';
    } catch (error) {
      btn.disabled = false; btn.innerHTML = '🤖 توصيات ذكية (AI)';
      safeToast('❌ ' + error.message);
    }
  };
  return btn;
}

/* ========================================
   📝 التمارين المنزلية (مع أزرار الإرسال)
   ======================================== */
async function generateHomeworkExercises(sessionData, studentData) {
  const currentEval = sessionData.evaluation || 'قيد التقييم';
  const prompt = `تمارين منزلية لحرف (${sessionData.letter}) بناءً على التقييم (${currentEval}).`;
  return await callAI(prompt, 'homework');
}

function showHomeworkModal(homeworkText, sessionData) {
  (async () => {
    const student = getStudentInfo();
    const parentEmail = student.parentEmail;
    const parentPhone = student.parentPhone;
    const fullMessage = await buildParentMessage(sessionData, homeworkText, 'homework');

    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
    modal.innerHTML = `
      <div style="background:white;padding:25px;border-radius:20px;max-width:700px;width:100%;max-height:85vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
          <h3 style="margin:0;color:#EA580C;">📝 التمارين المنزلية</h3>
          <button id="closeHWModal" style="background:none;border:none;font-size:24px;cursor:pointer;color:#666;">×</button>
        </div>
        <textarea id="homeworkTextarea" rows="12" style="width:100%;padding:12px;border-radius:12px;border:1.5px solid #DDD;font-family:'Tajawal';font-size:14px;line-height:1.6;background:#FFFBF5;resize:vertical;margin-bottom:12px;">${fullMessage}</textarea>

        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;justify-content:center;">
          <button id="copyHWBtn" style="border-radius:50px;padding:10px 20px;background:#EA580C;color:white;border:none;cursor:pointer;font-weight:bold;">📋 نسخ النص</button>
          ${parentPhone ? `<button id="sendWhatsappHwBtn" style="border-radius:50px;padding:10px 20px;background:#25D366;color:white;border:none;cursor:pointer;font-weight:bold;">📤 إرسال لولي الأمر</button>` : ''}
          <button id="sendEmailHwBtn" style="border-radius:50px;padding:10px 20px;background:#0891B2;color:white;border:none;cursor:pointer;font-weight:bold;">📧 إرسال لبريد الطالب</button>
          <button id="closeHWModalBtn" style="border-radius:50px;padding:10px 20px;background:#F0F0F0;color:#333;border:none;cursor:pointer;font-weight:bold;">إغلاق</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#closeHWModal').onclick = () => modal.remove();
    modal.querySelector('#closeHWModalBtn').onclick = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.querySelector('#copyHWBtn').onclick = () => {
      const textarea = modal.querySelector('#homeworkTextarea');
      textarea.select();
      navigator.clipboard.writeText(textarea.value).then(() => safeToast('✅ تم نسخ التمارين بنجاح'));
    };

    const waBtn = modal.querySelector('#sendWhatsappHwBtn');
    if (waBtn) {
      waBtn.onclick = () => {
        const textarea = modal.querySelector('#homeworkTextarea');
        let phone = parentPhone.replace(/\D/g, '');
        if (phone.startsWith('0')) phone = '966' + phone.substring(1);
        if (!phone.startsWith('966') && phone.length === 9) phone = '966' + phone;
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(textarea.value)}`, '_blank');
      };
    }

    const emailBtn = modal.querySelector('#sendEmailHwBtn');
    if (emailBtn) {
      emailBtn.onclick = async () => {
        const textarea = modal.querySelector('#homeworkTextarea');
        if (!student.id) { safeToast('⚠️ لا معرف للطالب'); return; }
        emailBtn.disabled = true; emailBtn.innerHTML = '⏳ جاري الإرسال...';
        try {
          const token = await window.auth.currentUser.getIdToken();
          const res = await fetch(window.location.origin + '/api/homework-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ studentId: student.id, studentName: student.fullName, letter: sessionData.letter, sessionId: sessionData.id || sessionData.sessionId || '', message: textarea.value })
          });
          const data = await res.json().catch(() => ({}));
          safeToast(data.success ? '✅ أُرسلت التمارين إلى بريد الطالب المسجل' : '⚠️ ' + (data.message || 'تعذر الإرسال'));
        } catch (e) {
          safeToast('⚠️ تعذر الإرسال، حاول مرة أخرى');
        }
        emailBtn.disabled = false; emailBtn.innerHTML = '📧 إرسال لبريد الطالب';
      };
    }
  })();
}

function createHomeworkButton(sessionData, studentData) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #F97316, #EA580C);color:white;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;';
  btn.innerHTML = '📝 تمارين منزلية (AI)';
  btn.onclick = async () => {
    const activeEvalBtn = document.querySelector('.btn-eval[style*="box-shadow"]');
    if (activeEvalBtn) sessionData.evaluation = activeEvalBtn.dataset.value;
    const rangeInput = document.querySelector('#successRange');
    if (rangeInput) sessionData.successRate = parseInt(rangeInput.value) || 0;

    btn.disabled = true; btn.innerHTML = '⏳ جاري التوليد...';
    try {
      const hw = await generateHomeworkExercises(sessionData, studentData);
      showHomeworkModal(hw, sessionData);
      btn.disabled = false; btn.innerHTML = '📝 تمارين منزلية (AI)';
    } catch (error) {
      btn.disabled = false; btn.innerHTML = '📝 تمارين منزلية (AI)';
      safeToast('❌ ' + error.message);
    }
  };
  return btn;
}

/* ========================================
   📖 القصص القصيرة (مع أزرار الإرسال)
   ======================================== */
async function generateShortStory(sessionData, studentData) {
  const prompt = `قصة قصيرة لحرف (${sessionData.letter}) للأطفال.`;
  return await callAI(prompt, 'short-story');
}

function showShortStoryModal(storyText, sessionData) {
  (async () => {
    const student = getStudentInfo();
    const parentEmail = student.parentEmail;
    const parentPhone = student.parentPhone;
    const fullMessage = await buildParentMessage(sessionData, storyText, 'story');

    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
    modal.innerHTML = `
      <div style="background:white;padding:25px;border-radius:20px;max-width:750px;width:100%;max-height:90vh;overflow-y:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
          <h3 style="margin:0;color:#DB2777;">📖 قصة قصيرة</h3>
          <button id="closeStoryModal" style="background:none;border:none;font-size:24px;cursor:pointer;color:#666;">×</button>
        </div>
        <textarea id="storyTextarea" rows="12" style="width:100%;padding:12px;border-radius:12px;border:1.5px solid #DDD;font-family:'Tajawal';font-size:14px;line-height:1.6;background:#FFF5F7;resize:vertical;margin-bottom:12px;">${fullMessage}</textarea>

        <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;justify-content:center;">
          <button id="copyStoryBtn" style="border-radius:50px;padding:10px 20px;background:#DB2777;color:white;border:none;cursor:pointer;font-weight:bold;">📋 نسخ</button>
          ${parentPhone ? `<button id="sendWhatsappStoryBtn" style="border-radius:50px;padding:10px 20px;background:#25D366;color:white;border:none;cursor:pointer;font-weight:bold;">📱 واتساب</button>` : ''}
          <button id="sendEmailStoryBtn" style="border-radius:50px;padding:10px 20px;background:#0891B2;color:white;border:none;cursor:pointer;font-weight:bold;">📧 إرسال لبريد الطالب</button>
          <button id="closeStoryModalBtn" style="border-radius:50px;padding:10px 20px;background:#F0F0F0;color:#333;border:none;cursor:pointer;font-weight:bold;">إغلاق</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('#closeStoryModal').onclick = () => modal.remove();
    modal.querySelector('#closeStoryModalBtn').onclick = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };

    modal.querySelector('#copyStoryBtn').onclick = () => {
      const txt = modal.querySelector('#storyTextarea');
      txt.select();
      navigator.clipboard.writeText(txt.value).then(() => safeToast('✅ تم نسخ القصة'));
    };

    const waBtn = modal.querySelector('#sendWhatsappStoryBtn');
    if (waBtn) {
      waBtn.onclick = () => {
        const txt = modal.querySelector('#storyTextarea');
        let phone = parentPhone.replace(/\D/g, '');
        if (phone.startsWith('0')) phone = '966' + phone.substring(1);
        if (!phone.startsWith('966') && phone.length === 9) phone = '966' + phone;
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(txt.value)}`, '_blank');
      };
    }

    const emailBtn = modal.querySelector('#sendEmailStoryBtn');
    if (emailBtn) {
      emailBtn.onclick = () => sendParentEmailViaPlatform(student, sessionData, 'story', modal.querySelector('#storyTextarea').value, emailBtn);
    }
  })();
}

function createShortStoryButton(sessionData, studentData) {
  const btn = document.createElement('button');
  btn.style.cssText = 'background:linear-gradient(135deg, #EC4899, #DB2777);color:white;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;';
  btn.innerHTML = '📖 قصة قصيرة (AI)';
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '⏳ جاري التوليد...';
    try {
      const story = await generateShortStory(sessionData, studentData);
      showShortStoryModal(story, sessionData);
      btn.disabled = false; btn.innerHTML = '📖 قصة قصيرة (AI)';
    } catch (error) {
      btn.disabled = false; btn.innerHTML = '📖 قصة قصيرة (AI)';
      safeToast('❌ ' + error.message);
    }
  };
  return btn;
}

/* ========================================
   📊 تحليل التقدم والخطة المخصصة
   ======================================== */
async function generateProgressAnalysis(studentData, sessionsData) {
  if (!sessionsData || sessionsData.length === 0) throw new Error('لا توجد جلسات لتحليلها');
  const sorted = [...sessionsData].sort((a,b)=>(a.sessionNumber||0)-(b.sessionNumber||0));
  const evaluated = sorted.filter(s=>typeof s.successRate==='number');
  const avg = evaluated.length ? Math.round(evaluated.reduce((a,s)=>a+s.successRate,0)/evaluated.length) : null;
  const byLetter = {};
  evaluated.forEach(s=>{ if(s.letter){ (byLetter[s.letter]=byLetter[s.letter]||[]).push(s.successRate); } });
  const letterAvg = Object.entries(byLetter).map(([l,v])=>`${l}: ${Math.round(v.reduce((a,b)=>a+b,0)/v.length)}% (${v.length} جلسة)`).join('، ');
  const weakest = Object.entries(byLetter).map(([l,v])=>[l,Math.round(v.reduce((a,b)=>a+b,0)/v.length)]).sort((a,b)=>a[1]-b[1]).slice(0,3).map(x=>`${x[0]} ${x[1]}%`).join('، ');
  const lines = sorted.slice(-15).map(s=>`- جلسة ${s.sessionNumber||''} حرف ${s.letter||''} نوع ${s.sessionType||s.type||''} نجاح ${typeof s.successRate==='number'?s.successRate+'%':'غير مقيّمة'} تقييم ${s.evaluation||''}`).join('\n');
  const diag = studentData.diagnostic ? JSON.stringify(studentData.diagnostic).slice(0,500) : 'غير متوفر';
  const prompt = `أنت خبير تدريبات نطق. حلل تقدم الطالب اعتمادًا فقط على البيانات الحقيقية التالية، ولا تفترض عمرًا أو مستوى أو نتائج غير مذكورة، وإذا نقصت معلومة قل إنها غير متوفرة.
الطالب: ${studentData.fullName}
عدد الجلسات: ${sorted.length}، المقيّمة: ${evaluated.length}، متوسط النجاح: ${avg===null?'غير متوفر':avg+'%'}
متوسط كل حرف: ${letterAvg||'غير متوفر'}
أضعف الحروف: ${weakest||'غير متوفر'}
التشخيص: ${diag}
آخر الجلسات:
${lines}
اكتب: ملخص التقدم بالأرقام، الحروف المتقنة، الحروف المحتاجة تدريب، خطة الجلسات القادمة، وتوصية لولي الأمر.`;
  return await callAI(prompt, 'progress-analysis');
}

function showProgressAnalysisModal(analysisText, studentData, stats) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
  modal.innerHTML = `
    <div style="background:white;padding:25px;border-radius:20px;max-width:750px;width:100%;max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <h3 style="margin:0;color:#0891B2;">📊 تحليل تقدم الطالب</h3>
        <button id="closeProgModal" style="background:none;border:none;font-size:24px;cursor:pointer;color:#666;">×</button>
      </div>
      <textarea id="progTextarea" rows="12" style="width:100%;padding:12px;border-radius:12px;border:1.5px solid #DDD;font-family:'Tajawal';font-size:14px;line-height:1.6;background:#F0F9FF;resize:vertical;margin-bottom:12px;">${analysisText}</textarea>
      <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap;justify-content:center;">
        <button id="copyProgBtn" style="border-radius:50px;padding:10px 24px;background:#0891B2;color:white;border:none;cursor:pointer;font-weight:bold;">📋 نسخ</button>
        <button id="closeProgModalBtn" style="border-radius:50px;padding:10px 24px;background:#F0F0F0;color:#333;border:none;cursor:pointer;font-weight:bold;">إغلاق</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.querySelector('#closeProgModal').onclick = () => modal.remove();
  modal.querySelector('#closeProgModalBtn').onclick = () => modal.remove();
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
  modal.querySelector('#copyProgBtn').onclick = () => {
    const txt = modal.querySelector('#progTextarea');
    txt.select();
    navigator.clipboard.writeText(txt.value).then(() => safeToast('✅ تم نسخ التحليل'));
  };
}

function createProgressAnalysisButton(studentData) {
  const btn = document.createElement('button');
  btn.innerHTML = '📊 تحليل التقدم (AI)';
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '⏳ جاري التحليل...';
    try {
      const fbDb = window.db, fbCollection = window.collection, fbQuery = window.query, fbWhere = window.where, fbGetDocs = window.getDocs;
      let sessionsData = [];
      if (fbDb && fbCollection && fbQuery && fbWhere && fbGetDocs) {
        const q = fbQuery(fbCollection(fbDb, "sessions"), fbWhere("studentId", "==", studentData.id));
        const snap = await fbGetDocs(q);
        snap.forEach(d => sessionsData.push({ id: d.id, ...d.data() }));
      }
      const stats = { totalSessions: sessionsData.length };
      const analysis = await generateProgressAnalysis(studentData, sessionsData);
      showProgressAnalysisModal(analysis, studentData, stats);
      btn.disabled = false; btn.innerHTML = '📊 تحليل التقدم (AI)';
    } catch (error) {
      btn.disabled = false; btn.innerHTML = '📊 تحليل التقدم (AI)';
      safeToast('❌ ' + error.message);
    }
  };
  return btn;
}

async function generateCustomPlan(studentData, sessionsData) {
  return await callAI(`خطة مخصصة للطالب ${studentData.fullName}.`, 'custom-plan');
}

function showCustomPlanModal(planText, studentData) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
  modal.innerHTML = `
    <div style="background:white;padding:25px;border-radius:20px;max-width:800px;width:100%;max-height:90vh;overflow-y:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <h3 style="margin:0;color:#7C3AED;">🎯 خطة التدريب المخصصة</h3>
        <button id="closePlanModal" style="background:none;border:none;font-size:24px;cursor:pointer;color:#666;">×</button>
      </div>
      <textarea id="planTextarea" rows="12" style="width:100%;padding:12px;border-radius:12px;border:1.5px solid #DDD;font-family:'Tajawal';font-size:14px;line-height:1.6;background:#FAF5FF;resize:vertical;margin-bottom:12px;">${planText}</textarea>
      <div style="display:flex;gap:10px;margin-top:20px;flex-wrap:wrap;justify-content:center;">
        <button id="copyPlanBtn" style="border-radius:50px;padding:10px 24px;background:#7C3AED;color:white;border:none;cursor:pointer;font-weight:bold;">📋 نسخ</button>
        <button id="closePlanModalBtn" style="border-radius:50px;padding:10px 24px;background:#F0F0F0;color:#333;border:none;cursor:pointer;font-weight:bold;">إغلاق</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.querySelector('#closePlanModal').onclick = () => modal.remove();
  modal.querySelector('#closePlanModalBtn').onclick = () => modal.remove();
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
  modal.querySelector('#copyPlanBtn').onclick = () => {
    const txt = modal.querySelector('#planTextarea');
    txt.select();
    navigator.clipboard.writeText(txt.value).then(() => safeToast('✅ تم نسخ الخطة'));
  };
}

function createCustomPlanButton(studentData) {
  const btn = document.createElement('button');
  btn.innerHTML = '🎯 خطة مخصصة (AI)';
  btn.onclick = async () => {
    btn.disabled = true; btn.innerHTML = '⏳ جاري التوليد...';
    try {
      const plan = await generateCustomPlan(studentData, []);
      showCustomPlanModal(plan, studentData);
      btn.disabled = false; btn.innerHTML = '🎯 خطة مخصصة (AI)';
    } catch (error) {
      btn.disabled = false; btn.innerHTML = '🎯 خطة مخصصة (AI)';
      safeToast('❌ ' + error.message);
    }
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
// تصحيح معتمد من المالك: مكتب الباء في آخرها، فكلمة الوسط هي سبورة.
if (window.LETTER_DATABASE?.['ب']?.words?.middle) {
  window.LETTER_DATABASE['ب'].words.middle =
    window.LETTER_DATABASE['ب'].words.middle.map(w => stripHarakat(w) === 'مكتب' ? 'سَبُّورَة' : w);
}

// مكتبة مصححة معتمدة: كلمات كل حرف 3 بداية + 3 وسط + 3 آخر، مناسبة للأطفال.
const CORRECTED_LIBRARY_WORDS = {"ب": {"start": ["باب", "بيت", "بقرة"], "middle": ["جبل", "حبل", "سبورة"], "end": ["عنب", "كلب", "حليب"]}, "م": {"start": ["ماء", "مدرسة", "موز"], "middle": ["سمكة", "قمر", "شمس"], "end": ["قلم", "علم", "حلم"]}, "و": {"start": ["وردة", "ولد", "وجه"], "middle": ["موز", "حوض", "لون"], "end": ["دلو", "هو", "ذو"]}, "ف": {"start": ["فيل", "فراشة", "فم"], "middle": ["عصفور", "دفتر", "سفينة"], "end": ["خروف", "رغيف", "ظرف"]}, "ت": {"start": ["تاج", "تفاح", "تمر"], "middle": ["كتاب", "مفتاح", "ستارة"], "end": ["بيت", "بنت", "زيت"]}, "ث": {"start": ["ثعلب", "ثوب", "ثمرة"], "middle": ["أثاث", "مثلجات", "كثيب"], "end": ["مثلث", "ثلث", "حرث"]}, "د": {"start": ["دجاجة", "دب", "دلو"], "middle": ["مدرسة", "حديقة", "يدي"], "end": ["قرد", "يد", "برد"]}, "ذ": {"start": ["ذئب", "ذرة", "ذيل"], "middle": ["أذن", "حذاء", "بذرة"], "end": ["لذيذ", "أستاذ", "تلميذ"]}, "ر": {"start": ["رمان", "رجل", "ريشة"], "middle": ["برتقال", "فراشة", "كرسي"], "end": ["قمر", "مطر", "بحر"]}, "ز": {"start": ["زرافة", "زهرة", "زيتون"], "middle": ["أزرق", "جزرة", "موزة"], "end": ["موز", "أرز", "خبز"]}, "س": {"start": ["سمكة", "سلة", "ساعة"], "middle": ["أسد", "مسجد", "عسل"], "end": ["شمس", "رأس", "حارس"]}, "ش": {"start": ["شمس", "شجرة", "شمعة"], "middle": ["عشرة", "فراشة", "مشط"], "end": ["عش", "فراش", "ريش"]}, "ص": {"start": ["صقر", "صورة", "صندوق"], "middle": ["عصفور", "أصفر", "مصباح"], "end": ["مقص", "قميص", "فحص"]}, "ض": {"start": ["ضفدع", "ضرس", "ضحك"], "middle": ["أخضر", "بيضة", "رضيع"], "end": ["أبيض", "مريض", "بيض"]}, "ط": {"start": ["طائرة", "طفل", "طاولة"], "middle": ["بطيخ", "قطار", "مطر"], "end": ["قط", "خيط", "نشاط"]}, "ظ": {"start": ["ظرف", "ظبي", "ظهر"], "middle": ["نظارة", "عظمة", "محفظة"], "end": ["حفظ", "لفظ", "حظ"]}, "ل": {"start": ["ليمون", "لعبة", "ليل"], "middle": ["قلب", "كلب", "علم"], "end": ["جبل", "رجل", "هلال"]}, "ن": {"start": ["نجمة", "نحلة", "نهر"], "middle": ["عنب", "أرنب", "قنفذ"], "end": ["ليمون", "أذن", "عين"]}, "ج": {"start": ["جمل", "جزر", "جبل"], "middle": ["نجمة", "شجرة", "عجلة"], "end": ["برج", "ثلج", "دجاج"]}, "ك": {"start": ["كتاب", "كلب", "كرسي"], "middle": ["سمكة", "مكتب", "سكر"], "end": ["سمك", "ديك", "ملك"]}, "ق": {"start": ["قطة", "قمر", "قلم"], "middle": ["بقرة", "مقص", "صقر"], "end": ["ورق", "طبق", "سوق"]}, "ي": {"start": ["يد", "ياسمين", "يوم"], "middle": ["بيت", "عين", "سيارة"], "end": ["كرسي", "جدي", "أمي"]}, "أ": {"start": ["أسد", "أرنب", "أذن"], "middle": ["رأس", "فأر", "كأس"], "end": ["ماء", "سماء", "هواء"]}, "ه": {"start": ["هاتف", "هدية", "هلال"], "middle": ["زهرة", "نهر", "سهل"], "end": ["وجه", "مياه", "تنبيه"]}, "ع": {"start": ["عين", "عنب", "عصفور"], "middle": ["ساعة", "شمعة", "لعبة"], "end": ["أصبع", "مربع", "شارع"]}, "ح": {"start": ["حصان", "حليب", "حديقة"], "middle": ["بحر", "لحم", "نحلة"], "end": ["تفاح", "مفتاح", "ملح"]}, "خ": {"start": ["خبز", "خروف", "خيمة"], "middle": ["نخلة", "أخضر", "مخدة"], "end": ["بطيخ", "فرخ", "شيخ"]}, "غ": {"start": ["غيمة", "غزال", "غرفة"], "middle": ["ببغاء", "صغير", "أغنية"], "end": ["دماغ", "فراغ", "صمغ"]}};
if (window.LETTER_DATABASE) {
  Object.entries(CORRECTED_LIBRARY_WORDS).forEach(([letter, w]) => {
    const vowels = { fatha: letter + 'َ', damma: letter + 'ُ', kasra: letter + 'ِ', sukoon: letter + 'ْ' };
    if (window.LETTER_DATABASE[letter]) {
      window.LETTER_DATABASE[letter].words = w;
      window.LETTER_DATABASE[letter].vowels = vowels;
    } else {
      window.LETTER_DATABASE[letter] = { place: '', vowels, words: w, sentences: [] };
    }
  });
}
if (window.VOCAB_CATEGORIES_DATA) {
  const vocabReplacements = { 'يتيم': 'صديق', 'أرمل': 'جار', 'عقرب': 'سلحفاة', 'ثعبان': 'بطة', 'ضبع': 'فراشة', 'كره': 'هدوء', 'اشمئزاز': 'نعاس', 'يأس': 'صبر', 'صدمة': 'مفاجأة' };
  Object.keys(window.VOCAB_CATEGORIES_DATA).forEach(cat => {
    window.VOCAB_CATEGORIES_DATA[cat] = window.VOCAB_CATEGORIES_DATA[cat].map(w => vocabReplacements[w] || w);
  });
}
// الكلمات المصححة المعتمدة تتقدم على بيانات Firestore القديمة في جلسات الحروف.
const originalGetLetterData = window.getLetterData;
window.getLetterData = async function(letter) {
  const data = originalGetLetterData ? await originalGetLetterData(letter) : null;
  const corrected = CORRECTED_LIBRARY_WORDS[letter === 'هـ' ? 'ه' : letter];
  if (!corrected) return data;
  const vowels = { fatha: letter + 'َ', damma: letter + 'ُ', kasra: letter + 'ِ', sukoon: letter + 'ْ' };
  const places = { 'ب':'انطباق الشفتين','م':'انطباق الشفتين مع غنة','و':'ضم الشفتين','ف':'الشفة السفلى مع أطراف الأسنان العليا','ت':'طرف اللسان مع أصول الأسنان العليا','ث':'طرف اللسان مع أطراف الأسنان','د':'طرف اللسان مع أصول الأسنان العليا','ذ':'طرف اللسان مع أطراف الأسنان','ر':'طرف اللسان مع اللثة العليا','ز':'طرف اللسان مع الأسنان السفلى مع صفير','س':'طرف اللسان مع الأسنان السفلى مع صفير','ش':'وسط اللسان مع الحنك الأعلى','ص':'طرف اللسان مع الأسنان السفلى مع صفير وتفخيم','ض':'حافة اللسان مع الأضراس العليا','ط':'طرف اللسان مع أصول الأسنان العليا مع تفخيم','ظ':'طرف اللسان مع أطراف الأسنان مع تفخيم','ل':'طرف اللسان مع اللثة العليا','ن':'طرف اللسان مع اللثة العليا مع غنة','ج':'وسط اللسان مع الحنك الأعلى','ك':'أقصى اللسان مع الحنك','ق':'أقصى اللسان مع الحنك اللين','ي':'وسط اللسان مع الحنك الأعلى','أ':'أقصى الحلق','هـ':'أقصى الحلق','ع':'وسط الحلق','ح':'وسط الحلق','خ':'أدنى الحلق','غ':'أدنى الحلق' };
  const sentences = [
    'أرى ' + corrected.start[0] + '.',
    'أحب ' + corrected.middle[0] + '.',
    'هذا ' + corrected.end[0] + '.'
  ];
  return { ...(data || {}), words: corrected, vowels, place: places[letter] || (data && data.place) || '', sentences };
};
window.createImageButton = createImageButton;
window.generateLetterContent = generateLetterContent;
window.createGenerateLetterButton = createGenerateLetterButton;
window.generateSessionRecommendations = generateSessionRecommendations;
window.createAIButton = createAIButton;
window.createHomeworkButton = createHomeworkButton;
window.createShortStoryButton = createShortStoryButton;
window.createProgressAnalysisButton = createProgressAnalysisButton;
window.createCustomPlanButton = createCustomPlanButton;
window.buildParentMessage = buildParentMessage;
window.safeToast = safeToast;

console.log('✅ AI Features loaded — v26.0 (Full & Fixed)');


/* بطاقات تلقائية في صفحة تدريب الحروف */
function injectTrainingCards() {
  const area = document.querySelector('#trainingArea');
  if (!area) return;
  const title = area.querySelector('h3')?.textContent || '';
  const match = title.match(/حرف \((.+?)\)/);
  if (!match) return;
  const letter = match[1];
  const corrected = CORRECTED_LIBRARY_WORDS[letter === 'هـ' ? 'ه' : letter];
  if (!corrected) return;
  const allWords = [...corrected.start, ...corrected.middle, ...corrected.end];
  area.querySelectorAll('span[onclick*="speakText"]').forEach(span => {
    if (span.dataset.cardInjected) return;
    const word = span.textContent.replace('🔊', '').trim();
    if (!allWords.includes(word)) return;
    span.dataset.cardInjected = '1';
    const url = libraryCardUrl(word, letter);
    if (!url) return;
    const img = document.createElement('img');
    img.src = url; img.alt = word; img.loading = 'lazy';
    img.style.cssText = 'width:110px;max-width:100%;border-radius:14px;display:block;margin:6px auto;cursor:pointer;';
    img.onclick = (e) => { e.stopPropagation(); showImageModal(url, word); };
    span.style.display = 'inline-block';
    span.style.textAlign = 'center';
    span.appendChild(img);
  });
}
const trainingCardObserver = new MutationObserver(() => injectTrainingCards());
trainingCardObserver.observe(document.body, { childList: true, subtree: true });

/* اعتماد المعلمين: المعلم الجديد يبدأ بانتظار اعتماد الإدارة */
const originalSetDoc = window.setDoc;
if (originalSetDoc) {
  window.setDoc = async function(ref, data, options) {
    if (data && data.role === 'teacher' && !data.status) {
      data = { ...data, status: 'pending' };
    }
    return originalSetDoc(ref, data, options);
  };
}

/* توحيد أسماء المدارس: قتيبه وقتيبة مدرسة واحدة */
function normalizeSchoolName(name) {
  if (typeof name !== 'string') return name;
  return name.trim().replace(/\s+/g, ' ')
    .replace(/قتيبه/g, 'قتيبة')
    .replace(/مدرسه/g, 'مدرسة')
    .replace(/الابتدائيه/g, 'الابتدائية')
    .replace(/إ/g, 'ا').replace(/أ/g, 'ا').replace(/آ/g, 'ا')
    .replace(/ى/g, 'ي');
}
window.normalizeSchoolName = normalizeSchoolName;
const originalUpdateDoc = window.updateDoc;
if (originalUpdateDoc) {
  window.updateDoc = async function(ref, data) {
    if (data && typeof data.schoolName === 'string') data = { ...data, schoolName: normalizeSchoolName(data.schoolName) };
    if (data && typeof data.managedSchool === 'string') data = { ...data, managedSchool: normalizeSchoolName(data.managedSchool) };
    return originalUpdateDoc(ref, data);
  };
}
