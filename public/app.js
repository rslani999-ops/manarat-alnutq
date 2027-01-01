/* ═══════════════════════════════════════════════════════════
   منارة النطق - التطبيق الرئيسي
   Manarat Al-Nutq - Main Application
   v2.0 — إصلاح شامل للأخطاء
   ═══════════════════════════════════════════════════════════ */

/* ─── [SEC-01] Firebase Imports ─── */
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail,
  updateEmail,
  verifyBeforeUpdateEmail
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";
import {
  getFirestore,
  setDoc,
  doc,
  getDoc,
  updateDoc,
  collection,
  addDoc,
  getDocs,
  query,
  where,
  deleteDoc,
  deleteField
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-storage.js";
import { cleanSchoolName, cleanCityName, normalizeSchoolName, normalizeCityName, sameSchoolName, sameSchool, uniqueSchoolNames, filterFreeStudentsForTeacher } from "./school-utils.js";
/* ─── [END SEC-01] ─── */


/* ─── [SEC-02] Firebase Config & Init ─── */
const firebaseConfig = {
  apiKey: "AIzaSyDTst5UKgNJ6ThVOAVHOG3JoWfEvUp1asw",
  authDomain: "manarat-alnutq.firebaseapp.com",
  databaseURL: "https://manarat-alnutq-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "manarat-alnutq",
  storageBucket: "manarat-alnutq.firebasestorage.app",
  messagingSenderId: "543101731444",
  appId: "1:543101731444:web:35a8daf145603c66978721",
  measurementId: "G-ZFKWLDT384"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

// ✅ إجبار Firebase على إرسال جميع الرسائل (تأكيد الإيميل، استعادة المرور) باللغة العربية
auth.languageCode = 'ar';
/* ─── [END SEC-02] ─── */


/* ─── [SEC-03] رفع ملفات المعلم إلى Storage ─── */
async function uploadTeacherFile(teacherId, standardId, file) {
  try {
    // تنظيف اسم الملف من الحروف الخاصة والمسافات لتجنب أخطاء Storage
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `teacher-files/${teacherId}/${standardId}/${Date.now()}_${cleanFileName}`;
    const fileRef = storageRef(storage, path);
    
    // رفع الملف مع تمرير نوع المحتوى
    const metadata = { contentType: file.type || 'application/octet-stream' };
    const uploadResult = await uploadBytes(fileRef, file, metadata);
    const downloadURL = await getDownloadURL(uploadResult.ref);
    
    return {
      name: file.name,
      url: downloadURL,
      type: file.type || '',
      uploadedAt: new Date().toISOString()
    };
  } catch (e) {
    console.error('تفاصيل خطأ رفع الملف إلى Firebase Storage:', e);
    showToast(`❌ تعذر الرفع: ${e.code || e.message}`);
    return null;
  }
}
window.uploadTeacherFile = uploadTeacherFile;
/* ─── [END SEC-03] ─── */

/* ─── [SEC-04] البيانات الثابتة — مجموعات الحروف ─── */
const LETTER_GROUPS = [
  { name: 'حروف شفوية', letters: ['ب', 'م', 'و', 'ف'] },
  { name: 'حروف أسنانية لثوية', letters: ['ت', 'ث', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ل', 'ن'] },
  { name: 'حروف لهوية', letters: ['ج', 'ك', 'ق', 'ي'] },
  { name: 'حروف حلقية', letters: ['أ', 'هـ', 'ع', 'ح', 'خ', 'غ'] }
];
const ALL_LETTERS = LETTER_GROUPS.flatMap(g => g.letters);
/* ─── [SEC-04-B] الثروة اللغوية (جديد) ─── */
const VOCAB_CATEGORIES_DATA = {
  'الأسرة': ['أب', 'أم', 'أخ', 'أخت', 'جد', 'جدة', 'ابن', 'ابنة', 'عم', 'عمة', 'خال', 'خالة', 'حفيد', 'حفيدة', 'رضيع', 'زوج', 'زوجة', 'يتيم', 'توأم', 'أرمل'],
  'المدرسة': ['معلم', 'طالب', 'فصل', 'كتاب', 'دفتر', 'قلم', 'سبورة', 'مقلمة', 'حقيبة', 'فسحة', 'مدير', 'مكتب', 'كرسي', 'حاسوب', 'مكتبة', 'نشاط', 'اختبار', 'جرس', 'مقصف', 'طابور'],
  'المنزل': ['مجلس', 'دكة', 'مسبح', 'فناء', 'فرن', 'قدر', 'دلة', 'فنجان', 'مبخرة', 'سجادة', 'ستارة', 'وسادة', 'مرآة', 'خزانة', 'نجفة', 'مغسلة', 'سطح', 'ملحق', 'قبو', 'ممر'],
  'السوبرماركت': ['تمر', 'لبن', 'خبز', 'لحم', 'أرز', 'خضار', 'فاكهة', 'زيت', 'بهار', 'عسل', 'سمن', 'مكسرات', 'شاي', 'قهوة', 'عصير', 'جبن', 'معلب', 'بيض', 'دقيق', 'سكر'],
  'الأطعمة': ['كبسة', 'جريش', 'مرقوق', 'حنيذ', 'مقلوبة', 'هريس', 'سليق', 'مقلقل', 'سمك', 'دجاج', 'تونة', 'فطيرة', 'بيتزا', 'شوربة', 'سلطة', 'ساندويتش', 'مطازيز', 'قرصان', 'مثلوثة', 'عصيدة'],
  'الملابس': ['ثوب', 'شماغ', 'طاقية', 'عقال', 'فروة', 'بشت', 'عباية', 'طرحة', 'نقاب', 'خمار', 'جورب', 'حذاء', 'دقلة', 'سديرية', 'فانيلة', 'سروال', 'فستان', 'تنورة', 'قميص', 'معطف'],
  'الحيوانات': ['جمل', 'صقر', 'خروف', 'ماعز', 'ضب', 'ذئب', 'ثعلب', 'صرد', 'مها', 'أرنب', 'قط', 'كلب', 'حمار', 'حصان', 'غزال', 'ضبع', 'عقرب', 'ثعبان', 'حمامة', 'نعامة'],
  'وسائل النقل': ['سيارة', 'شاحنة', 'حافلة', 'دراجة', 'طائرة', 'قطار', 'سفينة', 'قارب', 'هليكوبتر', 'تريلا', 'دباب', 'مترو', 'تاكسي', 'بيكب', 'شاص', 'جيب', 'فان', 'عربة', 'سكوتر', 'يخت'],
  'المشاعر': ['فرح', 'حزن', 'خوف', 'دهشة', 'غضب', 'قلق', 'حب', 'كره', 'حيرة', 'فخر', 'خجل', 'ملل', 'راحة', 'حماس', 'اشمئزاز', 'حنين', 'أمل', 'يأس', 'ندم', 'صدمة'],
  'المهن': ['معلم', 'طبيب', 'مهندس', 'طيار', 'شرطي', 'جندي', 'إمام', 'مؤذن', 'محامي', 'محاسب', 'طباخ', 'خباز', 'نجار', 'حداد', 'سباك', 'كهربائي', 'مزارع', 'خياط', 'بائع', 'حارس'],
  'الطقس': ['شمس', 'غيم', 'مطر', 'رياح', 'عاصفة', 'ضباب', 'برد', 'ثلج', 'حرارة', 'رطوبة', 'جو', 'سماء', 'صيف', 'شتاء', 'ربيع', 'خريف', 'ظل', 'سراب', 'غبار', 'سحاب']
};
window.VOCAB_CATEGORIES_DATA = VOCAB_CATEGORIES_DATA;
/* ─── [END SEC-04] ─── */


/* ─── [SEC-05] البيانات الثابتة — الأبجدية ─── */
const alphabetData = [
  { letter: 'أ', title: 'أسد' }, { letter: 'ب', title: 'بطة' }, { letter: 'ت', title: 'تاج' }, { letter: 'ث', title: 'ثوب' },
  { letter: 'ج', title: 'جمل' }, { letter: 'ح', title: 'حصان' }, { letter: 'خ', title: 'خروف' }, { letter: 'د', title: 'دجاجة' },
  { letter: 'ذ', title: 'ذيل' }, { letter: 'ر', title: 'رمان' }, { letter: 'ز', title: 'زرافة' }, { letter: 'س', title: 'سمكة' },
  { letter: 'ش', title: 'شمس' }, { letter: 'ص', title: 'صقر' }, { letter: 'ض', title: 'ضفدع' }, { letter: 'ط', title: 'طائرة' },
  { letter: 'ظ', title: 'ظرف' }, { letter: 'ع', title: 'عصفور' }, { letter: 'غ', title: 'غزالة' }, { letter: 'ف', title: 'فيل' },
  { letter: 'ق', title: 'قطة' }, { letter: 'ك', title: 'كتاب' }, { letter: 'ل', title: 'ليمون' }, { letter: 'م', title: 'موز' },
  { letter: 'ن', title: 'نحلة' }, { letter: 'هـ', title: 'هاتف' }, { letter: 'و', title: 'وردة' }, { letter: 'ي', title: 'يد' }
];
const letterTitleMap = {};
alphabetData.forEach(item => { letterTitleMap[item.letter] = item.title; });
/* ─── [END SEC-05] ─── */


/* ─── [SEC-06] البيانات الثابتة — قوائم المفردات ─── */
const VOCAB_LISTS = {
  'الأشكال': [
    { word: 'دائرة', icon: '⭕' }, { word: 'مربع', icon: '🟨' }, { word: 'مثلث', icon: '🔺' },
    { word: 'مستطيل', icon: '▬' }, { word: 'نجمة', icon: '⭐' }, { word: 'قلب', icon: '❤️' },
    { word: 'هلال', icon: '🌙' }, { word: 'بيضاوي', icon: '🥚' }, { word: 'معين', icon: '🔶' },
    { word: 'خماسي', icon: '⬠' }, { word: 'سداسي', icon: '⬡' }, { word: 'مخروط', icon: '🔺' },
    { word: 'أسطوانة', icon: '🧴' }, { word: 'كرة', icon: '⚽' }, { word: 'مكعب', icon: '🧊' }
  ],
  'الألوان': [
    { word: 'أحمر', icon: '🔴' }, { word: 'أزرق', icon: '🔵' }, { word: 'أصفر', icon: '🟡' },
    { word: 'أخضر', icon: '🟢' }, { word: 'برتقالي', icon: '🟠' }, { word: 'بنفسجي', icon: '🟣' },
    { word: 'وردي', icon: '💗' }, { word: 'بني', icon: '🟤' }, { word: 'رمادي', icon: '🔘' },
    { word: 'أبيض', icon: '⚪' }, { word: 'أسود', icon: '⚫' }, { word: 'نحاسي', icon: '🟠' },
    { word: 'فيروزي', icon: '💎' }, { word: 'ذهبي', icon: '✨' }, { word: 'فضي', icon: '🔘' }
  ],
  'الفاكهة': [
    { word: 'تفاحة', icon: '🍎' }, { word: 'موز', icon: '🍌' }, { word: 'برتقال', icon: '🍊' },
    { word: 'عنب', icon: '🍇' }, { word: 'فراولة', icon: '🍓' }, { word: 'بطيخ', icon: '🍉' },
    { word: 'مانجو', icon: '🥭' }, { word: 'أناناس', icon: '🍍' }, { word: 'كمثرى', icon: '🍐' },
    { word: 'خوخ', icon: '🍑' }, { word: 'كرز', icon: '🍒' }, { word: 'ليمون', icon: '🍋' },
    { word: 'جريب فروت', icon: '🍊' }, { word: 'رمان', icon: '🍎' }, { word: 'توت', icon: '🫐' }
  ],
  'الخضروات': [
    { word: 'جزر', icon: '🥕' }, { word: 'طماطم', icon: '🍅' }, { word: 'خيار', icon: '🥒' },
    { word: 'فلفل', icon: '🫑' }, { word: 'بصل', icon: '🧅' }, { word: 'ثوم', icon: '🧄' },
    { word: 'بطاطس', icon: '🥔' }, { word: 'كوسا', icon: '🥒' }, { word: 'باذنجان', icon: '🍆' },
    { word: 'قرنبيط', icon: '🥦' }, { word: 'سبانخ', icon: '🍃' }, { word: 'خس', icon: '🥬' },
    { word: 'فجل', icon: '🥕' }, { word: 'كراث', icon: '🧅' }, { word: 'قرع', icon: '🎃' }
  ],
  'الحيوانات': [
    { word: 'أسد', icon: '🦁' }, { word: 'نمر', icon: '🐅' }, { word: 'فيل', icon: '🐘' },
    { word: 'زرافة', icon: '🦒' }, { word: 'حمار', icon: '🐴' }, { word: 'حصان', icon: '🐎' },
    { word: 'بقرة', icon: '🐄' }, { word: 'خروف', icon: '🐑' }, { word: 'ماعز', icon: '🐐' },
    { word: 'قرد', icon: '🐒' }, { word: 'ذئب', icon: '🐺' }, { word: 'ثعلب', icon: '🦊' },
    { word: 'دب', icon: '🐻' }, { word: 'غزال', icon: '🦌' }, { word: 'ناقة', icon: '🐫' }
  ],
  'النباتات': [
    { word: 'ورد', icon: '🌹' }, { word: 'ياسمين', icon: '🌼' }, { word: 'نخلة', icon: '🌴' },
    { word: 'شجرة', icon: '🌳' }, { word: 'زهرة', icon: '🌸' }, { word: 'عشب', icon: '🌿' },
    { word: 'أزهار', icon: '🌺' }, { word: 'بابونج', icon: '🌼' }, { word: 'نعناع', icon: '🍃' },
    { word: 'ريحان', icon: '🌱' }, { word: 'صبار', icon: '🌵' }, { word: 'خيزران', icon: '🎋' },
    { word: 'سرخس', icon: '🌿' }, { word: 'طحلب', icon: '🪴' }, { word: 'قرنفل', icon: '🌸' }
  ],
  'أعضاء الجسم': [
    { word: 'رأس', icon: '👤' }, { word: 'عين', icon: '👁️' }, { word: 'أنف', icon: '👃' },
    { word: 'فم', icon: '👄' }, { word: 'أذن', icon: '👂' }, { word: 'يد', icon: '✋' },
    { word: 'قدم', icon: '🦶' }, { word: 'قلب', icon: '🫀' }, { word: 'رئة', icon: '🫁' },
    { word: 'كبد', icon: '🧬' }, { word: 'كلية', icon: '🧬' }, { word: 'معدة', icon: '🫃' },
    { word: 'أمعاء', icon: '🧬' }, { word: 'عظام', icon: '🦴' }, { word: 'جلد', icon: '🧴' }
  ],
  'الأثاث': [
    { word: 'كرسي', icon: '🪑' }, { word: 'طاولة', icon: '🪑' }, { word: 'سرير', icon: '🛏️' },
    { word: 'خزانة', icon: '🗄️' }, { word: 'رف كتب', icon: '📚' }, { word: 'سجادة', icon: '🧶' },
    { word: 'ستارة', icon: '🪟' }, { word: 'مرآة', icon: '🪞' }, { word: 'ساعة', icon: '🕰️' },
    { word: 'مصباح', icon: '💡' }, { word: 'مكتب', icon: '🪑' }, { word: 'أريكة', icon: '🛋️' },
    { word: 'دولاب', icon: '🗄️' }, { word: 'طاولة جانبية', icon: '🪑' }, { word: 'شماعة', icon: '🧥' }
  ],
  'الحشرات': [
    { word: 'نحلة', icon: '🐝' }, { word: 'فراشة', icon: '🦋' }, { word: 'ذبابة', icon: '🪰' },
    { word: 'بعوضة', icon: '🪟' }, { word: 'نملة', icon: '🐜' }, { word: 'خنفساء', icon: '🪲' },
    { word: 'صرصور', icon: '🪳' }, { word: 'جندب', icon: '🦗' }, { word: 'يعسوب', icon: '🪰' },
    { word: 'دعسوقة', icon: '🐞' }, { word: 'أبو مقص', icon: '🪲' }, { word: 'نمل أبيض', icon: '🐜' },
    { word: 'برغوث', icon: '🐜' }, { word: 'قراد', icon: '🪲' }, { word: 'عنكبوت', icon: '🕷️' }
  ],
  'الطيور': [
    { word: 'عصفور', icon: '🐦' }, { word: 'حمامة', icon: '🕊️' }, { word: 'غراب', icon: '🐦' },
    { word: 'نسر', icon: '🦅' }, { word: 'صقر', icon: '🦅' }, { word: 'بومة', icon: '🦉' },
    { word: 'بطريق', icon: '🐧' }, { word: 'بلبل', icon: '🐦' }, { word: 'طاووس', icon: '🦚' },
    { word: 'نعامة', icon: '🦩' }, { word: 'بطة', icon: '🦆' }, { word: 'دجاجة', icon: '🐔' },
    { word: 'وروار', icon: '🐦' }, { word: 'هدهد', icon: '🐦' }, { word: 'باز', icon: '🦅' }
  ]
};
const VOCAB_CATEGORIES = Object.keys(VOCAB_LISTS);
/* ─── [END SEC-06] ─── */


/* ─── [SEC-07] البيانات الثابتة — أنواع الجلسات ─── */
const SESSION_TYPES = [
  { id: 1, name: 'الحرف مجرداً', icon: '🔊' },
  { id: 2, name: 'الحرف مع الحركات', icon: '📖' },
  { id: 3, name: 'الحرف في كلمات', icon: '📝' },
  { id: 4, name: 'الحرف في جمل', icon: '✍️' }
];
/* ─── [END SEC-07] ─── */


/* ─── [SEC-08] البيانات الثابتة — خيارات الأدوات ─── */
const TOOLS_OPTIONS = [
  'بطاقات تعليمية', 'مرآة', 'ألعاب تفاعلية', 'تطبيق إلكتروني',
  'أقلام وأوراق', 'صور ومجسمات', 'لوحة الكتابة', 'أخرى'
];
/* ─── [END SEC-08] ─── */


/* ─── [SEC-09] البيانات الثابتة — خيارات المخارج ─── */
const PLACE_OPTIONS = [
  'شفوي (ب، م، و، ف)',
  'أسناني لثوي (ت، ث، د، ذ، ر، ز، س، ش، ص، ض، ط، ظ، ل، ن)',
  'لهوي (ج، ك، ق، ي)',
  'حلقي (أ، هـ، ع، ح، خ، غ)'
];
/* ─── [END SEC-09] ─── */


/* ─── [SEC-10] البيانات الثابتة — خيارات الطرق ─── */
const METHOD_OPTIONS = [
  'التكرار والمحاكاة', 'التدريب بالمرآة', 'الأنشطة الحركية',
  'الاستماع والتكرار', 'التمييز السمعي', 'الألعاب التعليمية', 'القصص والصور'
];
/* ─── [END SEC-10] ─── */


/* ─── [SEC-11] البيانات الثابتة — أنواع العيوب ─── */
const DISORDER_TYPES = [
  'طبيعي', 'إبدال', 'تشويه', 'حذف', 'إضافة', 'قلب', 'خنف',
  'لجلجة', 'تأتأة / تلعثم', 'حبسة', 'بحة صوتية',
  'خشونة الصوت', 'نعومة الصوت', 'بطء في الكلام',
  'سرعة في الكلام', 'كلام طفولي'
];

const DISORDER_DEFINITIONS = {
  'طبيعي': 'النطق سليم وصحيح.',
  'إبدال': 'استبدال حرف بحرف آخر، مثل نطق (س) بدلاً من (ث).',
  'تشويه': 'نطق الحرف بشكل مشوه وغير دقيق.',
  'حذف': 'حذف حرف من الكلمة، مثل قول (باب) بدلاً من (بابا).',
  'إضافة': 'إضافة حرف زائد في الكلمة.',
  'قلب': 'عكس ترتيب الحروف أو المقاطع داخل الكلمة.',
  'خنف': 'نطق الحرف بصوت أنفي مفرط.',
  'لجلجة': 'عدم وضوح الكلام بسبب سرعة أو عيوب في ترتيب الكلمات.',
  'تأتأة / تلعثم': 'تكرار أو توقف غير إرادي في الكلام.',
  'حبسة': 'فقدان القدرة على الكلام أو فهمه بسبب إصابة دماغية.',
  'بحة صوتية': 'خشونة في الصوت نتيجة مشاكل في الأحبال الصوتية.',
  'خشونة الصوت': 'صوت خشن وغير صافٍ.',
  'نعومة الصوت': 'صوت ضعيف جداً أو هامس.',
  'بطء في الكلام': 'بطء غير طبيعي في وتيرة الكلام.',
  'سرعة في الكلام': 'سرعة مفرطة في الكلام.',
  'كلام طفولي': 'استخدام أنماط كلام غير ناضجة مقارنة بالعمر.'
};
/* ─── [END SEC-11] ─── */


/* ─── [SEC-12] قاعدة بيانات الحروف المحلية (Fallback) ─── */
const LETTER_DATABASE = {
  'ر': {
    place: 'طرف اللسان مع اللثة العليا',
    vowels: { fatha: 'رَ', damma: 'رُ', kasra: 'رِ', sukoon: 'رْ' },
    words: { start: ['رَسَمَ', 'رَجُل', 'رِمَال'], middle: ['شَجَرَة', 'مَرْكَب', 'جَرَس'], end: ['قَمَر', 'بَحْر', 'مَطَر'] },
    sentences: ['رَسَمَ رَامِي رُمَّاناً.', 'يَسِيرُ المَرْكَبُ فِي البَحْرِ.', 'قَرَأَ طَارِقٌ عَنِ القَمَرِ.']
  },
  'ب': {
    place: 'انطباق الشفتين',
    vowels: { fatha: 'بَ', damma: 'بُ', kasra: 'بِ', sukoon: 'بْ' },
    words: { start: ['بَاب', 'بَيْت', 'بَقَرَة'], middle: ['جَبَل', 'حَبْل', 'مَكْتَب'], end: ['عِنَب', 'كَلْب', 'حَلِيب'] },
    sentences: ['بَنَى بَاسِمٌ بَيْتاً.', 'أَكَلَ بَدْرٌ العِنَبَ.', 'الكَلْبُ عِنْدَ البَابِ.']
  }
};
/* ─── [END SEC-12] ─── */


/* ─── [SEC-13] دالة الهدف الافتراضي ─── */
function getDefaultGoal(letter, type) {
  const names = {
    1: `نطق حرف (${letter}) بشكل مجرد`,
    2: `نطق حرف (${letter}) مع الحركات (فتحة، ضمة، كسرة، سكون)`,
    3: `نطق حرف (${letter}) في مواقع مختلفة من الكلمة`,
    4: `نطق حرف (${letter}) في جمل بسيطة`
  };
  return names[type] || `تدريب حرف (${letter})`;
}
/* ─── [END SEC-13] ─── */


/* ═══════════════════════════════════════════════════════════
   نهاية الجزء 1/6
   ═══════════════════════════════════════════════════════════ */


/* ═══════════════════════════════════════════════════════════
   ✅ إصلاح الخطأ #4: تصدير البيانات الثابتة إلى window
   (تحتاجها ai-features.js)
   ═══════════════════════════════════════════════════════════ */
window.LETTER_GROUPS = LETTER_GROUPS;
window.ALL_LETTERS = ALL_LETTERS;
window.alphabetData = alphabetData;
window.letterTitleMap = letterTitleMap;
window.VOCAB_LISTS = VOCAB_LISTS;
window.VOCAB_CATEGORIES = VOCAB_CATEGORIES;
window.SESSION_TYPES = SESSION_TYPES;
window.TOOLS_OPTIONS = TOOLS_OPTIONS;
window.PLACE_OPTIONS = PLACE_OPTIONS;
window.METHOD_OPTIONS = METHOD_OPTIONS;
window.DISORDER_TYPES = DISORDER_TYPES;
window.DISORDER_DEFINITIONS = DISORDER_DEFINITIONS;
window.LETTER_DATABASE = LETTER_DATABASE;
window.getDefaultGoal = getDefaultGoal;
/* ─── [END تصدير البيانات الثابتة] ─── */
/* ═══════════════════════════════════════════════════════════
   الجزء 2/6 — الصوت + التسجيل + التحليل + الحالة + التنبيهات
   ═══════════════════════════════════════════════════════════ */


/* ─── [SEC-14] النطق الصوتي — Speech Synthesis ─── */
function speakText(text) {
  if (!('speechSynthesis' in window)) {
    showToast('❌ المتصفح لا يدعم خاصية النطق الصوتي.');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.8;
    window.speechSynthesis.speak(utterance);
  } catch (e) {
    console.error('خطأ في النطق:', e);
    showToast('❌ حدث خطأ أثناء محاولة النطق.');
  }
}
window.speakText = speakText;
/* ─── [END SEC-14] ─── */


/* ─── [SEC-15] التسجيل الصوتي — Voice Recording ─── */
async function startRecording(targetText, callback, maxSeconds = 5) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast('❌ التعرف الصوتي غير مدعوم في هذا المتصفح. استخدم Chrome.');
    if (callback) callback(null, null, null);
    return;
  }

  let timerDisplay = document.getElementById('recordingTimer');
  if (!timerDisplay) {
    timerDisplay = document.createElement('div');
    timerDisplay.id = 'recordingTimer';
    timerDisplay.style.cssText = 'position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#1E2A47;color:white;padding:10px 20px;border-radius:50px;font-size:18px;font-weight:bold;z-index:9999;display:flex;align-items:center;gap:10px;box-shadow:0 8px 20px rgba(0,0,0,0.3);';
    document.body.appendChild(timerDisplay);
  }

  let secondsLeft = maxSeconds;
  timerDisplay.innerHTML = `⏱️ ${secondsLeft} ثواني`;
  const timerInterval = setInterval(() => {
    secondsLeft--;
    if (secondsLeft >= 0) timerDisplay.innerHTML = `⏱️ ${secondsLeft} ثواني`;
    if (secondsLeft <= 0) {
      clearInterval(timerInterval);
      recognition.stop();
    }
  }, 1000);

  let finished = false;
  function finish(result, analysis, audioUrl) {
    if (finished) return;
    finished = true;
    clearInterval(timerInterval);
    if (timerDisplay) timerDisplay.remove();
    if (callback) callback(result, analysis, audioUrl);
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'ar-SA';
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript.trim();
    const analysis = analyzePronunciation(targetText, transcript);
    finish(transcript, analysis, null);
  };

  recognition.onerror = (event) => {
    let msg = '❌ خطأ: ';
    if (event.error === 'not-allowed') msg += 'لم تمنح صلاحية الميكروفون.';
    else if (event.error === 'no-speech') msg += 'لم يتم التقاط صوت. حاول مرة أخرى.';
    else msg += event.error;
    showToast(msg);
    finish(null, null, null);
  };

  recognition.onend = () => finish(null, null, null);

  try {
    recognition.start();
    showToast('🎤 جاري الاستماع... تحدث الآن');
  } catch (e) {
    showToast('❌ تعذر بدء التسجيل: ' + e.message);
    finish(null, null, null);
  }
}
window.startRecording = startRecording;


/* ─── [SEC-15-B] تسجيل الحروف المنفردة — MediaRecorder ─── */
/* السبب: SpeechRecognition لا يستطيع التعرف على حرف عربي مفرد */
async function startLetterRecording(letter, callback, maxSeconds = 3) {

  // 1) التحقق من دعم المتصفح
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('❌ المتصفح لا يدعم التسجيل الصوتي.');
    if (callback) callback(null, null, null);
    return;
  }
  if (typeof MediaRecorder === 'undefined') {
    showToast('❌ MediaRecorder غير مدعوم في هذا المتصفح.');
    if (callback) callback(null, null, null);
    return;
  }

  let stream = null;
  let mediaRecorder = null;
  const chunks = [];
  let finished = false;
  let transcriptResult = null;
  let analysisResult = null;

  // 2) شاشة المؤقّت
  let timerDisplay = document.getElementById('recordingTimer');
  if (!timerDisplay) {
    timerDisplay = document.createElement('div');
    timerDisplay.id = 'recordingTimer';
    timerDisplay.style.cssText = 'position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#1E2A47;color:white;padding:10px 20px;border-radius:50px;font-size:18px;font-weight:bold;z-index:9999;display:flex;align-items:center;gap:10px;box-shadow:0 8px 20px rgba(0,0,0,0.3);';
    document.body.appendChild(timerDisplay);
  }

  // 3) دالة الإنهاء (تُستدعى مرة واحدة فقط)
  function finish(audioUrl) {
    if (finished) return;
    finished = true;
    if (timerDisplay && timerDisplay.parentNode) timerDisplay.remove();
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (callback) callback(transcriptResult, analysisResult, audioUrl);
  }

  // 4) طلب الميكروفون
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    showToast('❌ تعذر الوصول للميكروفون: ' + err.message);
    finish(null);
    return;
  }

  // 5) إنشاء المسجّل
  try {
    mediaRecorder = new MediaRecorder(stream);
  } catch (err) {
    showToast('❌ تعذر إنشاء المسجل: ' + err.message);
    if (stream) stream.getTracks().forEach(t => t.stop());
    finish(null);
    return;
  }

  // 6) جمع البيانات الصوتية
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  mediaRecorder.onstop = () => {
    const blob = new Blob(chunks, { type: 'audio/webm' });
    const url = URL.createObjectURL(blob);
    finish(url);
  };

  mediaRecorder.onerror = (e) => {
    console.error('MediaRecorder error:', e);
    finish(null);
  };

  // 7) محاولة التعرف على الكلام في الخلفية (اختياري — قد ينجح أو لا)
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;

  if (SpeechRecognition) {
    try {
      recognition = new SpeechRecognition();
      recognition.lang = 'ar-SA';
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        transcriptResult = event.results[0][0].transcript.trim();
        analysisResult = analyzePronunciation(letter, transcriptResult);
      };
      recognition.onerror = () => { /* تجاهل — لا نعتمد عليه */ };
      recognition.start();
    } catch (e) {
      recognition = null;
    }
  }

  // 8) بدء التسجيل الفعلي
  mediaRecorder.start();
  showToast('🎤 جاري الاستماع... تحدث الآن');

  // 9) المؤقّت + الإيقاف التلقائي
  let secondsLeft = maxSeconds;
  timerDisplay.innerHTML = `⏱️ ${secondsLeft} ثواني`;
  const timerInterval = setInterval(() => {
    secondsLeft--;
    if (secondsLeft >= 0) timerDisplay.innerHTML = `⏱️ ${secondsLeft} ثواني`;
    if (secondsLeft <= 0) {
      clearInterval(timerInterval);
      try { mediaRecorder.stop(); } catch (e) {}
      if (recognition) { try { recognition.stop(); } catch (e) {} }
    }
  }, 1000);
}
window.startLetterRecording = startLetterRecording;


/* ─── [SEC-15-C] تحويل Blob إلى Base64 (لحفظ التسجيلات) ─── */
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
window.blobToBase64 = blobToBase64;
/* ─── [END SEC-15-C] ─── */

/* ─── [SEC-16] تحليل النطق — Levenshtein + Disorder Detection ─── */
function levenshteinDistance(a, b) {
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = a[j - 1] === b[i - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[b.length][a.length];
}

function analyzePronunciation(targetText, transcript) {
  const normalize = (str) => str.replace(/[\u064B-\u0652]/g, '').trim();
  const target = normalize(targetText);
  const spoken = normalize(transcript);

  if (!target || !spoken) {
    return { isMatch: false, disorderType: 'غير واضح', detail: 'الصوت غير واضح أو لم يتم التعرف عليه.', similarityPercent: 0 };
  }

  if (target === spoken) {
    return { isMatch: true, disorderType: 'طبيعي', detail: '', similarityPercent: 100 };
  }

  const distance = levenshteinDistance(target, spoken);
  const maxLen = Math.max(target.length, spoken.length);
  const similarityPercent = Math.round((1 - distance / maxLen) * 100);

  if (similarityPercent < 50) {
    return { isMatch: false, disorderType: 'تشويه', detail: 'النطق غير واضح أو مشوه بشكل كبير', similarityPercent };
  }

  if (spoken.length > target.length) {
    return { isMatch: false, disorderType: 'إضافة', detail: `تمت إضافة حروف: ${spoken.slice(target.length)}`, similarityPercent };
  }
  if (spoken.length < target.length) {
    return { isMatch: false, disorderType: 'حذف', detail: `تم حذف حروف: ${target.slice(spoken.length)}`, similarityPercent };
  }

  const similarLetters = {
    'ر': ['ل', 'ز', 'ذ'], 'ب': ['م', 'ف', 'و'], 'ت': ['ث', 'د', 'ذ'],
    'ث': ['ت', 'س', 'ذ'], 'ج': ['ح', 'خ', 'ق'], 'ح': ['خ', 'ج', 'ه'],
    'خ': ['ح', 'ج', 'غ'], 'د': ['ذ', 'ت', 'ظ'], 'ذ': ['د', 'ز', 'ظ'],
    'ز': ['ر', 'ذ', 'س'], 'س': ['ش', 'ص', 'ز'], 'ش': ['س', 'ص', 'ج'],
    'ص': ['س', 'ض', 'ش'], 'ض': ['ص', 'ظ', 'د'], 'ط': ['ظ', 'ت', 'ض'],
    'ظ': ['ط', 'ض', 'ذ'], 'ع': ['أ', 'غ', 'ح'], 'غ': ['ع', 'خ', 'ق'],
    'ف': ['ب', 'ق', 'م'], 'ق': ['ك', 'غ', 'ف'], 'ك': ['ق', 'ج', 'ل'],
    'ل': ['ر', 'ن', 'ك'], 'م': ['ن', 'ب', 'و'], 'ن': ['م', 'ل', 'ر'],
    'هـ': ['ح', 'أ', 'ع'], 'و': ['ي', 'ب', 'م'], 'ي': ['و', 'ل', 'ن']
  };

  for (let i = 0; i < target.length; i++) {
    const tChar = target[i];
    const sChar = spoken[i];
    if (tChar !== sChar) {
      const possible = similarLetters[tChar] || [];
      if (possible.includes(sChar)) {
        return { isMatch: false, disorderType: 'إبدال', detail: `إبدال حرف (${tChar}) بـ (${sChar})`, similarityPercent };
      } else {
        return { isMatch: false, disorderType: 'إبدال', detail: `إبدال غير نمطي: (${tChar}) -> (${sChar})`, similarityPercent };
      }
    }
  }

  return { isMatch: false, disorderType: 'تشويه', detail: 'النطق غير دقيق', similarityPercent };
}
window.analyzePronunciation = analyzePronunciation;
window.levenshteinDistance = levenshteinDistance;
/* ─── [END SEC-16] ─── */


/* ─── [SEC-17] حالة التطبيق — Application State ─── */
let state = {
  view: 'home',
  user: null,
  role: null,
  isGuest: false,          // إضافة حالة الزائر
  targetTeacherId: null,   // إضافة معرف المعلم المطلوب للمدير
  targetTeacherAliasIds: [], // معرفات مستندات مكررة لنفس إيميل المعلم
  schoolOversight: false,  // دخول تفاصيل الاطلاع من لوحة المدرسة نفسها
  myStudents: [],
  freeStudents: [],
  schoolName: null,
  schoolCity: null,
  currentStudent: null,
  diagEval: {},
  currentSession: null,
  currentVocabCategory: null,
  comprehensive: {
    hearing: 'normal', hearingAid: 'none', vision: 'normal', movement: 'none',
    attention: 'stable', comprehension: 'normal', physical: 'normal',
    psychological: 'stable', scans: 'none', surgeries: 'none',
    scanDetails: '', surgeryDetails: ''
  }
};

let iepPrintArea = null;

// مدير المدرسة حسابه معلم في الخلفية، لكن واجهته لوحة المدرسة وملفه فقط.
// مدير المنصة مستثنى تمامًا ولو كان عنده managedSchool.
function isSuperAdminUser() {
  return !!(state.user && state.user.email === 'manarat.alnutq@gmail.com');
}
function isSchoolManagerOnly() {
  return !!(state.user && !isSuperAdminUser() && state.role === 'teacher'
    && typeof state.managedSchool === 'string' && state.managedSchool.trim() !== '');
}
// تفاصيل الاطلاع التي تفتحها لوحة المدرسة لمعلميها وطلابها؛
// لا تُفتح برابط مباشر دون المرور بلوحة المدرسة.
const SCHOOL_OVERSIGHT_VIEWS = ['sessions-log', 'teacher-achievement', 'speech-sessions', 'single-session', 'achievement', 'student-achievement-list', 'iep-session', 'iep-single-student', 'parent-guide'];
function guardSchoolManagerView() {
  if (!isSchoolManagerOnly()) return false;
  if (state.view === 'school-dashboard' || state.view === 'student-profile') return false;
  if (state.schoolOversight && SCHOOL_OVERSIGHT_VIEWS.includes(state.view)) return false;
  state.view = 'school-dashboard';
  state.schoolOversight = false;
  showToast('حسابك مكلّف بإدارة المدرسة، فتظهر لك لوحة المدرسة وملفك الشخصي فقط.');
  return true;
}
// مستندات مكررة لنفس إيميل المعلم: تُعرض بطاقة واحدة، وتُجلب
// جلساته وإنجازه وطلابه من كل معرفاته حتى لا تختفي بياناته.
function getTargetTeacherIds() {
  return [...new Set([state.targetTeacherId, ...(state.targetTeacherAliasIds || [])].filter(Boolean))];
}
function isViewingOtherTeacher() {
  return getTargetTeacherIds().some(id => id !== state.user.uid);
}
let toastTimer = null;
let diagnosticAudio = { letters: {}, words: {} };
/* ─── [END SEC-17] ─── */


/* ─── [SEC-18] التنبيهات — Toast + Notification ─── */
function showToast(msg) {
  const oldToast = document.querySelector('.toast');
  if (oldToast) oldToast.remove();

  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  
  t.style.cssText = `
    position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
    background: #1E2A47; color: white; padding: 14px 28px; border-radius: 50px;
    font-weight: 600; font-size: 15px; z-index: 99999;
    box-shadow: 0 10px 30px rgba(0,0,0,0.3); animation: slideUp 0.3s ease;
    max-width: 90%; text-align: center;
  `;

  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.style.opacity = '0'; t.style.transition = 'opacity 0.5s';
    setTimeout(() => t.remove(), 500);
  }, 3000);
}
window.showToast = showToast;

function showNotification(message, type = 'info') {
  let container = document.getElementById('notificationContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'notificationContainer';
    container.className = 'notification-container';
    document.body.appendChild(container);
  }
  const notification = document.createElement('div');
  notification.className = `notification-item ${type}`;
  notification.textContent = message;
  container.appendChild(notification);
  setTimeout(() => {
    notification.style.opacity = '0';
    notification.style.transition = 'opacity 0.5s';
    setTimeout(() => notification.remove(), 500);
  }, 4000);
}
window.showNotification = showNotification;

// ✅ دالة التأكيد المخصصة (بدلاً من confirm المزعجة)
window.customConfirm = function(title, message, onConfirm, onCancel) {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px;';
  modal.innerHTML = `
    <div style="background:white;padding:25px;border-radius:20px;max-width:400px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.3);">
      <div style="font-size:50px;margin-bottom:15px;">⚠️</div>
      <h3 style="margin:0 0 10px 0;color:#1E2A47;font-size:18px;">${title}</h3>
      <p style="margin:0 0 20px 0;color:#6B7A99;font-size:14px;">${message}</p>
      <div style="display:flex;gap:10px;justify-content:center;">
        <button id="customConfirmBtn" style="background:#EF6F5B;color:white;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;">تأكيد</button>
        <button id="customCancelBtn" style="background:#F0F0F0;color:#333;border:none;border-radius:50px;padding:10px 24px;font-weight:bold;cursor:pointer;">إلغاء</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  modal.querySelector('#customConfirmBtn').onclick = () => { modal.remove(); if (onConfirm) onConfirm(); };
  modal.querySelector('#customCancelBtn').onclick = () => { modal.remove(); if (onCancel) onCancel(); };
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
};
/* ─── [END SEC-18] ─── */

/* ─── [SEC-19] إمكانية الوصول — Accessibility ─── */
function toggleHighContrast() {
  document.body.classList.toggle('high-contrast');
  localStorage.setItem('highContrast', document.body.classList.contains('high-contrast') ? 'on' : 'off');
  updateAccessibilityButtons();
}

function toggleLargerText() {
  document.body.classList.toggle('larger-text');
  localStorage.setItem('largerText', document.body.classList.contains('larger-text') ? 'on' : 'off');
  updateAccessibilityButtons();
}

function updateAccessibilityButtons() {
  const contrastBtn = document.getElementById('contrastToggleBtn');
  if (contrastBtn) {
    contrastBtn.style.background = document.body.classList.contains('high-contrast') ? '#00ffcc' : '';
    contrastBtn.style.color = document.body.classList.contains('high-contrast') ? '#000' : '';
  }
  const textBtn = document.getElementById('textToggleBtn');
  if (textBtn) {
    textBtn.style.background = document.body.classList.contains('larger-text') ? '#FFD700' : '';
    textBtn.style.color = document.body.classList.contains('larger-text') ? '#000' : '';
  }
}

function initAccessibility() {
  if (localStorage.getItem('highContrast') === 'on') document.body.classList.add('high-contrast');
  if (localStorage.getItem('largerText') === 'on') document.body.classList.add('larger-text');
  updateAccessibilityButtons();
}
/* ─── [END SEC-19] ─── */


/* ─── [SEC-20] حساب النقاط — Points Calculation ─── */
function calculateStudentPoints(studentData) {
  const diag = studentData?.diagnostic || {};
  let points = 0;
  ALL_LETTERS.forEach(letter => {
    const status = diag[letter]?.status || 'none';
    if (status === 'passed') points += 10;
    else if (status === 'trained') points += 5;
  });
  return points;
}
window.calculateStudentPoints = calculateStudentPoints;
/* ─── [END SEC-20] ─── */


/* ─── [SEC-21] الإحصائيات الأسبوعية — Weekly Stats ─── */
function getWeeklyStats(sessions) {
  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay() + 1);
  startOfWeek.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 7);

  const thisWeek = sessions.filter(s => {
    const sessionDate = new Date(s.date + 'T00:00:00');
    return sessionDate >= startOfWeek && sessionDate < endOfWeek;
  });

  const totalThisWeek = thisWeek.length;
  const evaluatedThisWeek = thisWeek.filter(s => s.evaluation && s.evaluation !== 'none');
  const avgSuccess = evaluatedThisWeek.length > 0
    ? Math.round(evaluatedThisWeek.reduce((sum, s) => sum + (s.successRate || 0), 0) / evaluatedThisWeek.length)
    : 0;

  const lettersTrained = {};
  thisWeek.forEach(s => {
    if (!lettersTrained[s.letter]) lettersTrained[s.letter] = 0;
    lettersTrained[s.letter]++;
  });

  return { totalThisWeek, evaluatedThisWeek: evaluatedThisWeek.length, avgSuccess, lettersTrained, startOfWeek, endOfWeek };
}
window.getWeeklyStats = getWeeklyStats;
/* ─── [END SEC-21] ─── */


/* ─── [SEC-22] ردود أنواع العيوب — Disorder Feedback ─── */
function getDisorderFeedback(disorderType) {
  const messages = {
    'طبيعي': '✅ ممتاز! النطق سليم.',
    'إبدال': '🔄 حاول نطق الحرف الأصلي بدلاً من استبداله بحرف آخر.',
    'تشويه': '🗣️ ركز على مخرج الحرف الصحيح وحاول مرة أخرى.',
    'حذف': '📝 حاول نطق الكلمة كاملة دون حذف أي حرف.',
    'إضافة': '✂️ تجنب إضافة حروف زائدة في الكلمة.',
    'قلب': '🔁 انتبه لترتيب الحروف في الكلمة.',
    'خنف': '👃 حاول تقليل الصوت الأنفي أثناء النطق.',
    'لجلجة': '📖 تحدث ببطء ووضوح.',
    'تأتأة / تلعثم': '🧘 خذ نفساً عميقاً وحاول النطق بهدوء.',
    'حبسة': '💬 استخدم جمل قصيرة وتدرب على التكرار.',
    'بحة صوتية': '💧 اشرب ماءً وحاول إخراج الصوت بلطف.',
    'خشونة الصوت': '🎵 حاول النطق بنبرة أوضح وأنعم.',
    'نعومة الصوت': '📢 ارفع صوتك قليلاً أثناء النطق.',
    'بطء في الكلام': '🐢 حاول زيادة سرعتك تدريجياً.',
    'سرعة في الكلام': '🐇 تحدث ببطء وخذ وقتك.',
    'كلام طفولي': '🧒 حاول استخدام أنماط كلام مناسبة لعمرك.'
  };
  return messages[disorderType] || '📌 استمر في التدريب وحاول مرة أخرى.';
}
window.getDisorderFeedback = getDisorderFeedback;
/* ─── [END SEC-22] ─── */


/* ─── [SEC-23] الشريط العلوي — Topbar Renderer (v4: أزرار متعددة الأدوار) ─── */
function renderTopbar(appContainer, title, sub, onBack) {
  const bar = document.createElement('div');
  bar.className = 'topbar';
  
  const isSuperAdmin = isSuperAdminUser();
  const isSchoolAdmin = state.managedSchool && state.managedSchool.trim() !== '';
  const managerOnly = isSchoolManagerOnly();
  const isTeacher = state.role === 'teacher';
  const isStudent = state.role === 'student';

  let userStatus = state.user
    ? `<span style="font-size:12px; color:var(--muted);">(${isSuperAdmin ? 'مدير عام' : isSchoolAdmin ? 'مدير مدرسة' : isTeacher ? 'معلم' : 'طالب'})</span>`
    : '';
    
  bar.innerHTML = `
    <div class="brand" id="brandHome">
      <div class="mark mark-logo"><img src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-logo-icon.webp" alt="شعار منارة النطق"></div>
      <div><h1>${title || 'منارة النطق'} ${userStatus}</h1><span>${sub || 'المنصة التدريبية المباشرة'}</span></div>
    </div>
    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
      <div class="accessibility-btns" style="display:flex; gap:6px; align-items:center;">
        <button class="btn-icon" id="contrastToggleBtn" title="تباين عالي" style="font-size:18px;">🌓</button>
        <button class="btn-icon" id="textToggleBtn" title="تكبير الخط" style="font-size:18px;">🔠</button>
      </div>
      <div class="nav-btns" id="navActions"></div>
    </div>
  `;
  
  bar.querySelector('#brandHome').onclick = () => { 
    state.view = isSuperAdmin ? 'admin-dashboard' : managerOnly ? 'school-dashboard' : isTeacher ? 'teacher-dashboard' : 'home'; 
    render(); 
  };
  
  const actions = bar.querySelector('#navActions');
  if (onBack) {
    const btnBack = document.createElement('button');
    btnBack.className = 'btn-nav';
    btnBack.innerHTML = 'رجوع ←';
    btnBack.onclick = onBack;
    actions.appendChild(btnBack);
  }
  
  if (state.user) {
    // زر لوحة المعلم (للمعلم العادي فقط؛ مدير المدرسة يرى لوحة المدرسة وملفه)
    if (!isSuperAdmin && isTeacher && !managerOnly) {
      const btnDash = document.createElement('button');
      btnDash.className = 'btn-nav';
      btnDash.textContent = 'لوحة المعلم';
      btnDash.onclick = () => { state.view = 'teacher-dashboard'; render(); };
      actions.appendChild(btnDash);
    }

    // زر لوحة المدرسة (يظهر فقط لمن لديه managedSchool)
    if (isSchoolAdmin) {
      const btnSchool = document.createElement('button');
      btnSchool.className = 'btn-nav';
      btnSchool.textContent = 'لوحة المدرسة';
      btnSchool.style.color = '#0891B2';
      btnSchool.onclick = () => { state.view = 'school-dashboard'; render(); };
      actions.appendChild(btnSchool);
    }

    const btnProfile = document.createElement('button');
    btnProfile.className = 'btn-nav';
    btnProfile.textContent = '👤 ملفي';
    btnProfile.onclick = () => { state.view = 'student-profile'; render(); };
    actions.appendChild(btnProfile);

    // زر لوحة المدير العام
    if (isSuperAdmin) {
      const btnAdmin = document.createElement('button');
      btnAdmin.className = 'btn-nav';
      btnAdmin.textContent = '👑 لوحة المدير العام';
      btnAdmin.onclick = () => { state.view = 'admin-dashboard'; render(); };
      actions.appendChild(btnAdmin);
    }
    
    const btnLogout = document.createElement('button');
    btnLogout.className = 'btn-nav';
    btnLogout.style.color = 'var(--coral)';
    btnLogout.textContent = 'خروج';
    btnLogout.onclick = async () => {
      try {
        if (iepPrintArea) { iepPrintArea.remove(); iepPrintArea = null; }
        await signOut(auth);
        state.user = null; state.role = null; state.managedSchool = null; state.schoolName = null; state.schoolCity = null; state.schoolOversight = false; state.targetTeacherId = null; state.targetTeacherAliasIds = [];
        state.currentStudent = null; state.myStudents = []; state.freeStudents = [];
        state.view = 'home';
        showToast('تم تسجيل الخروج بنجاح');
        render();
      } catch (e) { showToast('خطأ أثناء خروج الحساب'); }
    };
    actions.appendChild(btnLogout);
  } else {
    const btnLogin = document.createElement('button');
    btnLogin.className = 'btn-nav';
    btnLogin.textContent = 'تسجيل الدخول';
    btnLogin.onclick = () => { state.view = 'auth'; render(); };
    actions.appendChild(btnLogin);
  }
  appContainer.appendChild(bar);

  const contrastBtn = bar.querySelector('#contrastToggleBtn');
  if (contrastBtn) contrastBtn.onclick = toggleHighContrast;
  const textBtn = bar.querySelector('#textToggleBtn');
  if (textBtn) textBtn.onclick = toggleLargerText;
  updateAccessibilityButtons();
}
/* ─── [END SEC-23] ─── */


/* ─── [SEC-24] سياسة الخصوصية — Privacy Policy (v2.1 — متوافقة مع PDPL) ─── */

document.addEventListener('click', (e) => {
  if (e.target && e.target.id === 'privacyPolicyLink') {
    e.preventDefault();
    showPrivacyPolicy();
  }
});

function showPrivacyPolicy() {
  const existing = document.getElementById('privacyPolicyModal');
  if (existing) existing.remove();

  const modal = document.createElement('div');
  modal.id = 'privacyPolicyModal';
  modal.style.cssText = `
    position:fixed;top:0;left:0;right:0;bottom:0;
    background:rgba(0,0,0,0.65);
    display:flex;align-items:center;justify-content:center;
    z-index:99999;padding:10px;
    backdrop-filter:blur(2px);
  `;

  modal.innerHTML = `
    <div style="background:#fff;border-radius:20px;max-width:820px;width:100%;max-height:92vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,0.3);overflow:hidden;" dir="rtl">
      
      <div style="padding:20px 24px;background:linear-gradient(135deg,var(--mint-deep) 0%,#0891B2 100%);color:#fff;display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
        <div>
          <h2 style="margin:0;font-size:20px;">🔒 سياسة الخصوصية</h2>
          <p style="margin:4px 0 0;font-size:12px;opacity:0.9;">آخر تحديث: 2026-10-29 &nbsp;|&nbsp; الإصدار 2.1</p>
        </div>
        <button id="closePrivacyBtnTop" style="background:rgba(255,255,255,0.2);border:none;color:#fff;width:36px;height:36px;border-radius:50%;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;" aria-label="إغلاق">×</button>
      </div>

      <div style="padding:24px 28px;overflow-y:auto;flex:1;font-size:14px;line-height:1.85;color:#222;">
        
        <p style="background:#f0f7fa;padding:14px 16px;border-right:4px solid #0891B2;border-radius:6px;margin:0 0 20px;">
          نلتزم في منصة <strong>منارة النطق</strong> بحماية خصوصية مستخدمينا — خاصة الأطفال — ونلتزم بأحكام <strong>نظام حماية البيانات الشخصية السعودي (PDPL)</strong> ولوائحه التنفيذية.
        </p>

        <h3 style="color:var(--mint-deep);margin-top:20px;">1. المسؤول عن معالجة البيانات</h3>
        <p>المسؤول عن معالجة بياناتكم هو القائم على منصة "منارة النطق". للتواصل بشأن الخصوصية:</p>
        <ul style="padding-right:20px;">
          <li>البريد للخصوصية: <strong>privacy@alnutq.com</strong></li>
        </ul>

        <h3 style="color:var(--mint-deep);margin-top:20px;">2. البيانات التي نجمعها</h3>
        <p><strong>2.1 بيانات الهوية:</strong> الاسم، البريد الإلكتروني، الدور (معلم/طالب)، المدرسة.</p>
        <p><strong>2.2 بيانات الأطفال:</strong> لا تُجمع إلا <strong>بموافقة صريحة من ولي الأمر</strong> (parentConsent) موثقة بالنظام.</p>
        <p><strong>2.3 البيانات الصوتية (حساسة):</strong> تُسجل الأصوات بموافقة أبوية، وتُستخدم حصراً لقياس التقدم (مقارنة قبل/بعد)، ومراجعة المعلم، وإعداد التقارير.</p>
        <p><strong>2.4 البيانات التقنية:</strong> سجل الدخول وعنوان IP (لأغراض الأمان فقط).</p>

        <h3 style="color:var(--mint-deep);margin-top:20px;">3. الأساس القانوني للمعالجة</h3>
        <ul style="padding-right:20px;">
          <li><strong>الموافقة الصريحة:</strong> لبيانات الأطفال والتسجيلات الصوتية.</li>
          <li><strong>تنفيذ الخدمة:</strong> لتقديم خدمات التدريب والتشخيص.</li>
          <li><strong>المصلحة المشروعة:</strong> لتحسين المنصة وأمانها.</li>
        </ul>

        <h3 style="color:var(--mint-deep);margin-top:20px;">4. مشاركة البيانات مع أطراف ثالثة</h3>
        <p>نستخدم مزودي خدمات تقنية (معالجين) ملتزمين بحماية البيانات: <strong>Google Firebase</strong> (قاعدة البيانات)، <strong>Vercel</strong> (الاستضافة)، <strong>Cloudflare</strong> (الأمان).</p>
        <p><strong>لا نبيع بياناتكم، ولا نشاركها مع معلنين، ولا نستخدمها لتدريب نماذج AI عامة.</strong></p>

        <h3 style="color:var(--mint-deep);margin-top:20px;">5. مدة الاحتفاظ بالبيانات</h3>
        <ul style="padding-right:20px;">
          <li>بيانات الحساب: طالما الحساب نشط.</li>
          <li>التسجيلات الصوتية: سنة دراسية، تُحذف تلقائياً بعدها.</li>
          <li>بعد إغلاق الحساب: تُحذف البيانات خلال 90 يوماً.</li>
        </ul>

        <h3 style="color:var(--mint-deep);margin-top:20px;">6. حقوقكم (وفق PDPL)</h3>
        <p>يحق لكم: الوصول لبياناتكم، تصحيحها، طلب حذفها، الاعتراض على معالجتها، وسحب الموافقة في أي وقت. للتواصل: <strong>privacy@alnutq.com</strong> (خلال 30 يوماً كحد أقصى).</p>

        <h3 style="color:var(--mint-deep);margin-top:20px;">7. خصوصية الأطفال</h3>
        <p>لا يُسمح لأي طفل دون 18 عاماً بإنشاء حساب بنفسه؛ الحساب يُنشأ عبر المعلم/المدرسة. يمكن لولي الأمر في أي وقت طلب حذف التسجيلات والبيانات.</p>

        <h3 style="color:var(--mint-deep);margin-top:20px;">8. الشكاوى</h3>
        <p>يمكنكم تقديم شكوى إلى <strong>الهيئة السعودية للبيانات والذكاء الاصطناعي (SDAIA)</strong> عبر sdaia.gov.sa.</p>

        <p style="margin-top:24px;padding-top:16px;border-top:1px solid #eee;text-align:center;color:#999;font-size:12px;">© 2026 منصة منارة النطق — جميع الحقوق محفوظة.</p>
      </div>

      <div style="padding:14px 24px;border-top:1px solid #eee;background:#fafafa;display:flex;gap:10px;justify-content:flex-end;flex-shrink:0;">
        <button id="closePrivacyBtn" class="btn btn-primary" style="font-size:13px;">إغلاق</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);
  const closeFn = () => modal.remove();
  modal.querySelector('#closePrivacyBtnTop').onclick = closeFn;
  modal.querySelector('#closePrivacyBtn').onclick = closeFn;
  modal.onclick = (e) => { if (e.target === modal) closeFn(); };
}
/* ─── [END SEC-24] ─── */

/* ─── [SEC-25] التصيير الرئيسي — Main Renderer (v3: دعم لوحات الإدارة) ─── */
let renderDebounceTimer = null;
function render() {
  if (renderDebounceTimer) clearTimeout(renderDebounceTimer);
  renderDebounceTimer = setTimeout(() => {
    renderDebounceTimer = null;
    _actualRender();
  }, 50);
}

function _actualRender() {
  const app = document.getElementById('app');
  if (!app) return;
  guardSchoolManagerView();
  app.innerHTML = '';

  try {
    const currentUrl = new URL(window.location);
    let urlChanged = false;
    if (currentUrl.searchParams.get('view') !== state.view) {
      currentUrl.searchParams.set('view', state.view);
      urlChanged = true;
    }
    const needsStudent = ['diagnostic-session', 'speech-sessions', 'single-session', 'iep-single-student', 'achievement'];
    const currentStudentId = state.currentStudent ? state.currentStudent.id : null;
    if (needsStudent.includes(state.view) && currentStudentId) {
      if (currentUrl.searchParams.get('studentId') !== currentStudentId) {
        currentUrl.searchParams.set('studentId', currentStudentId);
        urlChanged = true;
      }
    } else {
      if (currentUrl.searchParams.has('studentId')) { currentUrl.searchParams.delete('studentId'); urlChanged = true; }
    }
    if (urlChanged) window.history.pushState({ view: state.view, studentId: currentStudentId }, '', currentUrl.toString());
  } catch (e) {}

  if (state.view === 'home') return renderHome(app);
  if (state.view === 'auth') return renderAuth(app);
  if (state.view === 'register') return renderRegister(app);
  if (state.view === 'reset-password') return renderResetPassword(app);
  if (state.view === 'approve-teacher') return renderApproveTeacher(app);
  
  if (state.view === 'admin-dashboard') return renderAdminDashboard(app);
  if (state.view === 'school-dashboard') return renderSchoolDashboard(app);
  
  if (state.view === 'teacher-dashboard') return renderTeacherDashboard(app);
  if (state.view === 'diagnostic-session') return renderDiagnosticSession(app);
  if (state.view === 'student-menu') return renderStudentMenu(app);
  if (state.view === 'speech-sessions') return renderSpeechSessions(app);
  if (state.view === 'single-session') return renderSingleSession(app);
  if (state.view === 'iep-session') return renderIEPSession(app);
  if (state.view === 'iep-single-student') return renderIEPSingleStudent(app);
  if (state.view === 'letter-display') return renderLetterDisplay(app);
  if (state.view === 'sessions-log') return renderSessionsLog(app);
  if (state.view === 'vocab-list') return renderVocabList(app);
  if (state.view === 'achievement') return renderAchievement(app);
  if (state.view === 'student-achievement-list') return renderStudentAchievementList(app);
  if (state.view === 'teacher-achievement') return renderTeacherAchievement(app);
  if (state.view === 'weekly-plan') return renderWeeklyPlan(app);
  if (state.view === 'games') return renderGames(app);
  if (state.view === 'parent-guide') return renderParentGuide(app);
  if (state.view === 'student-profile') return renderStudentProfile(app);
  if (state.view === 'letter-training') return renderLetterTraining(app);
}

window.addEventListener('popstate', (event) => {
  if (event.state && event.state.view) {
    state.view = event.state.view;
    render(); 
  }
});
window.render = render;
/* ─── [END SEC-25] ─── */



/* ═══════════════════════════════════════════════════════════
   نهاية الجزء 2/6
   ═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   الجزء 3/6 — المصادقة + لوحة المعلم
   ═══════════════════════════════════════════════════════════ */


/* ─── [SEC-26] دوال المصادقة واعتماد المعلمين — Authentication & Admin Approval (v6: إصلاح التوجيه) ─── */
function renderAuth(app) {
  renderTopbar(app, 'تسجيل الدخول', '', () => { state.view = 'home'; render(); });
  const card = document.createElement('div');
  card.className = 'auth-form';
  card.innerHTML = `
    <h2>تسجيل الدخول</h2>
    <input type="email" id="email" placeholder="البريد الإلكتروني">
    <input type="password" id="password" placeholder="كلمة المرور">
    <button class="btn btn-primary btn-block" id="loginBtn">دخول</button>
    <div class="auth-toggle">
      <span id="toRegister">إنشاء حساب جديد</span>
      <span id="toReset" style="margin-right:20px;">نسيت كلمة المرور؟</span>
    </div>
  `;
  const loginBtn = card.querySelector('#loginBtn');
  if (loginBtn) loginBtn.onclick = async () => {
    try {
      const email = document.getElementById('email').value.trim();
      const pass = document.getElementById('password').value;
      if (!email || !pass) return showToast('يرجى إدخال البريد وكلمة المرور');
      
      const res = await signInWithEmailAndPassword(auth, email, pass);
      state.user = res.user;
      await fetchUserData(res.user.uid);
      
      // ✅ التعديل: إعادة رسم الشاشة فوراً بعد جلب البيانات لتوجيه المعلم للوحته
      render(); 
      
    } catch (e) { 
      if (e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password' || e.code === 'auth/user-not-found') {
        showToast('⚠️ خطأ في البريد الإلكتروني أو كلمة المرور.');
      } else {
        showToast('خطأ في بيانات الدخول: ' + e.message); 
      }
    }
  };
  const toReg = card.querySelector('#toRegister');
  if (toReg) toReg.onclick = () => { state.view = 'register'; render(); };
  const toReset = card.querySelector('#toReset');
  if (toReset) toReset.onclick = () => { state.view = 'reset-password'; render(); };
  app.appendChild(card);
}

function renderRegister(app) {
  renderTopbar(app, 'إنشاء حساب', 'انضم للمنصة كمعلم أو طالب', () => { state.view = 'auth'; render(); });
  const card = document.createElement('div');
  card.className = 'auth-form';
  card.innerHTML = `
    <h2>حساب جديد</h2>
    <input type="text" id="fullName" placeholder="الاسم الكامل">
    <input type="email" id="email" placeholder="البريد الإلكتروني">
    <input type="password" id="password" placeholder="كلمة المرور">
    <select id="role">
      <option value="student">طالب</option>
      <option value="teacher">معلم (يتطلب اعتماد الإدارة)</option>
    </select>

    <!-- المدرسة كتابة حرة، والمدينة بجانبها حتى لا تلتبس المدارس المتشابهة الاسم -->
    <div id="schoolSection" style="margin-top:10px;">
      <div style="display:grid; grid-template-columns:2fr 1fr; gap:8px;">
        <div>
          <label for="schoolNameInput" style="display:block; font-size:13px; font-weight:bold; color:#334155; margin-bottom:6px;">🏫 اسم المدرسة</label>
          <input type="text" id="schoolNameInput" placeholder="مثال: مدرسة النور الابتدائية" autocomplete="off">
        </div>
        <div>
          <label for="schoolCityInput" style="display:block; font-size:13px; font-weight:bold; color:#334155; margin-bottom:6px;">📍 المدينة</label>
          <input type="text" id="schoolCityInput" list="knownCities" placeholder="مثال: حفر الباطن" autocomplete="off">
          <datalist id="knownCities">
        <option value="الرياض"></option>
        <option value="جدة"></option>
        <option value="مكة المكرمة"></option>
        <option value="المدينة المنورة"></option>
        <option value="الدمام"></option>
        <option value="الخبر"></option>
        <option value="الظهران"></option>
        <option value="الأحساء"></option>
        <option value="القطيف"></option>
        <option value="الجبيل"></option>
        <option value="حفر الباطن"></option>
        <option value="الخفجي"></option>
        <option value="النعيرية"></option>
        <option value="بقيق"></option>
        <option value="رأس تنورة"></option>
        <option value="تبوك"></option>
        <option value="حائل"></option>
        <option value="بريدة"></option>
        <option value="عنيزة"></option>
        <option value="الرس"></option>
        <option value="البكيرية"></option>
        <option value="الدوادمي"></option>
        <option value="المجمعة"></option>
        <option value="شقراء"></option>
        <option value="عفيف"></option>
        <option value="الخرج"></option>
        <option value="وادي الدواسر"></option>
        <option value="أبها"></option>
        <option value="خميس مشيط"></option>
        <option value="نجران"></option>
        <option value="جازان"></option>
        <option value="الباحة"></option>
        <option value="الطائف"></option>
        <option value="ينبع"></option>
        <option value="العلا"></option>
        <option value="ضباء"></option>
        <option value="الوجه"></option>
        <option value="أملج"></option>
        <option value="القريات"></option>
        <option value="عرعر"></option>
        <option value="رفحاء"></option>
        <option value="سكاكا"></option>
        <option value="دومة الجندل"></option>
        <option value="القنفذة"></option>
        <option value="الليث"></option>
        <option value="بيشة"></option>
        <option value="محايل عسير"></option>
        <option value="صبيا"></option>
        <option value="أبو عريش"></option>
          </datalist>
        </div>
      </div>
      <p id="schoolHint" style="margin:6px 0 0 0; font-size:12px; color:#64748B;">اكتب اسم المدرسة كاملًا ومدينتها بجانبه، حتى لا تلتبس بمدارس بنفس الاسم في مدن أخرى.</p>
    </div>

    <!-- قسم ولي الأمر (يظهر للطلاب فقط) -->
    <div id="parentSection" style="display:block; margin-top:10px; padding:15px; background:#F0F9FF; border-radius:12px; border:1px solid #BAE6FD;">
      <h4 style="margin:0 0 10px 0; color:#0284C7; font-size:14px;">👨‍👩‍👦 بيانات ولي الأمر والموافقة</h4>
      <input type="text" id="parentName" placeholder="اسم ولي الأمر" style="margin-bottom:8px;">
      <input type="email" id="parentEmail" placeholder="البريد الإلكتروني لولي الأمر" style="margin-bottom:12px;">
      
      <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer;">
        <input type="checkbox" id="parentConsentCheck" required style="margin-top:4px; width:18px; height:18px;">
        <span style="font-size:12px; line-height:1.5; color:#334155;">
          أوافق بصفتي ولي الأمر على جمع ومعالجة بيانات طفلي (بما في ذلك التسجيلات الصوتية والمرئية) لأغراض التدريب والتشخيص، وفقاً لسياسة الخصوصية.
        </span>
      </label>
    </div>

    <!-- تنبيه للمعلم -->
    <div id="teacherNotice" style="display:none; margin-top:10px; padding:15px; background:#FFF7ED; border-radius:12px; border:1px solid #FED7AA;">
      <p style="margin:0; font-size:13px; color:#9A3412;">
        ⚠️ <strong>تنبيه:</strong> حساب المعلم يتطلب موافقة المشرف. سيتم إرسال إشعار للإدارة لاعتماد حسابك.
      </p>
    </div>

    <!-- اتفاقية الاستخدام وإخلاء المسؤولية -->
    <div style="margin-top:15px; padding:10px; background:#F8FAFC; border-radius:8px; border:1px solid #E2E8F0;">
      <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer;">
        <input type="checkbox" id="termsCheck" required style="margin-top:4px; width:18px; height:18px;">
        <span style="font-size:12px; line-height:1.5; color:#334155;">
          أوافق على <a href="#" onclick="event.preventDefault(); showPrivacyPolicy();" style="color:#0284C7; text-decoration:underline;">سياسة الخصوصية</a> و <a href="#" onclick="event.preventDefault(); showTermsOfUse();" style="color:#0284C7; text-decoration:underline;">شروط الاستخدام</a>، وأقر بأن المنصة أداة تعليمية مساعدة ولا تغني عن التشخيص الطبي الرسمي، وأوافق على ميثاق السلوك: التواصل داخل المنصة فقط، ويُمنع تبادل أرقام الجوال والبريد الإلكتروني والروابط الخارجية مع أي طرف.
        </span>
      </label>
    </div>

    <button class="btn btn-primary btn-block" id="regBtn" style="margin-top:15px;">تسجيل الحساب</button>
  `;

  const roleSelect = card.querySelector('#role');
  const parentSection = card.querySelector('#parentSection');
  const teacherNotice = card.querySelector('#teacherNotice');
  const schoolHint = card.querySelector('#schoolHint');

  roleSelect.onchange = () => {
    if (roleSelect.value === 'teacher') {
      parentSection.style.display = 'none';
      teacherNotice.style.display = 'block';
      schoolHint.textContent = 'اكتب اسم مدرستك كاملًا ومدينتها بجانبه، حتى لا تلتبس بمدارس بنفس الاسم في مدن أخرى.';
    } else {
      parentSection.style.display = 'block';
      teacherNotice.style.display = 'none';
      schoolHint.textContent = 'اكتب اسم مدرسة الطالب كاملًا ومدينتها بجانبه، حتى يظهر لمعلمي مدرسته فقط.';
    }
  };

  const regBtn = card.querySelector('#regBtn');
  if (regBtn) regBtn.onclick = async () => {
    const name = document.getElementById('fullName').value.trim();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const role = roleSelect.value;
    const termsCheck = document.getElementById('termsCheck').checked;
    
    const schoolName = cleanSchoolName(document.getElementById('schoolNameInput').value);
    const schoolCity = cleanCityName(document.getElementById('schoolCityInput').value);
    const parentName = role === 'student' ? document.getElementById('parentName').value.trim() : '';
    const parentEmail = role === 'student' ? document.getElementById('parentEmail').value.trim() : '';
    const parentConsentCheck = role === 'student' ? document.getElementById('parentConsentCheck').checked : true;

    if (!email || !password) return showToast('يرجى ملء جميع الحقول المطلوبة');
    if (!schoolName) return showToast('⚠️ يرجى كتابة اسم المدرسة');
    if (!schoolCity) return showToast('⚠️ يرجى كتابة مدينة المدرسة');
    if (!termsCheck) return showToast('⚠️ يجب الموافقة على شروط الاستخدام وميثاق السلوك: التواصل داخل المنصة فقط، ويُمنع تبادل أرقام الجوال والبريد والروابط الخارجية');
    
    if (role === 'student') {
      if (!parentName || !parentEmail) return showToast('⚠️ يرجى إدخال بيانات ولي الأمر');
      if (!parentConsentCheck) return showToast('⚠️ يجب الحصول على موافقة ولي الأمر للتسجيل');
    }

    regBtn.disabled = true;
    regBtn.textContent = '⏳ جاري التسجيل...';

    try {
      const res = await createUserWithEmailAndPassword(auth, email, password);
      
      const userData = {
        fullName: name || 'مستخدم',
        role: role,
        schoolName: schoolName,
        schoolNameNormalized: normalizeSchoolName(schoolName),
        schoolCity: schoolCity,
        teacherId: null,
        diagnostic: {},
        ageGroup: '',
        parentName: parentName,
        conductAccepted: true,
        conductAcceptedAt: new Date().toISOString(),
        isApproved: role === 'teacher' ? false : true,
        ...(role === 'teacher' ? { status: 'pending' } : {}),
        termsAccepted: true,
        createdAt: new Date().toISOString()
      };

      if (role === 'student') {
        userData.parentConsent = {
          granted: true,
          grantedAt: new Date().toISOString(),
          grantedBy: 'التسجيل الذاتي (ولي الأمر)',
          version: '1.0'
        };
      }

      await setDoc(doc(db, "users", res.user.uid), userData);
      await setDoc(doc(db, "users", res.user.uid, "private", "contact"), {
        email: email,
        parentEmail: parentEmail || '',
        parentPhone: '',
        updatedAt: new Date().toISOString()
      });
      
      if (role === 'teacher') {
        const approvalLink = `${window.location.origin}/?view=approve-teacher&teacherUid=${res.user.uid}`;
        
        fetch("https://formsubmit.co/ajax/manarat.alnutq@gmail.com", {
          method: "POST",
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            _subject: "🔔 طلب انضمام معلم جديد - منارة النطق",
            "اسم المعلم": name || email,
            "المدرسة": schoolName,
            "المدينة": schoolCity,
            "البريد الإلكتروني": email,
            "رابط الاعتماد": approvalLink
          })
        }).catch(e => console.error('فشل إرسال الإيميل:', e));

        showToast('✅ تم التسجيل. تم إرسال طلبك للإدارة للاعتماد.');
        await signOut(auth);
        state.view = 'auth';
        render();
      } else {
        state.user = res.user; 
        state.role = role;
        state.view = 'student-menu';
        showToast('تم إنشاء الحساب بنجاح');
        render();
      }
      
    } catch (e) {
      if (e.code === 'auth/email-already-in-use') {
        showToast('⚠️ هذا البريد الإلكتروني مسجل مسبقاً. يرجى تسجيل الدخول أو استخدام بريد آخر.');
      } else if (e.code === 'auth/weak-password') {
        showToast('⚠️ كلمة المرور ضعيفة جداً. يجب أن تكون 6 أحرف على الأقل.');
      } else if (e.code === 'auth/invalid-email') {
        showToast('⚠️ صيغة البريد الإلكتروني غير صحيحة.');
      } else {
        showToast('فشل التسجيل: ' + e.message);
      }
      regBtn.disabled = false;
      regBtn.textContent = 'تسجيل الحساب';
    }
  };
  app.appendChild(card);
}

function renderResetPassword(app) {
  renderTopbar(app, 'استعادة كلمة المرور', '', () => { state.view = 'auth'; render(); });
  const card = document.createElement('div');
  card.className = 'auth-form';
  card.innerHTML = `
    <h2>نسيت كلمة المرور</h2>
    <p class="muted" style="text-align:center;">أدخل بريدك الإلكتروني لإرسال رابط إعادة تعيين كلمة المرور.</p>
    <input type="email" id="resetEmail" placeholder="البريد الإلكتروني">
    <button class="btn btn-primary btn-block" id="resetBtn">إرسال رابط إعادة التعيين</button>
    <div class="auth-toggle"><span id="backToLogin">العودة لتسجيل الدخول</span></div>
  `;
  const resetBtn = card.querySelector('#resetBtn');
  if (resetBtn) resetBtn.onclick = async () => {
    const email = card.querySelector('#resetEmail').value.trim();
    if (!email) return showToast('يرجى كتابة البريد الإلكتروني');
    try {
      await sendPasswordResetEmail(auth, email);
      showToast('تم إرسال رابط إعادة التعيين لبريدك الإلكتروني');
      state.view = 'auth';
      render();
    } catch (e) { showToast('تعذر الإرسال: تأكد من صحة البريد الإلكتروني'); }
  };
  const backBtn = card.querySelector('#backToLogin');
  if (backBtn) backBtn.onclick = () => { state.view = 'auth'; render(); };
  app.appendChild(card);
}

// ✅ نافذة شروط الاستخدام
function showTermsOfUse() {
  const modal = document.createElement('div');
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';
  modal.innerHTML = `
    <div style="background:white;padding:25px;border-radius:20px;max-width:600px;width:100%;max-height:85vh;overflow-y:auto;">
      <h3 style="margin-bottom:16px;color:var(--mint-deep);">شروط الاستخدام وإخلاء المسؤولية</h3>
      <div style="font-size:14px;line-height:1.8;margin-bottom:10px; color:#334155;">
        <ul style="list-style:disc; padding-right:20px; margin-bottom:12px;">
          <li><strong>طبيعة الخدمة:</strong> منصة "منارة النطق" هي أداة تعليمية مساعدة لتدريب النطق، <strong>ولا تغني بأي حال من الأحوال عن التشخيص الطبي أو العلاج</strong> لدى أخصائيي النطق والتخاطب المعتمدين.</li>
          <li><strong>استخدام الحساب:</strong> يجب استخدام الحساب من قبل المعلم أو ولي الأمر فقط، ويُمنع مشاركة بيانات الدخول مع أي طرف ثالث.</li>
          <li><strong>الملكية الفكرية:</strong> جميع محتويات المنصة وتصميمها هي ملكية فكرية محفوظة لمطور المنصة.</li>
          <li><strong>الاستخدام التجاري:</strong> يُمنع استخدام المنصة لأي أغراض تجارية دون إذن مسبق.</li>
          <li><strong>التعديلات:</strong> تحتفظ إدارة المنصة بحق تعديل هذه الشروط في أي وقت، ويُعد استمرار استخدام المنصة موافقة على التعديلات.</li>
        </ul>
      </div>
      <button class="btn btn-primary btn-block" id="closeTermsBtn" style="border-radius:50px;">موافق، إغلاق</button>
    </div>
  `;
  document.body.appendChild(modal);
  const closeBtn = modal.querySelector('#closeTermsBtn');
  if (closeBtn) closeBtn.onclick = () => modal.remove();
  modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
}

/* ─── [SEC-26-B] صفحة اعتماد المعلم (للمدير) ─── */
async function renderApproveTeacher(app) {
  renderTopbar(app, 'اعتماد حساب معلم', 'مراجعة طلب الانضمام للمنصة', () => { state.view = 'teacher-dashboard'; render(); });

  const urlParams = new URLSearchParams(window.location.search);
  const teacherUid = urlParams.get('teacherUid');

  const isAdmin = state.role === 'admin' || (state.user && state.user.email === 'manarat.alnutq@gmail.com');
  
  if (!isAdmin) {
    app.innerHTML = `<div class="card" style="text-align:center; padding:30px;">
      <h3 style="color:var(--coral);">⚠️ غير مصرح لك</h3>
      <p>هذه الصفحة مخصصة لإدارة المنصة فقط. يرجى تسجيل الدخول بحساب الإدارة المعتمد.</p>
    </div>`;
    return;
  }

  if (!teacherUid) {
    app.innerHTML = `<div class="card" style="text-align:center;"><p>رابط غير صالح.</p></div>`;
    return;
  }

  try {
    const docRef = doc(db, "users", teacherUid);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      app.innerHTML = `<div class="card" style="text-align:center;"><p>لم يتم العثور على المعلم.</p></div>`;
      return;
    }

    const teacherData = docSnap.data();
    try { const priv = await getDoc(doc(db, "users", teacherUid, "private", "contact")); if (priv.exists()) teacherData.email = priv.data().email || teacherData.email; } catch (e) {}

    const card = document.createElement('div');
    card.className = 'card';
    card.style.textAlign = 'center';
    card.innerHTML = `
      <div style="font-size:60px; margin-bottom:10px;">👨‍🏫</div>
      <h3 style="color:var(--mint-deep);">طلب انضمام معلم جديد</h3>
      <p style="font-size:16px;"><strong>الاسم:</strong> ${teacherData.fullName || 'غير محدد'}</p>
      <p style="font-size:16px;"><strong>البريد:</strong> ${teacherData.email || 'غير محدد'}</p>
      <p style="font-size:14px; color:#6B7A99;">تاريخ الطلب: ${teacherData.createdAt ? new Date(teacherData.createdAt).toLocaleDateString('ar-SA') : 'غير معروف'}</p>
      
      <div style="margin-top:20px;">
        ${teacherData.isApproved 
          ? '<span class="badge" style="background:#E8F5E9; color:#2E7D32; font-size:16px; padding:10px 20px;">✅ هذا الحساب معتمد مسبقاً</span>' 
          : '<button class="btn btn-success" id="approveBtn" style="border-radius:50px; padding:12px 40px; font-size:18px; font-weight:bold;">✅ موافقة وتفعيل الحساب</button>'
        }
      </div>
    `;
    app.appendChild(card);

    const approveBtn = card.querySelector('#approveBtn');
    if (approveBtn) {
      approveBtn.onclick = async () => {
        approveBtn.disabled = true;
        approveBtn.textContent = '⏳ جاري الاعتماد...';
        try {
          await updateDoc(docRef, { isApproved: true, status: 'approved' });
          showToast('✅ تم اعتماد المعلم بنجاح');
          approveBtn.outerHTML = '<span class="badge" style="background:#E8F5E9; color:#2E7D32; font-size:16px; padding:10px 20px;">✅ تم الاعتماد</span>';
        } catch (e) {
          showToast('❌ فشل الاعتماد: ' + e.message);
          approveBtn.disabled = false;
          approveBtn.textContent = '✅ موافقة وتفعيل الحساب';
        }
      };
    }
  } catch (e) {
    app.innerHTML = `<div class="card"><p>حدث خطأ: ${e.message}</p></div>`;
  }
}
/* ─── [END SEC-26] و [END SEC-26-B] ─── */


/* ─── [SEC-27] جلب البيانات (v7: دعم الأدوار المتعددة) ─── */
async function fetchUserData(uid) {
  try {
    const uDoc = await getDoc(doc(db, "users", uid));
    if (uDoc.exists()) {
      const uData = uDoc.data();
      
      if (uData.role === 'teacher' && uData.isApproved === false) {
        showToast('⚠️ حسابك كمعلم قيد المراجعة. يرجى التواصل مع إدارة المنصة.');
        await signOut(auth);
        state.user = null; state.role = null; state.view = 'home'; render(); return;
      }

      state.role = uData.role;
      state.managedSchool = uData.managedSchool || null; // ✅ حفظ مدرسة المدير
      state.schoolName = uData.schoolName || null;
      state.schoolCity = uData.schoolCity || null;
      // ترحيل صامت: حسابات قديمة بلا صيغة موحدة لاسم المدرسة
      // تُملأ عند أول دخول، حتى تطابقها قواعد مدير المدرسة
      // ولوحته ولو اختلفت كتابة التاء المربوطة والهمزات.
      const normPatch = {};
      if (uData.schoolName && uData.schoolNameNormalized !== normalizeSchoolName(uData.schoolName)) {
        normPatch.schoolNameNormalized = normalizeSchoolName(uData.schoolName);
      }
      if (uData.managedSchool && uData.managedSchoolNormalized !== normalizeSchoolName(uData.managedSchool)) {
        normPatch.managedSchoolNormalized = normalizeSchoolName(uData.managedSchool);
      }
      if (Object.keys(normPatch).length) {
        try { await updateDoc(doc(db, "users", uid), normPatch); } catch (e) { console.error('تعذر ملء الصيغة الموحدة للمدرسة:', e); }
      }
      // ترحيل خصوصية ذاتي: نقل بيانات التواصل من مستند المستخدم العام
      // إلى users/{uid}/private/contact ثم حذفها من العام بعد نجاح النقل.
      if (uData.email || uData.parentEmail || uData.parentPhone) {
        try {
          await setDoc(doc(db, "users", uid, "private", "contact"), {
            email: uData.email || state.user.email || '',
            parentEmail: uData.parentEmail || '',
            parentPhone: uData.parentPhone || '',
            updatedAt: new Date().toISOString()
          }, { merge: true });
          await updateDoc(doc(db, "users", uid), {
            email: deleteField(), parentEmail: deleteField(), parentPhone: deleteField()
          });
          delete uData.email; delete uData.parentEmail; delete uData.parentPhone;
        } catch (e) { console.error('تعذر ترحيل بيانات التواصل الخاصة:', e); }
      }
      if (uData.comprehensive) state.comprehensive = uData.comprehensive;
      
      // توجيه المدير العام
      if (state.user.email === 'manarat.alnutq@gmail.com') {
        state.role = 'admin';
        state.view = 'admin-dashboard';
        await fetchTeacherStudents();
      } 
      // توجيه المعلم / مدير المدرسة
      else if (state.role === 'teacher' && isSchoolManagerOnly()) {
        // مدير المدرسة يفتح على لوحة المدرسة مباشرة، وحسابه يبقى معلمًا
        // في الخلفية فإلغاء تكليفه يعيد لوحة المعلم دون فقدان شيء.
        state.schoolOversight = false;
        state.view = 'school-dashboard';
      }
      else if (state.role === 'teacher') {
        state.view = 'teacher-dashboard';
        await fetchTeacherStudents();
      } 
      // توجيه الطالب
      else {
        state.currentStudent = { id: uid, ...uData };
        state.view = 'student-menu';
      }
    } else {
      showToast('⚠️ هذا الحساب تم حذفه. يرجى التواصل مع الإدارة.');
      await signOut(auth);
      state.user = null; state.role = null; state.view = 'home'; render();
    }
  } catch (e) {
    console.error('خطأ في جلب بيانات المستخدم:', e);
    showToast('خطأ في جلب بيانات المستخدم');
  }
}

async function fetchTeacherStudents() {
  if (!state.user) return;
  try {
    const myStudents = [];
    const freeStudents = [];
    
    if (state.role !== 'admin') {
      const qMine = query(collection(db, "users"), where("role", "==", "student"), where("teacherId", "==", state.user.uid));
      const snapMine = await getDocs(qMine);
      snapMine.forEach(d => myStudents.push({ id: d.id, ...d.data() }));

      // الطلاب المتاحون من مدرسة المعلم فقط، وفشل هذا الاستعلام وحده
      // لا يعطّل قائمة طلاب المعلم المضافين
      try {
        const freeConstraints = [where("role", "==", "student"), where("teacherId", "==", null)];
        const mySchoolNorm = normalizeSchoolName(state.schoolName || '');
        if (mySchoolNorm) freeConstraints.push(where("schoolNameNormalized", "==", mySchoolNorm));
        const qFree = query(collection(db, "users"), ...freeConstraints);
        const snapFree = await getDocs(qFree);
        const allFree = [];
        snapFree.forEach(d => allFree.push({ id: d.id, ...d.data() }));
        // طلاب كل مدرسة لا يظهرون لمدرسة أخرى؛ المرتبطون بمعلم أصلًا لا يتأثرون
        freeStudents.push(...filterFreeStudentsForTeacher(allFree, state.schoolName, false, state.schoolCity));
      } catch (e) {
        console.error('خطأ في تحميل الطلاب المتاحين:', e);
        showToast('⚠️ تعذر تحميل الطلاب المتاحين للإضافة: ' + (e.message || e.code || ''));
      }
    }
    state.myStudents = myStudents;
    state.freeStudents = freeStudents;
  } catch (e) { console.error('خطأ في تحميل الطلاب:', e); showToast('⚠️ تعذر تحميل قائمة الطلاب: ' + e.message); }
}
/* ─── [END SEC-27] ─── */

/* ─── [SEC-28] لوحة المعلم وإدارة الموافقات — Teacher Dashboard & Consent Management ─── */
async function renderTeacherDashboard(app) {
  renderTopbar(app, 'لوحة المعلم الخاصة', 'إدارة الطلاب والتشخيص والجلسات');

  let totalSessionsCount = 0;
  let allSessionsForTeacher = [];
  if (state.user) {
    try {
      const sessionsQuery = query(collection(db, "sessions"), where("teacherId", "==", state.user.uid));
      const sessionsSnap = await getDocs(sessionsQuery);
      totalSessionsCount = sessionsSnap.size;
      sessionsSnap.forEach(d => allSessionsForTeacher.push({ id: d.id, ...d.data() }));
    } catch (e) {
      console.warn('تعذر جلب عدد الجلسات:', e);
    }
  }

  const summaryDashboard = document.createElement('div');
  summaryDashboard.className = 'summary-dashboard';
  const activeStudents = state.myStudents.length;
  summaryDashboard.innerHTML = `
    <div class="summary-item"><div class="number">${activeStudents}</div><div class="label">طلاب نشطون</div></div>
    <div class="summary-item"><div class="number">${totalSessionsCount}</div><div class="label">إجمالي الجلسات</div></div>
    <div class="summary-item"><div class="number">${state.myStudents.filter(s => s.diagnostic && Object.keys(s.diagnostic).length > 0).length}</div><div class="label">طالب مشخص</div></div>
    <div class="summary-item"><div class="number">${state.myStudents.filter(s => !s.diagnostic || Object.keys(s.diagnostic).length === 0).length}</div><div class="label">بحاجة تشخيص</div></div>
  `;
  app.appendChild(summaryDashboard);

  const actCard = document.createElement('div');
  actCard.className = 'card no-print';
  actCard.innerHTML = `
    <h3>الإجراءات السريعة</h3>
    <div style="display:flex; gap:10px; flex-wrap:wrap;">
      <button class="btn btn-success btn-sm" id="btnSessionsLog">📊 جدول سجل الجلسات</button>
      <button class="btn btn-soft btn-sm" id="btnIEPList">📋 الخطة الفردية (IEP)</button>
      <button class="btn btn-soft btn-sm" id="btnAchievementList">🏆 ملف إنجاز الطلاب</button>
      <button class="btn btn-soft btn-sm" id="btnTeacherAchievement">📁 ملف إنجاز المعلم</button>
      <button class="btn btn-sm" id="btnWeeklyPlan" style="background:linear-gradient(135deg, #0891B2, #06B6D4); color:white;">📅 الخطة الأسبوعية الذكية</button>
      <button class="btn btn-sm" id="btnConsentManagement" style="background:linear-gradient(135deg, #10B981, #059669); color:white;">🛡️ إدارة الموافقات</button>
      <!-- ✅ تمت إزالة زر "إضافة موافقة بأثر رجعي" -->
    </div>
  `;
  app.appendChild(actCard);

  const btnSessionsLog = actCard.querySelector('#btnSessionsLog');
  if (btnSessionsLog) btnSessionsLog.onclick = () => { state.view = 'sessions-log'; render(); };
  const btnIEPList = actCard.querySelector('#btnIEPList');
  if (btnIEPList) btnIEPList.onclick = () => { state.view = 'iep-session'; render(); };
  const btnAchievementList = actCard.querySelector('#btnAchievementList');
  if (btnAchievementList) btnAchievementList.onclick = () => { state.view = 'student-achievement-list'; render(); };
  const btnTeacherAchievement = actCard.querySelector('#btnTeacherAchievement');
  if (btnTeacherAchievement) btnTeacherAchievement.onclick = () => { state.view = 'teacher-achievement'; render(); };
  const btnWeeklyPlan = actCard.querySelector('#btnWeeklyPlan');
  if (btnWeeklyPlan) btnWeeklyPlan.onclick = () => { state.view = 'weekly-plan'; render(); };
  const btnConsentManagement = actCard.querySelector('#btnConsentManagement');
  if (btnConsentManagement) btnConsentManagement.onclick = () => window.showConsentManagementModal();
  
  const myCard = document.createElement('div');
  myCard.className = 'card no-print';
  myCard.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:15px;">
      <h3 style="margin:0;">📋 قائمة طلابك المضافين (${state.myStudents.length})</h3>
      <button class="btn btn-sm" id="smartFilterBtn" style="background:linear-gradient(135deg, #0891B2, #06B6D4); color:white; border-radius:50px; padding:8px 20px; font-weight:bold;">🔍 تصفية ذكية</button>
    </div>
    <div id="studentsListContainer"></div>
  `;
  app.appendChild(myCard);

  const studentsContainer = myCard.querySelector('#studentsListContainer');

  if (!state.myStudents.length) {
    studentsContainer.innerHTML = '<p class="muted">لا يوجد طلاب مضافون.</p>';
  } else {
    state.myStudents.forEach(st => {
      const ageGroup = st.ageGroup || '';
      const row = document.createElement('div');
      row.className = 'student-row';
      row.style.flexDirection = 'column';
      row.style.alignItems = 'flex-start';
      row.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; width:100%; flex-wrap:wrap; gap:8px;">
          <div><strong>${st.fullName || 'طالب'}</strong> <span class="badge badge-assigned">طالبك المباشر</span></div>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:8px; padding:6px 10px; background:#F9FDFC; border-radius:8px;">
          <span style="color:#6B7A99; font-size:13px;">👶 الفئة العمرية:</span>
          <select id="age_${st.id}" style="padding:4px 10px; border-radius:8px; border:1px solid var(--line); font-family:'Tajawal'; font-size:13px; background:white; width:auto; cursor:pointer;">
            <option value="" ${!ageGroup ? 'selected' : ''}>غير محدد</option>
            <option value="6-7" ${ageGroup === '6-7' ? 'selected' : ''}>6-7 سنوات</option>
            <option value="7-8" ${ageGroup === '7-8' ? 'selected' : ''}>7-8 سنوات</option>
            <option value="8-9" ${ageGroup === '8-9' ? 'selected' : ''}>8-9 سنوات</option>
            <option value="9-10" ${ageGroup === '9-10' ? 'selected' : ''}>9-10 سنوات</option>
            <option value="10-11" ${ageGroup === '10-11' ? 'selected' : ''}>10-11 سنة</option>
            <option value="11-12" ${ageGroup === '11-12' ? 'selected' : ''}>11-12 سنة</option>
          </select>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">
          <button class="btn btn-primary btn-sm" id="diag_${st.id}">التشخيص</button>
          <button class="btn btn-soft btn-sm" id="prof_${st.id}">الجلسات</button>
          <button class="btn btn-success btn-sm" id="achv_${st.id}">الإنجاز</button>
          <button class="btn btn-sm" id="prog_${st.id}" style="background:#0891B2;color:white;">📊 تحليل AI</button>
          <button class="btn btn-sm" id="plan_${st.id}" style="background:#7C3AED;color:white;">🎯 خطة مخصصة</button>
          <button class="btn btn-danger btn-sm" id="rem_${st.id}">إزالة الطالب</button>
        </div>
      `;
      studentsContainer.appendChild(row);
      setTimeout(() => {
        const diagBtn = document.getElementById(`diag_${st.id}`);
        if (diagBtn) diagBtn.onclick = () => {
          state.currentStudent = st;
          state.diagEval = st.diagnostic || {};
          if (st.comprehensive) state.comprehensive = st.comprehensive;
          state.view = 'diagnostic-session';
          render();
        };
        const profBtn = document.getElementById(`prof_${st.id}`);
        if (profBtn) profBtn.onclick = () => {
          state.currentStudent = st;
          state.diagEval = st.diagnostic || {};
          state.view = 'speech-sessions';
          render();
        };
        const achvBtn = document.getElementById(`achv_${st.id}`);
        if (achvBtn) achvBtn.onclick = () => {
          state.currentStudent = st;
          state.view = 'achievement';
          render();
        };
        const progBtn = document.getElementById(`prog_${st.id}`);
        if (progBtn) progBtn.onclick = () => {
          state.currentStudent = st;
          if (typeof window.createProgressAnalysisButton === 'function') {
            const tempBtn = window.createProgressAnalysisButton(st);
            tempBtn.click();
          } else {
            showToast('⚠️ ميزة التحليل غير متوفرة');
          }
        };
        const planBtn = document.getElementById(`plan_${st.id}`);
        if (planBtn) planBtn.onclick = () => {
          state.currentStudent = st;
          if (typeof window.createCustomPlanButton === 'function') {
            const tempBtn = window.createCustomPlanButton(st);
            tempBtn.click();
          } else {
            showToast('⚠️ ميزة الخطة المخصصة غير متوفرة');
          }
        };
        const remBtn = document.getElementById(`rem_${st.id}`);
        if (remBtn) remBtn.onclick = () => window.removeStudent(st.id, st.fullName);
        const ageSelect = document.getElementById(`age_${st.id}`);
        if (ageSelect) {
          ageSelect.onchange = async () => {
            const newAgeGroup = ageSelect.value;
            try {
              await updateDoc(doc(db, "users", st.id), { ageGroup: newAgeGroup });
              st.ageGroup = newAgeGroup;
              showToast('✅ تم حفظ الفئة العمرية');
            } catch (e) {
              showToast('❌ فشل الحفظ: ' + e.message);
              ageSelect.value = ageGroup;
            }
          };
        }
      }, 0);
    });
  }

  const smartFilterBtn = myCard.querySelector('#smartFilterBtn');
  if (smartFilterBtn) {
    smartFilterBtn.onclick = () => showSmartFilterModal();
  }

  const adaptiveCard = document.createElement('div');
  adaptiveCard.className = 'card';
  adaptiveCard.innerHTML = '<h3>💡 اقتراحات ذكية لكل طالب</h3>';
  if (state.myStudents.length === 0) {
    adaptiveCard.innerHTML += '<p class="muted">لا يوجد طلاب.</p>';
  } else {
    for (const student of state.myStudents) {
      const studentSessions = allSessionsForTeacher.filter(s => s.studentId === student.id);
      const suggestions = getAdaptiveSuggestion(student, studentSessions);
      const suggestionDiv = document.createElement('div');
      suggestionDiv.style.marginBottom = '12px';
      suggestionDiv.style.padding = '10px';
      suggestionDiv.style.borderRight = '4px solid var(--mint-deep)';
      suggestionDiv.style.background = '#F9FDFC';
      suggestionDiv.style.borderRadius = '10px';
      suggestionDiv.innerHTML = `
        <strong>👤 ${student.fullName || 'طالب'}</strong>
        <div style="margin-top:6px;font-size:13px;">
          ${suggestions.map(s => `• ${s}`).join('<br>')}
        </div>
      `;
      adaptiveCard.appendChild(suggestionDiv);
    }
  }
  app.appendChild(adaptiveCard);

  const freeCard = document.createElement('div');
  freeCard.className = 'card no-print';
  freeCard.innerHTML = '<h3>➕ الطلاب المتاحون للإضافة من مدرستك (بدون معلم)</h3>';
  if (!state.freeStudents.length) {
    freeCard.innerHTML += '<p class="muted">لا يوجد طلاب مستجدون.</p>';
  } else {
    state.freeStudents.forEach(st => {
      const row = document.createElement('div');
      row.className = 'student-row';
      row.innerHTML = `
        <div><strong>${st.fullName || 'طالب'}</strong> <span class="badge badge-free">متاح للإضافة</span>${st.schoolName ? `<div style="font-size:11px; color:#0F766E;">🏫 ${st.schoolName}${st.schoolCity ? ' — ' + st.schoolCity : ''}</div>` : ''}</div>
        <button class="btn btn-success btn-sm" id="claim_${st.id}">إضافة لقائمتي</button>
      `;
      freeCard.appendChild(row);
      setTimeout(() => {
        const claimBtn = document.getElementById(`claim_${st.id}`);
        if (claimBtn) {
          claimBtn.onclick = async () => {
            claimBtn.disabled = true;
            claimBtn.textContent = '⏳ جاري الإضافة...';
            await window.claimStudent(st.id);
          };
        }
      }, 0);
    });
  }
  app.appendChild(freeCard);
}
/* ─── [END SEC-28] ─── */


/* ─── [SEC-29] دالة الاقتراحات التكيفية ─── */
function getAdaptiveSuggestion(studentData, sessions) {
  const suggestions = [];
  const diag = studentData.diagnostic || {};

  const needLetters = ALL_LETTERS.filter(l => diag[l]?.status === 'need' || diag[l]?.status === 'unclear');

  if (needLetters.length === 0) {
    suggestions.push('✅ لا توجد حروف تحتاج تدريباً حالياً.');
  } else if (needLetters.length > 5) {
    suggestions.push(`⚠️ الطالب يحتاج تدريباً على ${needLetters.length} حرفاً — يُنصح بزيادة الجلسات الأسبوعية.`);
  } else {
    suggestions.push(`📌 الطالب يحتاج تدريباً على ${needLetters.length} حرفاً — التزم بالخطة الأسبوعية.`);
  }

  const evaluated = sessions.filter(s => s.evaluation && s.evaluation !== 'none');
  if (evaluated.length > 0) {
    const avg = Math.round(evaluated.reduce((sum, s) => sum + (s.successRate || 0), 0) / evaluated.length);
    if (avg >= 80) suggestions.push('🌟 أداء ممتاز — يمكن تسريع وتيرة التدريب.');
    else if (avg >= 50) suggestions.push('👍 أداء جيد — استمر على نفس الوتيرة.');
    else suggestions.push('💪 الأداء يحتاج دعماً — ركز على الحروف الأصعب.');
  } else {
    suggestions.push('📊 لم تُقيَّم جلسات بعد — سجّل التقييمات لمتابعة التقدم.');
  }

  return suggestions;
}
/* ─── [END SEC-29] ─── */


/* ─── [SEC-30] نافذة التصفية الذكية — Smart Filter Modal ─── */
function showSmartFilterModal() {
  const modal = document.createElement('div');
  modal.id = 'smartFilterModal';
  modal.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;';

  modal.innerHTML = `
    <div style="background:white;padding:25px;border-radius:20px;max-width:800px;width:100%;max-height:90vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.3);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
        <h3 style="margin:0;color:#0891B2;">🔍 التصفية الذكية للطلاب</h3>
        <button id="closeFilterModal" style="background:none;border:none;font-size:24px;cursor:pointer;color:#666;">×</button>
      </div>

      <div style="background:#ECFEFF;padding:16px;border-radius:12px;margin-bottom:20px;border-right:4px solid #0891B2;">
        <p style="margin:0;font-size:13px;color:#155E75;">
          💡 اختر معايير التصفية (الحرف + الفئة العمرية) لعرض الطلاب المتشابهين
        </p>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:15px;margin-bottom:20px;">
        <div>
          <label style="font-weight:bold;display:block;margin-bottom:6px;font-size:14px;">🔤 الحرف المستهدف:</label>
          <select id="filterLetter" style="width:100%;padding:10px;border-radius:10px;border:1.5px solid var(--line);font-family:'Tajawal';font-size:14px;background:white;">
            <option value="">الكل</option>
            ${ALL_LETTERS.map(l => `<option value="${l}">حرف ${l}</option>`).join('')}
          </select>
        </div>

        <div>
          <label style="font-weight:bold;display:block;margin-bottom:6px;font-size:14px;">👶 الفئة العمرية:</label>
          <select id="filterAge" style="width:100%;padding:10px;border-radius:10px;border:1.5px solid var(--line);font-family:'Tajawal';font-size:14px;background:white;">
            <option value="">الكل</option>
            <option value="6-7">6-7 سنوات</option>
            <option value="7-8">7-8 سنوات</option>
            <option value="8-9">8-9 سنوات</option>
            <option value="9-10">9-10 سنوات</option>
            <option value="10-11">10-11 سنة</option>
            <option value="11-12">11-12 سنة</option>
          </select>
        </div>
      </div>

      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-bottom:20px;">
        <button class="btn" id="applyFilterBtn" style="background:#0891B2;color:white;border-radius:50px;padding:10px 30px;font-weight:bold;border:none;cursor:pointer;font-family:'Tajawal';font-size:14px;">
          ✅ تطبيق التصفية
        </button>
        <button class="btn" id="resetFilterBtn" style="background:#F0F0F0;color:#333;border-radius:50px;padding:10px 30px;font-weight:bold;border:none;cursor:pointer;font-family:'Tajawal';font-size:14px;">
          🔄 إعادة تعيين
        </button>
      </div>

      <div id="filterResults" style="border-top:2px dashed var(--line);padding-top:20px;">
        <p style="text-align:center;color:#6B7A99;font-size:14px;">اختر المعايير ثم اضغط "تطبيق التصفية"</p>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const closeModal = () => modal.remove();
  modal.querySelector('#closeFilterModal').onclick = closeModal;
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };

  const applyBtn = modal.querySelector('#applyFilterBtn');
  applyBtn.onclick = () => {
    const letter = modal.querySelector('#filterLetter').value;
    const age = modal.querySelector('#filterAge').value;
    renderFilteredStudents(letter, age);
  };

  const resetBtn = modal.querySelector('#resetFilterBtn');
  resetBtn.onclick = () => {
    modal.querySelector('#filterLetter').value = '';
    modal.querySelector('#filterAge').value = '';
    const resultsDiv = modal.querySelector('#filterResults');
    resultsDiv.innerHTML = '<p style="text-align:center;color:#6B7A99;font-size:14px;">اختر المعايير ثم اضغط "تطبيق التصفية"</p>';
  };
}
/* ─── [END SEC-30] ─── */


/* ─── [SEC-31] عرض الطلاب المُصفَّين — Filtered Students ─── */
async function renderFilteredStudents(letterFilter, ageFilter) {
  const resultsDiv = document.getElementById('filterResults');
  if (!resultsDiv) return;

  resultsDiv.innerHTML = '<p style="text-align:center;color:#6B7A99;">⏳ جاري التصفية...</p>';

  try {
    const allStudentsData = [];
    for (const st of state.myStudents) {
      try {
        const studentDoc = await getDoc(doc(db, "users", st.id));
        if (studentDoc.exists()) {
          allStudentsData.push({ id: st.id, ...studentDoc.data() });
        }
      } catch (e) { console.warn('خطأ في جلب بيانات طالب:', e); }
    }

    let filtered = allStudentsData;

    if (letterFilter) {
      filtered = filtered.filter(st => {
        const diag = st.diagnostic || {};
        const letterStatus = diag[letterFilter]?.status;
        return letterStatus === 'need' || letterStatus === 'unclear';
      });
    }

    if (ageFilter) {
      filtered = filtered.filter(st => st.ageGroup === ageFilter);
    }

    if (filtered.length === 0) {
      resultsDiv.innerHTML = `
        <div style="text-align:center;padding:30px;background:#FFF8E1;border-radius:12px;border:2px dashed #F57F17;">
          <div style="font-size:40px;margin-bottom:10px;">🔍</div>
          <p style="color:#F57F17;font-weight:bold;margin:0;">لا يوجد طلاب مطابقون للمعايير المحددة</p>
        </div>
      `;
      return;
    }

    const grouped = {};
    filtered.forEach(st => {
      const diag = st.diagnostic || {};
      let letters = [];
      if (letterFilter) {
        letters = [letterFilter];
      } else {
        letters = ALL_LETTERS.filter(l => diag[l]?.status === 'need' || diag[l]?.status === 'unclear');
      }
      if (letters.length === 0) return;

      const primaryLetter = letters[0];
      const ageGroup = st.ageGroup || 'غير محدد';

      if (!grouped[primaryLetter]) grouped[primaryLetter] = {};
      if (!grouped[primaryLetter][ageGroup]) grouped[primaryLetter][ageGroup] = [];
      grouped[primaryLetter][ageGroup].push(st);
    });

    let html = `
      <div style="background:#F0F9FF;padding:12px;border-radius:10px;margin-bottom:15px;text-align:center;">
        <strong style="color:#0891B2;">📊 النتائج: ${filtered.length} طالب</strong>
      </div>
    `;

    Object.keys(grouped).sort().forEach(letter => {
      const letterTitle = letterTitleMap[letter] || '';
      html += `
        <div style="margin-bottom:20px;">
          <div style="background:linear-gradient(135deg, #0891B2, #06B6D4);color:white;padding:10px 16px;border-radius:12px;font-weight:bold;font-size:16px;margin-bottom:12px;">
            🔤 حرف (${letter}) — ${letterTitle}
          </div>
      `;

      Object.keys(grouped[letter]).sort().forEach(ageGroup => {
        const students = grouped[letter][ageGroup];
        html += `
          <div style="margin-bottom:15px;padding:12px;background:#F9FDFC;border-radius:10px;border-right:4px solid #0891B2;">
            <div style="font-weight:bold;color:#155E75;margin-bottom:8px;font-size:14px;">
              👶 ${ageGroup === 'غير محدد' ? 'غير محدد' : ageGroup + ' سنوات'} (${students.length} ${students.length === 1 ? 'طالب' : 'طلاب'})
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
        `;

        students.forEach(st => {
          const status = st.diagnostic?.[letter]?.status;
          const statusLabels = {
            'need': '⚠️ يحتاج تدريب',
            'unclear': '❓ غير واضح',
            'passed': '✅ أتقن',
            'trained': '🔄 اجتاز بعد تدريب'
          };
          const statusText = statusLabels[status] || 'غير محدد';

          html += `
            <div style="background:white;padding:8px 12px;border-radius:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;font-size:13px;">
              <span style="font-weight:bold;">${st.fullName || 'طالب'}</span>
              <span style="color:#6B7A99;">${statusText}</span>
            </div>
          `;
        });

        html += `
            </div>
          </div>
        `;
      });

      html += `</div>`;
    });

    resultsDiv.innerHTML = html;
  } catch (e) {
    resultsDiv.innerHTML = `<p style="text-align:center;color:var(--coral);">⚠️ خطأ: ${e.message}</p>`;
  }
}
/* ─── [END SEC-31] ─── */


/* ─── [SEC-32] إضافة/إزالة الطلاب + الموافقة بأثر رجعي ─── */
window.claimStudent = async function(studentId) {
  try {
    const ref = doc(db, "users", studentId);
    const snap = await getDoc(ref);
    if (snap.exists() && snap.data().teacherId && snap.data().teacherId !== state.user.uid) {
      showToast('هذا الطالب مرتبط بمعلم آخر');
      await fetchTeacherStudents();
      return;
    }
    await updateDoc(ref, { teacherId: state.user.uid });
    showToast('تمت إضافة الطالب بنجاح، وستجد جلساته وأرشيفه السابق كاملًا');
    showNotification('تمت إضافة طالب جديد إلى قائمتك', 'success');
    await fetchTeacherStudents();
    render();
  } catch (e) { 
    console.error('خطأ في إضافة الطالب:', e);
    showToast('فشل في إضافة الطالب: ' + (e.message || e.code)); 
  }
};

window.removeStudent = async function(studentId, studentName) {
  const name = studentName || 'هذا الطالب';
  const ok = confirm(
    'إزالة ' + name + ' من قائمتك؟\n\n' +
    'الإزالة تفك ارتباطه بك فقط، ولا تحذف حسابه ولا جلساته ولا خطته ولا أرشيفه.\n' +
    'سيختفي من قائمتك ويصبح متاحًا لمعلمي مدرسته الحالية، فإذا غيّر اسم مدرسته من حسابه ظهر لمعلمي المدرسة الجديدة ليضيفه ويكمل معه من حيث وقف.'
  );
  if (!ok) return;
  try {
    await updateDoc(doc(db, "users", studentId), { teacherId: null });
    showToast('تمت إزالة الطالب من قائمتك، وبقي حسابه وأرشيفه محفوظًا');
    await fetchTeacherStudents();
    render();
  } catch (e) { showToast('فشل في إزالة الطالب: ' + (e.message || e.code || '')); }
};

// ✅ دالة إضافة الموافقة بأثر رجعي (حماية البيانات الحالية)
async function addRetroactiveConsent() {
  if (!state.user) {
    showToast('⚠️ يجب تسجيل الدخول أولاً.');
    return;
  }
  if (state.role !== 'teacher' && state.role !== 'admin') {
    showToast('⚠️ هذه الميزة متاحة للمعلمين فقط.');
    return;
  }

  const students = state.myStudents;
  if (!students || students.length === 0) {
    showToast('⚠️ لا يوجد طلاب في قائمتك لتحديث بياناتهم.');
    return;
  }

  const confirmMsg = `هل أنت متأكد من إضافة الموافقة بأثر رجعي لـ (${students.length}) طالب؟\n\n✅ سيتم إضافة حقل "الموافقة" فقط.\n🛡️ لن يتم المساس بأي تشخيصات أو جلسات أو درجات.`;
  if (!confirm(confirmMsg)) return;

  showToast('⏳ جاري تحديث بيانات الطلاب...');
  let successCount = 0;
  let failCount = 0;
  let alreadyHasConsent = 0;

  for (const student of students) {
    try {
      if (student.parentConsent && student.parentConsent.granted) {
        alreadyHasConsent++;
        continue;
      }

      await updateDoc(doc(db, "users", student.id), {
        parentConsent: {
          granted: true,
          grantedAt: new Date().toISOString(),
          grantedBy: `المعلم: ${state.user.email || state.user.uid}`,
          version: "1.0"
        }
      });
      
      student.parentConsent = { granted: true };
      successCount++;
      
    } catch (e) {
      console.error(`❌ فشل التحديث للطالب ${student.fullName}:`, e);
      failCount++;
    }
  }

  showToast(`✅ تم التحديث بنجاح لـ (${successCount}) طالب.`);
  if (alreadyHasConsent > 0) showToast(`ℹ️ (${alreadyHasConsent}) طالب كان لديهم موافقة مسبقاً.`);
  if (failCount > 0) showToast(`⚠️ فشل تحديث (${failCount}) طالب. راجع Console.`);
  
  render();
}
window.addRetroactiveConsent = addRetroactiveConsent;
/* ─── [END SEC-32] ─── */


/* ═══════════════════════════════════════════════════════════
   نهاية الجزء 3/6
   ═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   الجزء 4/6 — التشخيص المتقدم + IEP + الجلسات
   ═══════════════════════════════════════════════════════════ */


/* ─── [SEC-33] صفحة الملف الشخصي — Student Profile (v3: تحديث الإيميل الآمن) ─── */
function renderStudentProfile(app) {
  if (!state.user) {
    showToast('يجب تسجيل الدخول');
    state.view = 'home';
    return render();
  }

  const isTeacher = state.role === 'teacher' || state.role === 'admin';
  const managerOnly = isSchoolManagerOnly();
  renderTopbar(app, '👤 الملف الشخصي', managerOnly ? 'بيانات مدير المدرسة' : isTeacher ? 'بيانات المعلم' : 'بيانات الطالب وولي الأمر', () => {
    state.view = managerOnly ? 'school-dashboard' : isTeacher ? 'teacher-dashboard' : 'student-menu';
    render();
  });

  const container = document.createElement('div');
  container.id = 'profileContent';
  app.appendChild(container);

  loadProfileData(container);
}

async function loadProfileData(container) {
  container.innerHTML = '<div class="card"><p class="muted">⏳ جاري تحميل البيانات...</p></div>';

  try {
    const uDoc = await getDoc(doc(db, "users", state.user.uid));
    if (!uDoc.exists()) {
      container.innerHTML = '<div class="card"><p class="muted">⚠️ لا توجد بيانات</p></div>';
      return;
    }

    const userData = uDoc.data();
    const isTeacher = state.role === 'teacher' || state.role === 'admin';
    const fullName = userData.fullName || '';
    const email = userData.email || state.user.email || '';
    const schoolName = userData.schoolName || '';
    const schoolCity = userData.schoolCity || '';
    const principalName = userData.principalName || '';
    const roleLabel = state.role === 'teacher' ? 'معلم' : state.role === 'admin' ? 'مدير' : 'طالب';

    let sessionsCount = 0;
    try {
      const qS = isTeacher
        ? query(collection(db, "sessions"), where("teacherId", "==", state.user.uid))
        : query(collection(db, "sessions"), where("studentId", "==", state.user.uid));
      const snap = await getDocs(qS);
      sessionsCount = snap.size;
    } catch (e) { console.warn(e); }

    let studentsCount = 0;
    if (isTeacher) {
      studentsCount = state.myStudents.length;
    }

    const points = isTeacher ? 0 : calculateStudentPoints(userData);
    const diag = userData.diagnostic || {};
    const passedLetters = isTeacher ? 0 : ALL_LETTERS.filter(l => diag[l]?.status === 'passed').length;

    container.innerHTML = '';

    const identityCard = document.createElement('div');
    identityCard.className = 'card';
    identityCard.style.background = 'linear-gradient(135deg, #E0F7FA, #B2EBF2)';
    identityCard.style.border = '2px solid var(--mint-deep)';
    identityCard.style.textAlign = 'center';
    identityCard.innerHTML = `
      <div style="font-size:80px; margin-bottom:10px;">${isTeacher ? '👨‍🏫' : '🧒'}</div>
      <h2 style="margin:8px 0; color:var(--mint-deep);">${fullName || email}</h2>
      <p style="font-size:14px; color:#555; margin:4px 0;">${email}</p>
      <span class="badge badge-assigned" style="font-size:14px; padding:6px 16px;">${roleLabel}</span>
      ${schoolName ? `<div style="margin-top:6px;font-size:13px;color:#0F766E;">🏫 <strong>${schoolName}${schoolCity ? ' — ' + schoolCity : ''}</strong></div>` : ''}
      ${!isTeacher && userData.ageGroup ? `<div style="margin-top:8px;"><span class="badge" style="background:#FFF8E1; color:#F57F17; font-size:13px; padding:4px 12px;">👶 ${userData.ageGroup} سنوات</span></div>` : ''}
    `;
    container.appendChild(identityCard);

    const statsCard = document.createElement('div');
    statsCard.className = 'card';
    statsCard.innerHTML = `
      <h3>📊 إحصائيات</h3>
      <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; margin-top:12px;">
        <div style="background:#F8FAFC; padding:15px; border-radius:12px; text-align:center;">
          <div style="font-size:28px; font-weight:bold; color:var(--mint-deep);">${sessionsCount}</div>
          <div style="font-size:13px; color:#6B7A99;">${isTeacher ? 'جلسة منفذة' : 'جلسة'}</div>
        </div>
        ${isTeacher ? `
          <div style="background:#F8FAFC; padding:15px; border-radius:12px; text-align:center;">
            <div style="font-size:28px; font-weight:bold; color:var(--mint-deep);">${studentsCount}</div>
            <div style="font-size:13px; color:#6B7A99;">طالب</div>
          </div>
        ` : `
          <div style="background:#F8FAFC; padding:15px; border-radius:12px; text-align:center;">
            <div style="font-size:28px; font-weight:bold; color:var(--mint-deep);">${passedLetters}/${ALL_LETTERS.length}</div>
            <div style="font-size:13px; color:#6B7A99;">حروف متقنة</div>
          </div>
          <div style="background:#F8FAFC; padding:15px; border-radius:12px; text-align:center;">
            <div style="font-size:28px; font-weight:bold; color:var(--gold);">${points}</div>
            <div style="font-size:13px; color:#6B7A99;">نقطة تحفيزية</div>
          </div>
        `}
      </div>
    `;
    container.appendChild(statsCard);

    const editCard = document.createElement('div');
    editCard.className = 'card';
    editCard.innerHTML = `
      <h3>✏️ تعديل البيانات الأساسية</h3>
      <div style="margin-top:12px;">
        <label style="font-weight:bold; display:block; margin-bottom:4px;">الاسم الكامل:</label>
        <input type="text" id="profileFullName" value="${fullName}" placeholder="اكتب اسمك الكامل">

        <label style="font-weight:bold; display:block; margin-bottom:4px;">البريد الإلكتروني (للدخول):</label>
        <input type="email" id="profileEmail" value="${email}" placeholder="البريد الإلكتروني">
        <p class="muted" style="font-size:12px; margin-top:4px; margin-bottom:12px; color:#EA580C;">⚠️ ملاحظة: تغيير البريد الإلكتروني يتطلب تأكيداً من البريد الجديد.</p>

        <div style="display:grid; grid-template-columns:2fr 1fr; gap:8px; margin-bottom:12px;">
          <div>
            <label style="font-weight:bold; display:block; margin-bottom:4px;">🏫 اسم المدرسة:</label>
            <input type="text" id="profileSchoolName" value="${schoolName}" placeholder="مثال: مدرسة الإمام مالك الابتدائية">
          </div>
          <div>
            <label style="font-weight:bold; display:block; margin-bottom:4px;">📍 المدينة:</label>
            <input type="text" id="profileSchoolCity" value="${schoolCity}" placeholder="مثال: حفر الباطن">
          </div>
        </div>
        ${isTeacher ? `
          <label style="font-weight:bold; display:block; margin-bottom:4px;">👔 اسم مدير المدرسة:</label>
          <input type="text" id="profilePrincipalName" value="${principalName}" placeholder="مثال: أ / فلان الفلاني" style="margin-bottom:16px;">
        ` : '<p class="muted" style="font-size:12px; margin-top:4px; margin-bottom:12px;">عند انتقالك لمدرسة أو مرحلة أخرى حدّث اسم المدرسة والمدينة هنا، فيظهر حسابك لمعلمي المدرسة الجديدة ويضيفك معلمك الجديد بجلساتك وأرشيفك السابق كاملًا.</p>'}

        <button class="btn btn-primary" id="saveProfileBtn" style="border-radius:50px; padding:10px 30px;">💾 حفظ التعديلات</button>
      </div>
    `;
    container.appendChild(editCard);

    if (!isTeacher) {
      const parentCard = document.createElement('div');
      parentCard.className = 'card';
      parentCard.innerHTML = `
        <h3>👨‍👩‍👧 بيانات ولي الأمر</h3>
        <p class="muted">تستخدم لإرسال تقارير الجلسات لولي أمرك</p>
        <div style="margin-top:12px;">
          <label style="font-weight:bold; display:block; margin-bottom:4px;">اسم ولي الأمر:</label>
          <input type="text" id="profileParentName" value="${userData.parentName || ''}" placeholder="اسم ولي الأمر">

          <label style="font-weight:bold; display:block; margin-bottom:4px;">بريد ولي الأمر:</label>
          <input type="email" id="profileParentEmail" value="${userData.parentEmail || ''}" placeholder="example@email.com">

          <label style="font-weight:bold; display:block; margin-bottom:4px;">جوال ولي الأمر (واتساب):</label>
          <input type="tel" id="profileParentPhone" value="${userData.parentPhone || ''}" placeholder="05xxxxxxxx">

          <button class="btn btn-primary" id="saveParentProfileBtn" style="border-radius:50px; padding:10px 30px;">💾 حفظ بيانات ولي الأمر</button>
        </div>
      `;
      container.appendChild(parentCard);
      getDoc(doc(db, "users", state.user.uid, "private", "contact")).then(priv => {
        if (priv.exists()) {
          const d = priv.data();
          const em = parentCard.querySelector('#profileParentEmail'); if (em && d.parentEmail) em.value = d.parentEmail;
          const ph = parentCard.querySelector('#profileParentPhone'); if (ph && d.parentPhone) ph.value = d.parentPhone;
        }
      }).catch(() => {});
    }

    const passwordCard = document.createElement('div');
    passwordCard.className = 'card';
    passwordCard.innerHTML = `
      <h3>🔐 الأمان</h3>
      <p class="muted">لتغيير كلمة المرور، سنرسل رابطاً إلى بريدك الإلكتروني.</p>
      <button class="btn btn-soft" id="resetPasswordProfileBtn" style="border-radius:50px; padding:10px 30px; margin-top:8px;">📧 إرسال رابط تغيير كلمة المرور</button>
    `;
    container.appendChild(passwordCard);

    const logoutCard = document.createElement('div');
    logoutCard.className = 'card';
    logoutCard.style.borderRight = '4px solid var(--coral)';
    logoutCard.innerHTML = `
      <h3>🚪 تسجيل الخروج</h3>
      <p class="muted">سيتم إنهاء جلستك الحالية</p>
      <button class="btn btn-danger" id="logoutProfileBtn" style="border-radius:50px; padding:10px 30px; margin-top:8px;">تسجيل الخروج</button>
    `;
    container.appendChild(logoutCard);

    const saveProfileBtn = container.querySelector('#saveProfileBtn');
    if (saveProfileBtn) {
      saveProfileBtn.onclick = async () => {
        const newName = container.querySelector('#profileFullName').value.trim();
        const newEmail = container.querySelector('#profileEmail').value.trim();
        
        if (!newName) { showToast('❌ الاسم لا يمكن أن يكون فارغاً'); return; }
        if (!newEmail || !newEmail.includes('@')) { showToast('❌ البريد الإلكتروني غير صحيح'); return; }

        saveProfileBtn.disabled = true;
        saveProfileBtn.textContent = '⏳ جاري الحفظ...';
        
        try {
          if (newEmail !== state.user.email) {
            try {
              // ✅ استخدام الدالة الآمنة (إرسال رابط تأكيد)
              await verifyBeforeUpdateEmail(state.user, newEmail);
              showToast('📧 تم إرسال رابط التأكيد إلى بريدك الجديد. يرجى فتحه لتأكيد التغيير.');
            } catch (authError) {
              if (authError.code === 'auth/requires-recent-login') {
                showToast('⚠️ لأسباب أمنية، يجب إعادة تسجيل الدخول لتغيير البريد. سيتم تسجيل خروجك الآن.');
                await signOut(auth);
                window.location.reload();
                return;
              } else {
                throw new Error('فشل تغيير البريد: ' + authError.message);
              }
            }
          }

          const updatePayload = {
            fullName: newName,
            updatedAt: new Date().toISOString()
          };
          updatePayload.schoolName = cleanSchoolName(container.querySelector('#profileSchoolName').value);
          updatePayload.schoolNameNormalized = normalizeSchoolName(updatePayload.schoolName);
          updatePayload.schoolCity = cleanCityName(container.querySelector('#profileSchoolCity').value);
          if (isTeacher) {
            state.schoolName = updatePayload.schoolName || null;
            state.schoolCity = updatePayload.schoolCity || null;
            updatePayload.principalName = container.querySelector('#profilePrincipalName').value.trim();
          }
          
          await updateDoc(doc(db, "users", state.user.uid), updatePayload);
          
          showToast('✅ تم حفظ البيانات بنجاح');
          showNotification('تم تحديث ملفك الشخصي', 'success');
          saveProfileBtn.disabled = false;
          saveProfileBtn.textContent = '💾 حفظ التعديلات';
          
          // إذا تم تغيير الإيميل، لا نعيد رسم الصفحة (لأن الإيميل لم يتغير في Firebase Auth بعد)
          // نعيد الرسم عبر render() حتى تُمسح الصفحة ويُجلب عنصر #app؛ فالمتغير app
          // العام هنا هو تطبيق Firebase لا عنصر الصفحة، وتمريره كان يكسر الحفظ ظاهريًا.
          if (newEmail === state.user.email) {
            render();
          }
        } catch (e) {
          console.error('فشل حفظ الملف الشخصي:', e);
          showToast('❌ تعذر حفظ البيانات. تحقق من الاتصال وحاول مرة أخرى.');
          saveProfileBtn.disabled = false;
          saveProfileBtn.textContent = '💾 حفظ التعديلات';
        }
      };
    }

    const saveParentProfileBtn = container.querySelector('#saveParentProfileBtn');
    if (saveParentProfileBtn) {
      saveParentProfileBtn.onclick = async () => {
        const parentName = container.querySelector('#profileParentName').value.trim();
        const parentEmail = container.querySelector('#profileParentEmail').value.trim();
        const parentPhone = container.querySelector('#profileParentPhone').value.trim();
        if (parentEmail && !parentEmail.includes('@')) { showToast('❌ البريد الإلكتروني غير صحيح'); return; }
        saveParentProfileBtn.disabled = true;
        saveParentProfileBtn.textContent = '⏳ جاري الحفظ...';
        try {
          await updateDoc(doc(db, "users", state.user.uid), { parentName });
          await setDoc(doc(db, "users", state.user.uid, "private", "contact"), {
            email: state.user.email || '', parentEmail, parentPhone, updatedAt: new Date().toISOString()
          }, { merge: true });
          showToast('✅ تم حفظ بيانات ولي الأمر');
          saveParentProfileBtn.disabled = false;
          saveParentProfileBtn.textContent = '💾 حفظ بيانات ولي الأمر';
        } catch (e) {
          console.error('فشل حفظ بيانات ولي الأمر:', e);
          showToast('❌ تعذر حفظ البيانات. تحقق من الاتصال وحاول مرة أخرى.');
          saveParentProfileBtn.disabled = false;
          saveParentProfileBtn.textContent = '💾 حفظ بيانات ولي الأمر';
        }
      };
    }

    const resetPasswordProfileBtn = container.querySelector('#resetPasswordProfileBtn');
    if (resetPasswordProfileBtn) {
      resetPasswordProfileBtn.onclick = async () => {
        if (!confirm('هل تريد إرسال رابط تغيير كلمة المرور؟')) return;
        try {
          await sendPasswordResetEmail(auth, state.user.email);
          showToast('✅ تم إرسال الرابط');
        } catch (e) { showToast('❌ فشل الإرسال: ' + e.message); }
      };
    }

    const logoutProfileBtn = container.querySelector('#logoutProfileBtn');
    if (logoutProfileBtn) {
      logoutProfileBtn.onclick = async () => {
        if (!confirm('هل أنت متأكد من تسجيل الخروج؟')) return;
        try {
          if (iepPrintArea) { iepPrintArea.remove(); iepPrintArea = null; }
          await signOut(auth);
          state.user = null; state.role = null;
          state.view = 'home';
          showToast('تم تسجيل الخروج');
          render();
        } catch (e) { showToast('خطأ في الخروج'); }
      };
    }

  } catch (e) {
    console.error('خطأ في تحميل الملف الشخصي:', e);
    container.innerHTML = `<div class="card"><p class="muted">⚠️ خطأ: ${e.message}</p></div>`;
  }
}
/* ─── [END SEC-33] ─── */



/* ─── [SEC-34] صفحة تدريب الحروف — Letter Training ─── */
function renderLetterTraining(app) {
  renderTopbar(app, '🔤 تدريب الحروف', 'تدريب تفاعلي على نطق الحروف', () => {
    state.view = 'home';
    render();
  });

  const container = document.createElement('div');
  app.appendChild(container);

  const selectorCard = document.createElement('div');
  selectorCard.className = 'card';
  selectorCard.innerHTML = `
    <h3>🎯 اختر الحرف للتدريب</h3>
    <p class="muted">اضغط على أي حرف لبدء جلسة التدريب</p>
    <div style="display:grid; grid-template-columns:repeat(auto-fill,minmax(60px,1fr)); gap:8px; margin-top:12px;">
      ${ALL_LETTERS.map(letter => `
        <button class="training-letter-btn" data-letter="${letter}" style="padding:12px; border-radius:12px; border:2px solid var(--line); background:white; font-size:20px; font-weight:bold; color:var(--mint-deep); cursor:pointer; transition:0.2s;">${letter}</button>
      `).join('')}
    </div>
  `;
  container.appendChild(selectorCard);

  const trainingArea = document.createElement('div');
  trainingArea.id = 'trainingArea';
  container.appendChild(trainingArea);

  trainingArea.innerHTML = `
    <div class="card" style="text-align:center; padding:40px;">
      <div style="font-size:60px;">👆</div>
      <h3 style="color:var(--mint-deep); margin-top:10px;">اختر حرفاً من الأعلى لبدء التدريب</h3>
      <p class="muted">ستظهر هنا واجهة التدريب مع التسجيل والتقييم</p>
    </div>
  `;

  container.querySelectorAll('.training-letter-btn').forEach(btn => {
    btn.onmouseover = () => { btn.style.background = '#EAF6F4'; btn.style.transform = 'scale(1.1)'; };
    btn.onmouseout = () => { btn.style.background = 'white'; btn.style.transform = 'scale(1)'; };
    btn.onclick = () => {
      showTrainingSession(trainingArea, btn.dataset.letter);
    };
  });
}

async function showTrainingSession(area, letter) {
  const titleStr = letterTitleMap[letter] || '';
  
  let letterData = null;
  try {
    if (typeof window.getLetterData === 'function') {
      letterData = await window.getLetterData(letter);
    }
  } catch (e) {
    console.warn('تعذر جلب بيانات الحرف من Firebase:', e);
  }
  
  if (!letterData) {
    letterData = LETTER_DATABASE[letter] || {
      place: 'مخرج الحرف العام',
      vowels: { fatha: `${letter}َ`, damma: `${letter}ُ`, kasra: `${letter}ِ`, sukoon: `${letter}ْ` },
      words: { start: [`${letter}َـ`], middle: [`ـ${letter}ـ`], end: [`ـ${letter}`] },
      sentences: [`جملة تدريبية لحرف ${letter}.`]
    };
  }

  area.innerHTML = `
    <div class="card" style="border-right:6px solid var(--mint-deep);">
      <h3 style="color:var(--mint-deep);">🔤 حرف (${letter}) - ${titleStr}</h3>
      <p class="muted">📍 مخرج الحرف: ${letterData.place}</p>

      <div style="text-align:center; padding:20px; margin:15px 0; background:#F0FDFA; border-radius:20px;">
        <div style="font-size:100px; font-weight:bold; color:var(--mint-deep); cursor:pointer;" onclick="speakText('${letter}')">${letter}</div>
        <p style="font-size:16px; font-weight:bold; margin-top:10px;">🔊 اضغط على الحرف للاستماع</p>
      </div>

      <div style="text-align:center; margin-bottom:20px;">
        <button class="btn-record" id="trainRecordBtn" data-letter="${letter}" style="font-size:16px; padding:12px 30px;">🎤 سجل نطقك</button>
        <div id="trainFeedback" style="margin-top:12px; min-height:30px; font-size:15px; font-weight:bold;"></div>
      </div>

      <h4 style="color:var(--mint-deep);">📖 الحرف مع الحركات</h4>
      <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin:15px 0;">
        ${Object.entries(letterData.vowels).map(([key, val]) => {
          const label = { fatha: 'فتحة', damma: 'ضمة', kasra: 'كسرة', sukoon: 'سكون' }[key];
          return `
            <div style="background:white; border:2px solid var(--mint); border-radius:15px; padding:15px 20px; cursor:pointer;" onclick="speakText('${val}')">
              <div style="font-size:32px; font-weight:bold; color:var(--mint-deep);">${val}</div>
              <div style="font-size:13px; color:#6B7A99; margin-top:4px;">${label}</div>
            </div>
          `;
        }).join('')}
      </div>

      <h4 style="color:var(--mint-deep); margin-top:20px;">📝 كلمات بالحرف</h4>
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin:10px 0;">
        ${[...letterData.words.start, ...letterData.words.middle, ...letterData.words.end].map(word => `
          <span style="background:#EAF6F4; padding:8px 16px; border-radius:20px; font-size:16px; font-weight:bold; cursor:pointer;" onclick="speakText('${word}')">${word} 🔊</span>
        `).join('')}
      </div>

      <h4 style="color:var(--mint-deep); margin-top:20px;">✍️ جمل تدريبية</h4>
      ${letterData.sentences.map(sentence => `
        <div style="background:white; padding:12px; border-radius:12px; margin-bottom:8px; font-size:16px; line-height:1.8; cursor:pointer; border:1px solid var(--line);" onclick="speakText('${sentence}')">
          ${sentence}
          <span style="float:left;">🔊</span>
        </div>
      `).join('')}

      <div style="margin-top:20px; padding-top:20px; border-top:2px dashed var(--line);">
        <button class="btn btn-soft btn-sm" id="backToTrainingBtn" style="border-radius:50px;">← رجوع لقائمة الحروف</button>
      </div>
    </div>
  `;

  /* ═══ [إصلاح] تسجيل نطق الحرف — MediaRecorder بدلاً من SpeechRecognition ═══ */
  const recordBtn = area.querySelector('#trainRecordBtn');
  if (recordBtn) {
    recordBtn.onclick = function() {
      const l = this.dataset.letter;
      const feedbackEl = area.querySelector('#trainFeedback');
      if (feedbackEl) {
        feedbackEl.innerHTML = '⏳ جاري التسجيل...';
        feedbackEl.style.color = 'var(--mint-deep)';
      }

      startLetterRecording(l, (transcript, analysis, audioUrl) => {
        // 1) فشل التسجيل تماماً
        if (!audioUrl) {
          if (feedbackEl) {
            feedbackEl.innerHTML = '❌ تعذر التسجيل. تأكد من صلاحية الميكروفون.';
            feedbackEl.style.color = 'var(--fail)';
          }
          return;
        }

        // 2) الرسالة الافتراضية: تشجيع + استماع
        let msg = '🎉 أحسنت! استمع لتسجيلك وحاول مرة أخرى.';
        let msgColor = 'var(--success)';

        // 3) لو نجح التعرف على النص (نادر مع الحرف المفرد) نضيف التفاصيل
        if (transcript && analysis) {
          if (analysis.isMatch) {
            msg = `✅ ممتاز! نطق (${l}) صحيح.`;
            showNotification('أحسنت! نطق صحيح 🎉', 'success');
          } else {
            msg = `📝 ${getDisorderFeedback(analysis.disorderType)}`;
            msgColor = '#7a5c0a';
          }
        } else {
          // حتى بدون تعرف، نرسل إشعار تشجيع
          showNotification('أحسنت! استمع لتسجيلك 🎧', 'success');
        }

        // 4) عرض المشغّل + الرسالة
        if (feedbackEl) {
          feedbackEl.style.color = msgColor;
          feedbackEl.innerHTML =
            `<div style="margin-top:10px;padding:10px;background:#E8F5E9;border:2px solid #4CAF50;border-radius:10px;">` +
            `<audio controls src="${audioUrl}" style="width:100%;margin-bottom:6px;"></audio>` +
            `<div style="color:${msgColor};text-align:center;font-size:14px;">${msg}</div>` +
            `</div>`;
        }
      });
    };
  }

  const backBtn = area.querySelector('#backToTrainingBtn');
  if (backBtn) {
    backBtn.onclick = () => {
      area.innerHTML = `
        <div class="card" style="text-align:center; padding:40px;">
          <div style="font-size:60px;">👆</div>
          <h3 style="color:var(--mint-deep); margin-top:10px;">اختر حرفاً من الأعلى لبدء التدريب</h3>
          <p class="muted">ستظهر هنا واجهة التدريب مع التسجيل والتقييم</p>
        </div>
      `;
    };
  }

  area.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
/* ─── [END SEC-34] ─── */

/* ─── [SEC-35] الصفحة الرئيسية — Home Page ─── */
function renderHome(app) {
  renderTopbar(app, 'منارة النطق', 'المنصة التدريبية المباشرة');
  const banner = document.createElement('div');
  banner.className = 'card home-hero';
  banner.innerHTML = `
    <div class="home-hero-text">
      <h2>أهلًا بك في منارة النطق</h2>
      <p class="home-hero-lead">نتدرب على الحروف والكلمات خطوة بخطوة، حتى يصبح النطق واضحًا وواثقًا.</p>
      <p>منصة تشخيص وتدريب النطق الشاملة: تشخيص 28 حرفاً مع الصوت والصورة وإدارة الجلسات الأسبوعية العلاجية المباشرة والخطة الفردية (IEP).</p>
      <p class="muted" style="font-size:14px;">استكشف القوائم التعليمية والألعاب التفاعلية أدناه.</p>
      <div class="home-hero-actions">
        <button class="btn home-hero-start" id="btnStartTrainingHome">ابدأ التدريب</button>
        ${!state.user ? '<button class="btn btn-soft" id="btnAuthHome">تسجيل الدخول / إنشاء حساب</button>' : ''}
      </div>
    </div>
    <div class="home-hero-logo">
      <img src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-logo-vertical-v2.webp" alt="شعار منارة النطق — منصة تشخيص وتدريب النطق">
    </div>
  `;
  app.appendChild(banner);
  const startBtn = banner.querySelector('#btnStartTrainingHome');
  if (startBtn) startBtn.onclick = () => { state.view = 'letter-training'; render(); };
  if (!state.user) {
    const authBtn = banner.querySelector('#btnAuthHome');
    if (authBtn) authBtn.onclick = () => { state.view = 'auth'; render(); };
  }
  const stats = document.createElement('div');
  stats.className = 'home-stats';
  stats.innerHTML = `
    <div class="home-stat"><strong>28</strong><span>حرفًا للتشخيص والتدريب</span></div>
    <div class="home-stat"><strong>+470</strong><span>بطاقة مصوّرة للحروف والكلمات</span></div>
    <div class="home-stat"><strong>🎙️</strong><span>جلسات حروف وكلمات بالصور</span></div>
    <div class="home-stat"><strong>⭐</strong><span>نجوم واحتفال عند الإنجاز</span></div>
  `;
  app.appendChild(stats);

  const sectionsHead = document.createElement('div');
  sectionsHead.className = 'home-section-head';
  sectionsHead.innerHTML = `
    <h2>أقسام المنصة</h2>
    <p>${!state.user ? 'تصفّح وجرّب بدون تسجيل — وحفظ تقدمك ونجومك ونقاطك يكون بعد إنشاء الحساب.' : 'اختر قسمًا وابدأ التدريب، تقدمك ونجومك محفوظة في حسابك.'}</p>
  `;
  app.appendChild(sectionsHead);

  const grid = document.createElement('div');
  grid.className = 'home-sections-grid';
  VOCAB_CATEGORIES.forEach(category => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.cursor = 'pointer';
    card.style.transition = '0.2s';
    card.onmouseover = () => { card.style.transform = 'translateY(-4px)'; };
    card.onmouseout = () => { card.style.transform = 'translateY(0)'; };
    const imgMap = {
      'الأشكال': 'shapes', 'الألوان': 'colors', 'الفاكهة': 'fruits', 'الخضروات': 'vegetables',
      'الحيوانات': 'animals', 'النباتات': 'plants', 'أعضاء الجسم': 'body',
      'الأثاث': 'furniture', 'الحشرات': 'insects', 'الطيور': 'birds'
    };
    const img = imgMap[category] || 'letters';
    card.classList.add('section-card');
    card.innerHTML = `
      <img class="section-card-img" src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-section-${img}.webp" alt="${category}" loading="lazy">
      <h3>${category}</h3>
      <p class="muted">${VOCAB_LISTS[category].length} كلمة تدريبية</p>
      ${!state.user ? '<span class="guest-badge">جرّب بدون تسجيل</span>' : ''}
      <button class="btn btn-soft btn-sm">استكشف القائمة</button>
    `;
    card.onclick = () => {
      state.view = 'vocab-list';
      state.currentVocabCategory = category;
      render();
    };
    grid.appendChild(card);
  });
  const lettersCard = document.createElement('div');
  lettersCard.className = 'card';
  lettersCard.style.cursor = 'pointer';
  lettersCard.style.transition = '0.2s';
  lettersCard.onmouseover = () => { lettersCard.style.transform = 'translateY(-4px)'; };
  lettersCard.onmouseout = () => { lettersCard.style.transform = 'translateY(0)'; };
  lettersCard.classList.add('section-card');
  lettersCard.innerHTML = `
    <img class="section-card-img" src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-section-letters.webp" alt="الحروف الأبجدية" loading="lazy">
    <h3>الحروف الأبجدية</h3>
    <p class="muted">28 حرفاً مع الصور التوضيحية</p>
    ${!state.user ? '<span class="guest-badge">جرّب بدون تسجيل</span>' : ''}
    <button class="btn btn-soft btn-sm">عرض الحروف</button>
  `;
  lettersCard.onclick = () => { state.view = 'letter-display'; render(); };
  grid.appendChild(lettersCard);

  const trainingCard = document.createElement('div');
  trainingCard.className = 'card';
  trainingCard.style.cursor = 'pointer';
  trainingCard.style.transition = '0.2s';
  trainingCard.style.border = '2px solid var(--mint-deep)';
  trainingCard.onmouseover = () => { trainingCard.style.transform = 'translateY(-4px)'; };
  trainingCard.onmouseout = () => { trainingCard.style.transform = 'translateY(0)'; };
  trainingCard.classList.add('section-card');
  trainingCard.innerHTML = `
    <img class="section-card-img" src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-section-training.webp" alt="تدريب الحروف التفاعلي" loading="lazy">
    <h3>تدريب الحروف التفاعلي</h3>
    <p class="muted">جلسات تدريب لكل حرف بالكلمات والصور والنطق المسجل</p>
    ${!state.user ? '<span class="guest-badge">جرّب بدون تسجيل</span>' : ''}
    <button class="btn btn-soft btn-sm">ابدأ التدريب</button>
  `;
  trainingCard.onclick = () => { state.view = 'letter-training'; render(); };
  grid.appendChild(trainingCard);

  const gamesCard = document.createElement('div');
  gamesCard.className = 'card';
  gamesCard.style.cursor = 'pointer';
  gamesCard.style.transition = '0.2s';
  gamesCard.onmouseover = () => { gamesCard.style.transform = 'translateY(-4px)'; };
  gamesCard.onmouseout = () => { gamesCard.style.transform = 'translateY(0)'; };
  gamesCard.classList.add('section-card');
  gamesCard.innerHTML = `
    <img class="section-card-img" src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-section-games.webp" alt="الألعاب التعليمية" loading="lazy">
    <h3>الألعاب التعليمية</h3>
    <p class="muted">اختر الحرف الصحيح وطابق الكلمة مع الصورة</p>
    ${!state.user ? '<span class="guest-badge">جرّب بدون تسجيل</span>' : ''}
    <button class="btn btn-soft btn-sm">العب الآن</button>
  `;
  gamesCard.onclick = () => { state.view = 'games'; render(); };
  grid.appendChild(gamesCard);
  const parentGuideCard = document.createElement('div');
  parentGuideCard.className = 'card';
  parentGuideCard.style.cursor = 'pointer';
  parentGuideCard.style.transition = '0.2s';
  parentGuideCard.onmouseover = () => { parentGuideCard.style.transform = 'translateY(-4px)'; };
  parentGuideCard.onmouseout = () => { parentGuideCard.style.transform = 'translateY(0)'; };
  parentGuideCard.classList.add('section-card');
  parentGuideCard.innerHTML = `
    <img class="section-card-img" src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-section-parents.webp" alt="توجيهات أولياء الأمور" loading="lazy">
    <h3>توجيهات أولياء الأمور</h3>
    <p class="muted">نصائح وتمارين منزلية لتحسين النطق</p>
    ${!state.user ? '<span class="guest-badge">جرّب بدون تسجيل</span>' : ''}
    <button class="btn btn-soft btn-sm">عرض التوجيهات</button>
  `;
  parentGuideCard.onclick = () => { state.view = 'parent-guide'; render(); };
  grid.appendChild(parentGuideCard);
  app.appendChild(grid);

  const how = document.createElement('div');
  how.className = 'card home-how';
  how.innerHTML = `
    <h2>كيف تعمل المنصة؟</h2>
    <div class="home-steps">
      <div class="home-step"><span class="home-step-num">1</span><h3>شخّص النطق</h3><p class="muted">تشخيص 28 حرفًا مع الصوت والصورة لمعرفة الحروف التي تحتاج تدريبًا.</p></div>
      <div class="home-step"><span class="home-step-num">2</span><h3>درّب خطوة بخطوة</h3><p class="muted">جلسات تدريب بالحروف والكلمات والصور والنطق المسجل خطوة بخطوة.</p></div>
      <div class="home-step"><span class="home-step-num">3</span><h3>تابع التقدم والنجوم</h3><p class="muted">نجوم واحتفال عند الإنجاز ومتابعة مستمرة للتقدم.</p></div>
    </div>
    ${!state.user ? '<p class="home-save-note">💾 حفظ التقدم والاسم والنجوم والنقاط يكون بعد إنشاء الحساب — التجربة بدون تسجيل لا تحفظ شيئًا.</p>' : ''}
  `;
  app.appendChild(how);

  const audience = document.createElement('div');
  audience.className = 'card home-audience';
  audience.innerHTML = `
    <h2>للأهل والمعلمين</h2>
    <div class="home-audience-grid">
      <div><h3>📧 تقارير ولي الأمر</h3><p class="muted">تقرير جاهز لولي الأمر بعد الجلسة يصل إلى بريد الطالب المسجل مع تعليق المعلم.</p></div>
      <div><h3>💬 رسائل الأهل</h3><p class="muted">ولي الأمر يرسل ملاحظته من صفحة الطالب والمعلم يرد عليها.</p></div>
      <div><h3>⭐ تقييم ولي الأمر</h3><p class="muted">تقييم بالنجوم وملاحظة بعد كل جلسة يصل إلى المعلم.</p></div>
      <div><h3>📁 ملف إنجاز المعلم</h3><p class="muted">شواهد وأدلة تلقائية من عمل المعلم داخل المنصة.</p></div>
      <div><h3>🎯 خطط فردية</h3><p class="muted">خطة فردية (IEP) وجلسات أسبوعية علاجية مباشرة لكل طالب.</p></div>
      <div><h3>🏠 تدريب منزلي</h3><p class="muted">تمارين ونجوم واحتفال يحفّز الطفل في البيت.</p></div>
    </div>
  `;
  app.appendChild(audience);

  const cta = document.createElement('div');
  cta.className = 'card home-cta';
  cta.innerHTML = `
    <img src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-logo-icon.webp" alt="شعار منارة النطق">
    <h2>ابدأ رحلة النطق الواضح اليوم</h2>
    <p>${!state.user ? 'أنشئ حسابك ليُحفظ تقدم طفلك ونجومه ونقاطه، أو تابع التجربة بدون تسجيل.' : 'تقدمك ونجومك محفوظة في حسابك، أكمل التدريب من حيث توقفت.'}</p>
    <div class="home-hero-actions" style="justify-content:center;">
      ${!state.user ? '<button class="btn home-hero-start" id="btnRegisterCta">إنشاء حساب مجاني</button><button class="btn btn-soft" id="btnTryCta">تابع التجربة بدون تسجيل</button>' : '<button class="btn home-hero-start" id="btnTryCta">ابدأ التدريب</button>'}
    </div>
  `;
  app.appendChild(cta);
  const registerCta = cta.querySelector('#btnRegisterCta');
  if (registerCta) registerCta.onclick = () => { state.view = 'auth'; render(); };
  const tryCta = cta.querySelector('#btnTryCta');
  if (tryCta) tryCta.onclick = () => { state.view = 'letter-training'; render(); };
}
/* ─── [END SEC-35] ─── */


/* ─── [SEC-36] صفحة قائمة المفردات — Vocabulary List ─── */
function renderVocabList(app) {
  const category = state.currentVocabCategory || 'الفاكهة';
  const items = VOCAB_LISTS[category] || [];
  renderTopbar(app, `📚 ${category}`, `${items.length} كلمة تدريبية`, () => {
    state.view = 'home';
    render();
  });
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <h3 style="margin-bottom:4px;">📖 ${category}</h3>
    <p class="muted">اضغط على أي كلمة للاستماع إلى نطقها الصحيح</p>
    <div class="vocab-grid">
      ${items.map(item => `
        <div class="vocab-item" onclick="speakText('${item.word}')">
          <img class="vocab-img" src="https://pub-8f83fb6338db4c5aac3fd512bef2610f.r2.dev/manarat-vocabimg-${encodeURIComponent(category)}-${encodeURIComponent(item.word)}.webp" alt="${item.word}" loading="lazy" onerror="this.outerHTML='<span class=\'icon\'>${item.icon}</span>'">
          <span class="word">${item.word}</span>
        </div>
      `).join('')}
    </div>
  `;
  app.appendChild(card);
}
/* ─── [END SEC-36] ─── */


/* ─── [SEC-37] التشخيص الشامل — Comprehensive Diagnosis ─── */
function renderComprehensiveDiagnosis(container) {
  container.innerHTML = '';
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <h3>🩺 التشخيص الشامل لحالة الطالب</h3>
    <hr style="border:0;border-top:1px solid var(--line);margin:8px 0 12px 0;">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
      <div>
        <span style="font-weight:bold;">👂 السمع</span>
        <div class="diag-option-group" id="hearingGroup">
          ${['normal:طبيعي', 'weak:ضعيف سمع', 'deaf:أصم'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.hearing === val;
            return `<span class="diag-option ${sel ? (val === 'normal' ? 'selected-green' : 'selected-red') : ''}" data-key="hearing" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">🦻 المعين السمعي</span>
        <div class="diag-option-group" id="hearingAidGroup">
          ${['none:لا يستخدم', 'wearing:يستخدم'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.hearingAid === val;
            return `<span class="diag-option ${sel ? 'selected-green' : ''}" data-key="hearingAid" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">👁️ الإبصار</span>
        <div class="diag-option-group" id="visionGroup">
          ${['normal:طبيعي', 'weak:ضعيف', 'blind:كفيف'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.vision === val;
            return `<span class="diag-option ${sel ? (val === 'normal' ? 'selected-green' : 'selected-red') : ''}" data-key="vision" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">🦵 المشي والحركة</span>
        <div class="diag-option-group" id="movementGroup">
          ${['none:طبيعي', 'tremor:شلل اهتزازي', 'hemiplegia:شلل نصفي', 'other:شلل دماغي/آخر'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.movement === val;
            return `<span class="diag-option ${sel ? (val === 'none' ? 'selected-green' : 'selected-red') : ''}" data-key="movement" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">🧠 الانتباه والتركيز</span>
        <div class="diag-option-group" id="attentionGroup">
          ${['stable:قليل التشتت', 'distracted:يشتت انتباهه بسهولة'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.attention === val;
            return `<span class="diag-option ${sel ? (val === 'stable' ? 'selected-green' : 'selected-red') : ''}" data-key="attention" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">📖 الفهم والاستيعاب</span>
        <div class="diag-option-group" id="comprehensionGroup">
          ${['normal:يفهم التعليمات', 'difficult:يفهم بصعوبة'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.comprehension === val;
            return `<span class="diag-option ${sel ? (val === 'normal' ? 'selected-green' : 'selected-red') : ''}" data-key="comprehension" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">📏 النمو الجسدي</span>
        <div class="diag-option-group" id="physicalGroup">
          ${['normal:طبيعي', 'abnormal:غير طبيعي'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.physical === val;
            return `<span class="diag-option ${sel ? (val === 'normal' ? 'selected-green' : 'selected-red') : ''}" data-key="physical" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">🧘 الناحية النفسية</span>
        <div class="diag-option-group" id="psychologicalGroup">
          ${['stable:مستقر', 'anxious:عصبي/قلق', 'fearful:يعاني من الخوف'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.psychological === val;
            return `<span class="diag-option ${sel ? (val === 'stable' ? 'selected-green' : 'selected-red') : ''}" data-key="psychological" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">📋 الفحوصات والأشعة</span>
        <div class="diag-option-group" id="scansGroup">
          ${['none:لم تُجرَ', 'done:أُجريت'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.scans === val;
            return `<span class="diag-option ${sel ? (val === 'none' ? 'selected-green' : 'selected-red') : ''}" data-key="scans" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
        <div id="scanDetailsContainer" style="display:${state.comprehensive.scans === 'done' ? 'block' : 'none'};margin-top:4px;">
          <input class="input-sm" id="scanDetailsInput" placeholder="تفاصيل الفحوصات..." value="${state.comprehensive.scanDetails || ''}">
        </div>
      </div>
      <div>
        <span style="font-weight:bold;">🔬 العمليات الجراحية</span>
        <div class="diag-option-group" id="surgeriesGroup">
          ${['none:لم يُجرَ', 'done:أُجريت'].map(opt => {
            const [val, label] = opt.split(':');
            const sel = state.comprehensive.surgeries === val;
            return `<span class="diag-option ${sel ? (val === 'none' ? 'selected-green' : 'selected-red') : ''}" data-key="surgeries" data-value="${val}">${label}</span>`;
          }).join('')}
        </div>
        <div id="surgeryDetailsContainer" style="display:${state.comprehensive.surgeries === 'done' ? 'block' : 'none'};margin-top:4px;">
          <input class="input-sm" id="surgeryDetailsInput" placeholder="تفاصيل العمليات..." value="${state.comprehensive.surgeryDetails || ''}">
        </div>
      </div>
    </div>
  `;
  container.appendChild(card);

  const autoSaveComprehensive = async () => {
    if (!state.currentStudent?.id) return;
    try {
      await updateDoc(doc(db, "users", state.currentStudent.id), {
        comprehensive: state.comprehensive
      });
    } catch (e) {
      console.warn('تعذر الحفظ التلقائي للتشخيص الشامل:', e);
    }
  };

  const keys = ['hearing', 'hearingAid', 'vision', 'movement', 'attention', 'comprehension', 'physical', 'psychological', 'scans', 'surgeries'];
  keys.forEach(key => {
    const group = card.querySelector(`[data-key="${key}"]`)?.closest('.diag-option-group');
    if (!group) return;
    const opts = group.querySelectorAll('.diag-option');
    opts.forEach(opt => {
      opt.onclick = () => {
        const val = opt.dataset.value;
        state.comprehensive[key] = val;
        if (key === 'scans') {
          const c = card.querySelector('#scanDetailsContainer');
          if (c) c.style.display = (val === 'done') ? 'block' : 'none';
        }
        if (key === 'surgeries') {
          const c = card.querySelector('#surgeryDetailsContainer');
          if (c) c.style.display = (val === 'done') ? 'block' : 'none';
        }
        autoSaveComprehensive();
        renderComprehensiveDiagnosis(container);
      };
    });
  });
  const scanInput = card.querySelector('#scanDetailsInput');
  if (scanInput) scanInput.oninput = (e) => {
    state.comprehensive.scanDetails = e.target.value;
  };
  if (scanInput) scanInput.onblur = autoSaveComprehensive;
  const surgeryInput = card.querySelector('#surgeryDetailsInput');
  if (surgeryInput) surgeryInput.oninput = (e) => {
    state.comprehensive.surgeryDetails = e.target.value;
  };
  if (surgeryInput) surgeryInput.onblur = autoSaveComprehensive;
}
/* ─── [END SEC-37] ─── */


/* ─── [SEC-38] التشخيص المتقدم — Advanced Diagnostic (v3: إخفاء الحروف المتقنة) ─── */
function renderDiagnosticSession(app) {
  if (!state.currentStudent) {
    showToast('⚠️ اختر طالباً أولاً');
    state.view = 'teacher-dashboard';
    return render();
  }

  if (state._diagLoadedFor !== state.currentStudent.id) {
    state.diagEval = { ...(state.currentStudent.diagnostic || {}) };
    state.comprehensive = {
      hearing: 'normal', hearingAid: 'none', vision: 'normal', movement: 'none',
      attention: 'stable', comprehension: 'normal', physical: 'normal',
      psychological: 'stable', scans: 'none', surgeries: 'none',
      scanDetails: '', surgeryDetails: '',
      ...(state.currentStudent.comprehensive || {})
    };
    state._diagLoadedFor = state.currentStudent.id;
  }

  renderTopbar(app, `تشخيص: ${state.currentStudent?.fullName || 'طالب'}`, 'تقييم شامل + تشخيص الحروف المتقدم', () => {
    state.view = 'teacher-dashboard';
    render();
  });

  const nameCard = document.createElement('div');
  nameCard.className = 'card';
  nameCard.style.background = 'linear-gradient(135deg, #E0F7FA, #B2EBF2)';
  nameCard.style.border = '2px solid var(--mint-deep)';
  nameCard.innerHTML = `<h2 style="margin:0;color:var(--mint-deep);text-align:center;">👤 الطالب: ${state.currentStudent?.fullName || 'طالب' || 'غير محدد'}</h2>`;
  app.appendChild(nameCard);

  let compContainer = document.getElementById('comprehensiveContainer');
  if (!compContainer) {
    compContainer = document.createElement('div');
    compContainer.id = 'comprehensiveContainer';
    app.appendChild(compContainer);
  }
  renderComprehensiveDiagnosis(compContainer);

  const controlsCard = document.createElement('div');
  controlsCard.className = 'card';
  controlsCard.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <div>
        <h3 style="margin:0;">📋 تشخيص الحروف التفصيلي</h3>
        <p class="muted">اختر التقييم لكل حرف، أو استخدم التسجيل الصوتي لتشخيص النطق تلقائياً.</p>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-danger btn-sm" id="resetDiag">🗑️ مسح الكل</button>
        <button class="btn btn-success btn-sm" id="saveAllDiag">💾 حفظ الكل</button>
      </div>
    </div>
  `;
  app.appendChild(controlsCard);

  const resetDiagBtn = controlsCard.querySelector('#resetDiag');
  if (resetDiagBtn) resetDiagBtn.onclick = async () => {
    if (confirm('هل أنت متأكد؟ سيتم مسح تشخيص الحروف بالكامل.')) {
      state.diagEval = {};
      state.currentStudent.diagnostic = {}; 
      diagnosticAudio = { letters: {}, words: {} };
      try {
        await updateDoc(doc(db, "users", state.currentStudent.id), { diagnostic: {} });
        showToast('تم مسح تشخيص الحروف');
        render();
      } catch (e) { showToast('خطأ في المسح'); }
    }
  };

  const saveAllDiagBtn = controlsCard.querySelector('#saveAllDiag');
  if (saveAllDiagBtn) saveAllDiagBtn.onclick = async () => {
    try {
      const ref = doc(db, "users", state.currentStudent.id);
      await updateDoc(ref, {
        diagnostic: state.diagEval,
        comprehensive: state.comprehensive
      });

      state.currentStudent.diagnostic = { ...state.diagEval };
      state.currentStudent.comprehensive = { ...state.comprehensive };

      const letters = state.diagEval || {};
      const passed = []; const trained = []; const need = []; const unclear = [];
      Object.keys(letters).forEach(letter => {
        const status = letters[letter]?.status || 'none';
        if (status === 'passed') passed.push(letter);
        else if (status === 'trained') trained.push(letter);
        else if (status === 'need') need.push(letter);
        else if (status === 'unclear') unclear.push(letter);
      });
      const iepData = generateIEP(passed, trained, need, unclear, state.currentStudent);
      await setDoc(doc(db, "iep", state.currentStudent.id), iepData);
      showToast('✅ تم حفظ التشخيص وإنشاء الخطة الفردية (IEP) تلقائياً!');
    } catch (e) {
      showToast('❌ خطأ في الحفظ: ' + e.message);
    }
  };

  let container = document.getElementById('lettersContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'lettersContainer';
    container.style.marginTop = '15px';
    app.appendChild(container);
  } else {
    container.innerHTML = '';
  }

  LETTER_GROUPS.forEach(group => {
    // ✅ فلترة الحروف: نعرض فقط الحروف التي لم تصل لمرحلة "أتقن"
    const filteredLetters = group.letters.filter(letter => {
      const status = state.diagEval[letter]?.status || 'none';
      return status !== 'passed'; // إخفاء الحروف المتقنة
    });

    if (filteredLetters.length === 0) return; // إذا كانت كل حروف المجموعة متقنة، لا نعرض المجموعة

    const title = document.createElement('div');
    title.className = 'group-title';
    title.textContent = group.name;
    container.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'diag-grid';

    filteredLetters.forEach(letter => {
      const letterData = state.diagEval[letter] || {};
      const status = letterData.status || 'none';
      const titleStr = letterTitleMap[letter] || '';
      const card = document.createElement('div');
      card.className = 'letter-card';
      card.id = `letterCard_${letter}`;

      const positions = letterData.positions || { start: false, middle: false, end: false };
      const vowels = letterData.vowels || { fatha: false, damma: false, kasra: false, sukoon: false };
      const disorderType = letterData.disorderType || 'طبيعي';
      const isOrganic = letterData.isOrganic !== undefined ? letterData.isOrganic : null;
      const notes = letterData.notes || '';

      card.innerHTML = `
        <div class="letter-circle" onclick="speakText('${letter}')">${letter}</div>
        <span class="letter-title">${titleStr}</span>
        <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap;margin-bottom:4px;">
          <button class="audio-btn" onclick="speakText('${letter}')">🔊</button>
          <button class="audio-btn" onclick="speakText('${titleStr}')" title="نطق الكلمة">🔊 ${titleStr}</button>
        </div>
        <div class="record-buttons">
          <button class="btn-record" id="recordLetterBtn_${letter}" data-letter="${letter}">🎤 سجل الحرف</button>
          <button class="btn-record" id="recordWordBtn_${letter}" data-word="${titleStr}">🎤 سجل الكلمة</button>
        </div>
        <div id="feedback_${letter}" style="font-size:13px;min-height:40px;margin-bottom:4px;line-height:1.5;"></div>
        <div class="eval-btns" id="evalBtns_${letter}">
          <button class="eval-btn passed ${status === 'passed' ? 'active' : ''}" data-letter="${letter}" data-value="passed">أتقن</button>
          <button class="eval-btn trained ${status === 'trained' ? 'active' : ''}" data-letter="${letter}" data-value="trained">اجتاز بعد تدريب</button>
          <button class="eval-btn need ${status === 'need' ? 'active' : ''}" data-letter="${letter}" data-value="need">تدريب</button>
          <button class="eval-btn unclear ${status === 'unclear' ? 'active' : ''}" data-letter="${letter}" data-value="unclear">غير واضح</button>
        </div>
        <button class="letter-details-toggle" data-letter="${letter}">📌 تفاصيل متقدمة ▼</button>
        <div class="letter-details" id="details_${letter}">
          <div class="detail-row">
            <div class="label">مواقع الحرف:</div>
            <div style="display:flex; gap:12px; flex-wrap:wrap;">
              <label><input type="checkbox" data-letter="${letter}" data-pos="start" ${positions.start ? 'checked' : ''}> بداية</label>
              <label><input type="checkbox" data-letter="${letter}" data-pos="middle" ${positions.middle ? 'checked' : ''}> وسط</label>
              <label><input type="checkbox" data-letter="${letter}" data-pos="end" ${positions.end ? 'checked' : ''}> نهاية</label>
            </div>
          </div>
          <div class="detail-row">
            <div class="label">الحركات:</div>
            <div style="display:flex; gap:12px; flex-wrap:wrap;">
              <label><input type="checkbox" data-letter="${letter}" data-vowel="fatha" ${vowels.fatha ? 'checked' : ''}> فتحة</label>
              <label><input type="checkbox" data-letter="${letter}" data-vowel="damma" ${vowels.damma ? 'checked' : ''}> ضمة</label>
              <label><input type="checkbox" data-letter="${letter}" data-vowel="kasra" ${vowels.kasra ? 'checked' : ''}> كسرة</label>
              <label><input type="checkbox" data-letter="${letter}" data-vowel="sukoon" ${vowels.sukoon ? 'checked' : ''}> سكون</label>
            </div>
          </div>
          <div class="detail-row" style="grid-column:1/-1;">
            <div class="label">نوع العيب:</div>
            <select data-letter="${letter}" data-field="disorderType" id="disorderSelect_${letter}">
              ${DISORDER_TYPES.map(t => `<option value="${t}" ${t === disorderType ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
            <div id="disorderDefinition_${letter}" style="font-size:11px;color:#6B7A99;margin-top:2px;line-height:1.4;">${DISORDER_DEFINITIONS[disorderType] || ''}</div>
          </div>
          <div class="detail-row" style="grid-column:1/-1;">
            <div class="label">التصنيف:</div>
            <div class="radio-group">
              <label><input type="radio" name="organic_${letter}" data-letter="${letter}" data-field="isOrganic" value="true" ${isOrganic === true ? 'checked' : ''}> عضوي</label>
              <label><input type="radio" name="organic_${letter}" data-letter="${letter}" data-field="isOrganic" value="false" ${isOrganic === false ? 'checked' : ''}> غير عضوي</label>
              <label><input type="radio" name="organic_${letter}" data-letter="${letter}" data-field="isOrganic" value="" ${isOrganic === null ? 'checked' : ''}> غير محدد</label>
            </div>
          </div>
          <div class="detail-row" style="grid-column:1/-1;">
            <div class="label">الملاحظات:</div>
            <textarea data-letter="${letter}" data-field="notes" rows="2" placeholder="ملاحظات إضافية...">${notes}</textarea>
          </div>
        </div>
      `;
      grid.appendChild(card);

      const evalBtns = card.querySelectorAll('.eval-btn');
      evalBtns.forEach(btn => {
        btn.onclick = function(e) {
          e.stopPropagation();
          const l = this.dataset.letter;
          const v = this.dataset.value;
          if (!state.diagEval[l]) state.diagEval[l] = {};
          state.diagEval[l].status = v;
          render();
        };
      });

      const recordLetterBtn = card.querySelector(`#recordLetterBtn_${letter}`);
      if (recordLetterBtn) {
        recordLetterBtn.onclick = function() {
          const l = this.dataset.letter;
          const feedbackEl = document.getElementById(`feedback_${l}`);
          if (feedbackEl) feedbackEl.innerHTML = '⏳ جاري التسجيل...';

          startLetterRecording(l, (transcript, analysis, audioUrl) => {
            if (!audioUrl) {
              if (feedbackEl) feedbackEl.innerHTML = '❌ تعذر التسجيل. تأكد من صلاحية الميكروفون ثم حاول مجدداً.';
              return;
            }
            let msg = '🎉 أحسنت! استمع لتسجيلك ثم اختر التقييم المناسب.';
            let msgColor = '#0a7a0a';
            if (transcript && analysis) {
              if (!state.diagEval[l]) state.diagEval[l] = {};
              state.diagEval[l].disorderType = analysis.disorderType;
              if (analysis.isMatch) {
                msg = `✅ نطق (${l}) صحيح! (النص: "${transcript}")`;
              } else {
                msg = `📝 ${getDisorderFeedback(analysis.disorderType)} (النص: "${transcript}")`;
                msgColor = '#7a5c0a';
              }
            }
            const html = '<div style="margin-top:8px;padding:10px;background:#E8F5E9;border:2px solid #4CAF50;border-radius:10px;">' +
              `<audio controls src="${audioUrl}" style="width:100%;margin-bottom:6px;"></audio>` +
              `<div style="color:${msgColor};font-weight:bold;text-align:center;font-size:13px;">${msg}</div>` +
              '</div>';
            if (feedbackEl) feedbackEl.innerHTML = html;
          });
        };
      }

      const recordWordBtn = card.querySelector(`#recordWordBtn_${letter}`);
      if (recordWordBtn) {
        recordWordBtn.onclick = function() {
          const word = this.dataset.word;
          const l = letter;
          const feedbackEl = document.getElementById(`feedback_${l}`);
          startRecording(word, (transcript, analysis, audioUrl) => {
            if (!transcript) {
              if (feedbackEl) feedbackEl.innerHTML = '❌ لم يتم التقاط أي صوت. حاول مرة أخرى.';
              return;
            }
            if (analysis.isMatch) {
              if (feedbackEl) feedbackEl.innerHTML = `✅ ممتاز! نطق (${word}) صحيح. (النص: "${transcript}")`;
              showToast('🎉 أحسنت! نطق صحيح');
            } else {
              const similarity = analysis.similarityPercent !== undefined ? ` | التشابه: ${analysis.similarityPercent}%` : '';
              if (feedbackEl) feedbackEl.innerHTML = `❌ (${word}) غير صحيحة: ${getDisorderFeedback(analysis.disorderType)} (النص: "${transcript}")${similarity}`;
              showToast('💪 لا بأس، حاول مرة أخرى');
            }
          });
        };
      }

      const toggleBtn = card.querySelector('.letter-details-toggle');
      const detailsDiv = card.querySelector(`#details_${letter}`);
      if (toggleBtn && detailsDiv) {
        toggleBtn.onclick = function() {
          detailsDiv.classList.toggle('open');
          this.textContent = detailsDiv.classList.contains('open') ? '📌 تفاصيل متقدمة ▲' : '📌 تفاصيل متقدمة ▼';
        };
        if (Object.keys(letterData).length > 0) {
          detailsDiv.classList.add('open');
          toggleBtn.textContent = '📌 تفاصيل متقدمة ▲';
        }
      }

      detailsDiv.querySelectorAll('input[type="checkbox"][data-pos]').forEach(cb => {
        cb.onchange = function() {
          const l = this.dataset.letter;
          const pos = this.dataset.pos;
          if (!state.diagEval[l]) state.diagEval[l] = {};
          if (!state.diagEval[l].positions) state.diagEval[l].positions = { start: false, middle: false, end: false };
          state.diagEval[l].positions[pos] = this.checked;
        };
      });
      detailsDiv.querySelectorAll('input[type="checkbox"][data-vowel]').forEach(cb => {
        cb.onchange = function() {
          const l = this.dataset.letter;
          const vowel = this.dataset.vowel;
          if (!state.diagEval[l]) state.diagEval[l] = {};
          if (!state.diagEval[l].vowels) state.diagEval[l].vowels = { fatha: false, damma: false, kasra: false, sukoon: false };
          state.diagEval[l].vowels[vowel] = this.checked;
        };
      });
      detailsDiv.querySelectorAll('select[data-field="disorderType"]').forEach(sel => {
        sel.onchange = function() {
          const l = this.dataset.letter;
          if (!state.diagEval[l]) state.diagEval[l] = {};
          state.diagEval[l].disorderType = this.value;
          const defDiv = document.getElementById(`disorderDefinition_${l}`);
          if (defDiv) defDiv.textContent = DISORDER_DEFINITIONS[this.value] || '';
        };
      });
      detailsDiv.querySelectorAll('input[type="radio"][data-field="isOrganic"]').forEach(radio => {
        radio.onchange = function() {
          const l = this.dataset.letter;
          if (!state.diagEval[l]) state.diagEval[l] = {};
          state.diagEval[l].isOrganic = this.value === 'true' ? true : this.value === 'false' ? false : null;
        };
      });
      detailsDiv.querySelectorAll('textarea[data-field="notes"]').forEach(ta => {
        ta.oninput = function() {
          const l = this.dataset.letter;
          if (!state.diagEval[l]) state.diagEval[l] = {};
          state.diagEval[l].notes = this.value;
        };
      });
    });

    container.appendChild(grid);
  });
}
/* ─── [END SEC-38] ─── */
           

/* ─── [SEC-39] توليد الخطة الفردية — IEP Generator ─── */
function generateIEP(passed, trained, need, unclear, student) {
  const studentName = student?.fullName || 'الطالب';
  let diagnosisText = `الطالب: ${studentName}\n\n`;
  if (passed.length > 0) diagnosisText += `✅ الحروف المتقنة: ${passed.join('، ')}\n`;
  if (trained.length > 0) diagnosisText += `🔄 الحروف التي اجتازها بعد تدريب: ${trained.join('، ')}\n`;
  if (need.length > 0) diagnosisText += `⚠️ الحروف التي تحتاج إلى تدريب: ${need.join('، ')}\n`;
  if (unclear.length > 0) diagnosisText += `❌ الحروف غير الواضحة: ${unclear.join('، ')}\n`;
  if (need.length === 0 && unclear.length === 0 && trained.length === 0) {
    diagnosisText += `\n🎉 الطالب أتقن جميع الحروف بشكل ممتاز.`;
  } else {
    diagnosisText += `\n📋 ملخص: يعاني الطالب من صعوبات في نطق بعض الحروف، ويحتاج إلى برنامج تدريبي مكثف.`;
  }

  let disorderDetails = '';
  const diag = state.diagEval || {};
  Object.keys(diag).forEach(letter => {
    const data = diag[letter];
    if (data.disorderType && data.disorderType !== 'طبيعي') {
      disorderDetails += `- حرف (${letter}): ${data.disorderType}`;
      if (data.isOrganic !== null && data.isOrganic !== undefined) disorderDetails += ` - ${data.isOrganic ? 'عضوي' : 'غير عضوي'}`;
      if (data.notes) disorderDetails += ` - ملاحظات: ${data.notes}`;
      disorderDetails += '\n';
    }
  });
  if (disorderDetails) {
    diagnosisText += `\n📌 تفاصيل العيوب:\n${disorderDetails}`;
  }

  const targetLetters = [...need, ...unclear, ...trained];
  const targetLettersStr = targetLetters.length > 0 ? targetLetters.join('، ') : 'جميع الحروف';
  let longGoal = targetLetters.length === 0
    ? `تعزيز مهارات النطق لدى الطالب والحفاظ على المكتسبات اللغوية.`
    : `تمكين الطالب من نطق الحروف المستهدفة (${targetLettersStr}) بشكل صحيح في جميع مواضع الكلمة.`;

  let shortGoals = targetLetters.length === 0
    ? `1. تعزيز النطق الصحيح للحروف المتقنة.\n2. تطوير مهارات الاستماع والتمييز السمعي.\n3. تحسين الطلاقة اللغوية.`
    : `1. أن ينطق الطالب الحروف المستهدفة (${targetLettersStr}) بشكل مفرد وصحيح.\n2. أن ينطق الطالب الحروف المستهدفة في بداية الكلمة ووسطها ونهايتها.\n3. أن يستخدم الطالب الحروف المستهدفة في جمل بسيطة.\n4. أن يميز الطالب سمعياً بين الحروف المتشابهة.`;

  let notes = targetLetters.length === 0
    ? `- الاستمرار في تدريبات النطق اليومية.\n- تشجيع الطالب على القراءة والمحادثة.\n- متابعة تقدم الطالب بشكل دوري.`
    : `- تخصيص 10-15 دقيقة يومياً للتدريب على الحروف المستهدفة.\n- استخدام المرآة لتدريب الطالب على مخارج الحروف.\n- تدريبات سمعية للتمييز بين الحروف المتشابهة.\n- متابعة مع أخصائي النطق بشكل دوري.`;

  return {
    diagnosis: diagnosisText,
    longGoal,
    shortGoals,
    notes,
    updatedAt: new Date().toISOString(),
    passed,
    trained,
    need,
    unclear
  };
}
window.generateIEP = generateIEP;
/* ─── [END SEC-39] ─── */


/* ─── [SEC-40] صفحة الطالب — Student Menu ─── */
async function renderStudentMenu(app) {
  renderTopbar(app, 'صفحة الطالب والجلسات', 'متابعة مستوى النطق والتقييمات');
  let container = document.getElementById('studentContent');
  if (!container) {
    container = document.createElement('div');
    container.id = 'studentContent';
    app.appendChild(container);
  } else {
    container.innerHTML = '';
  }

  const uDoc = await getDoc(doc(db, "users", state.user.uid));
  const studentData = uDoc.data() || {};
  const diag = studentData.diagnostic || {};
  const passed = ALL_LETTERS.filter(l => diag[l]?.status === 'passed');
  const need = ALL_LETTERS.filter(l => diag[l]?.status === 'need' || diag[l]?.status === 'unclear');
  const points = calculateStudentPoints(studentData);

  const summary = document.createElement('div');
  summary.className = 'card';
  summary.innerHTML = `
    <h3>📊 ملخص مستوى الطالب والنطق</h3>
    <div><strong>الحروف المتقنة:</strong> ${passed.length ? passed.join(' - ') : 'لا يوجد'}</div>
    <div><strong>حروف تحتاج تدريب:</strong> ${need.length ? need.join(' - ') : 'لا يوجد'}</div>
    <div style="margin-top:8px;"><strong>🏆 النقاط التحفيزية:</strong> ${points} نقطة</div>
    <button class="btn btn-primary btn-sm" id="achievementBtn" style="margin-top:10px;">🏆 ملف الإنجاز</button>
  `;
  container.appendChild(summary);

  const achvBtn = summary.querySelector('#achievementBtn');
  if (achvBtn) achvBtn.onclick = () => {
    state.currentStudent = { id: state.user.uid, ...studentData };
    state.view = 'achievement';
    render();
  };

  const sessionsCard = document.createElement('div');
  sessionsCard.className = 'card';
  sessionsCard.innerHTML = '<h3>📂 سجل جلسات التدريب الخاصة بك</h3>';
  try {
    const qS = query(collection(db, "sessions"), where("studentId", "==", state.user.uid));
    const snap = await getDocs(qS);
    if (snap.empty) {
      sessionsCard.innerHTML += '<p class="muted">لا توجد جلسات مسجلة.</p>';
    } else {
      const allS = [];
      snap.forEach(d => allS.push({ id: d.id, ...d.data() }));
      allS.sort((a, b) => (a.sessionNumber || 0) - (b.sessionNumber || 0));
      allS.forEach(sess => {
        const typeInfo = SESSION_TYPES.find(t => t.id === sess.sessionType) || SESSION_TYPES[0];
        const sItem = document.createElement('div');
        sItem.className = 'session-card';
        sItem.innerHTML = `
          <div>
            <span class="badge badge-assigned">${typeInfo.icon} ${typeInfo.name}</span>
            <strong>حرف ${sess.letter}</strong> - #${sess.sessionNumber || '?'} - ${sess.date}
            <div style="font-size:12px;color:#6B7A99;">${sess.goal}</div>
          </div>
          <button class="btn btn-primary btn-sm" id="openSess_${sess.id}">فتح الجلسة</button>
        `;
        sessionsCard.appendChild(sItem);
        setTimeout(() => {
          const openBtn = document.getElementById(`openSess_${sess.id}`);
          if (openBtn) openBtn.onclick = () => {
            state.currentSession = { id: sess.id, ...sess };
            state.view = 'single-session';
            render();
          };
        }, 0);
      });
    }
  } catch (e) {
    sessionsCard.innerHTML += `<p class="muted">⚠️ خطأ في تحميل الجلسات: ${e.message}</p>`;
  }
  container.appendChild(sessionsCard);
}
/* ─── [END SEC-40] ─── */


/* ─── [SEC-41] إدارة جلسات التدريب (v11: إخفاء مخرج الحرف في الثروة اللغوية) ─── */
async function renderSpeechSessions(app) {
  if (!state.currentStudent) {
    showToast('اختر طالباً أولاً');
    state.view = state.role === 'admin' ? 'admin-dashboard' : (state.managedSchool ? 'school-dashboard' : 'teacher-dashboard');
    return render();
  }

  const backTarget = state.role === 'admin' ? 'admin-dashboard' : (state.managedSchool ? 'school-dashboard' : (state.role === 'teacher' ? 'teacher-dashboard' : 'student-menu'));
  renderTopbar(app, `سجل جلسات: ${state.currentStudent.fullName || 'طالب'}`, 'إضافة وتدريب ورصد التقييم', () => {
    state.view = backTarget; render();
  });

  const diag = (state.currentStudent && state.currentStudent.diagnostic) ? state.currentStudent.diagnostic : (state.diagEval || {});
  
  const needLetters = ALL_LETTERS.filter(letter => {
    const status = diag[letter]?.status || diag[letter];
    return status === 'need' || status === 'unclear';
  });

  const targetTeacherId = state.currentStudent.teacherId || 'none';

  let existingSessions = [];
  let sessionsLoadError = false;
  try {
    let qS;
    if (isSchoolManagerOnly()) {
      // مدير المدرسة: قيد المعلم لازم حتى تثبت القواعد أن الجلسات
      // لمعلم مدرسته؛ الاستعلام بالطالب وحده ترفضه القواعد كله.
      qS = query(collection(db, "sessions"), where("studentId", "==", state.currentStudent.id), where("teacherId", "==", targetTeacherId));
    } else {
      // أرشيف الطالب كاملًا لمعلمه الحالي، بما فيه جلسات معلميه السابقين
      qS = query(collection(db, "sessions"), where("studentId", "==", state.currentStudent.id));
    }
    const snap = await getDocs(qS);
    snap.forEach(d => existingSessions.push({ id: d.id, ...d.data() }));
  } catch (e) { console.error('خطأ في جلب الجلسات:', e); sessionsLoadError = true; }

  function getSuggestedSessionType(letter) {
    const letterSessions = existingSessions
      .filter(s => s.letter === letter)
      .sort((a, b) => (a.sessionType || 0) - (b.sessionType || 0));
    if (letterSessions.length === 0) return 1; 
    const maxType = Math.max(...letterSessions.map(s => s.sessionType || 0));
    return maxType >= 4 ? 1 : maxType + 1;
  }

  // ✅ دالة تحديد المخرج تلقائياً بناءً على الحرف
  function getPlaceByLetter(letter) {
    if (['ب', 'م', 'و', 'ف'].includes(letter)) return PLACE_OPTIONS[0]; // شفوي
    if (['ت', 'ث', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ل', 'ن'].includes(letter)) return PLACE_OPTIONS[1]; // أسناني لثوي
    if (['ج', 'ك', 'ق', 'ي'].includes(letter)) return PLACE_OPTIONS[2]; // لهوي
    if (['أ', 'هـ', 'ع', 'ح', 'خ', 'غ'].includes(letter)) return PLACE_OPTIONS[3]; // حلقي
    return PLACE_OPTIONS[0];
  }

  const defaultLetter = needLetters.length > 0 ? needLetters[0] : ALL_LETTERS[0];
  const defaultSessionType = defaultLetter ? getSuggestedSessionType(defaultLetter) : 1;
  const defaultPlace = getPlaceByLetter(defaultLetter);

  const addCard = document.createElement('div');
  addCard.className = 'card';
  addCard.style.borderRadius = '20px';
  addCard.innerHTML = `
    <h3>➕ إضافة جلسة تدريب جديدة</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
      
      <div>
        <label style="font-weight:bold;display:block;margin-bottom:4px;">📚 نوع الجلسة:</label>
        <select id="sessType">
          ${SESSION_TYPES.map(t => `<option value="${t.id}" ${t.id === defaultSessionType ? 'selected' : ''}>${t.icon} ${t.name}</option>`).join('')}
          <option value="5" ${defaultSessionType === 5 ? 'selected' : ''}>💡 الثروة اللغوية (بيئة الطفل)</option>
        </select>
      </div>

      <div id="letterSelectionDiv">
        <label style="font-weight:bold;display:block;margin-bottom:4px;">🔤 اختر الحرف:</label>
        <select id="sessLetter">
          ${needLetters.length > 0 
            ? needLetters.map(l => `<option value="${l}" ${l === defaultLetter ? 'selected' : ''}>حرف ${l} (يحتاج تدريب)</option>`).join('') 
            : ALL_LETTERS.map(l => `<option value="${l}">حرف ${l}</option>`).join('')}
        </select>
      </div>

      <div id="vocabSelectionDiv" style="display:none;">
        <label style="font-weight:bold;display:block;margin-bottom:4px;">📂 اختر القسم:</label>
        <select id="sessVocabCategory">
          ${Object.keys(window.VOCAB_CATEGORIES_DATA || {}).map(cat => `<option value="${cat}">${cat}</option>`).join('')}
        </select>
      </div>

      <div>
        <label style="font-weight:bold;display:block;margin-bottom:4px;">📅 التاريخ:</label>
        <input type="date" id="sessDate" value="${new Date().toISOString().split('T')[0]}">
      </div>
      <div>
        <label style="font-weight:bold;display:block;margin-bottom:4px;">⏱️ المدة:</label>
        <input type="text" id="sessDuration" value="30 دقيقة">
      </div>
      <div>
        <label style="font-weight:bold;display:block;margin-bottom:4px;">🛠️ الأدوات:</label>
        <select id="sessTools">${TOOLS_OPTIONS.map(t => `<option value="${t}">${t}</option>`).join('')}</select>
      </div>
      
      <!-- ✅ حقل مخرج الحرف (مخفي افتراضياً إذا كانت الثروة اللغوية) -->
      <div id="placeSelectionDiv">
        <label style="font-weight:bold;display:block;margin-bottom:4px;">📍 مخرج الحرف:</label>
        <select id="sessPlace">${PLACE_OPTIONS.map(p => `<option value="${p}" ${p === defaultPlace ? 'selected' : ''}>${p}</option>`).join('')}</select>
      </div>

      <div style="grid-column:1/-1;">
        <label style="font-weight:bold;display:block;margin-bottom:4px;">🎯 الهدف:</label>
        <input type="text" id="sessGoal" placeholder="نطق الحرف أو إتقان كلمات...">
      </div>
      <div style="grid-column:1/-1;">
        <label style="font-weight:bold;display:block;margin-bottom:4px;">📋 الطريقة:</label>
        <select id="sessMethod">${METHOD_OPTIONS.map(m => `<option value="${m}">${m}</option>`).join('')}</select>
      </div>
    </div>
    <button class="btn btn-primary" id="createSessBtn" style="border-radius:50px;padding:10px 30px;margin-top:12px;">🚀 إنشاء الجلسة</button>
  `;
  if (!isSchoolManagerOnly()) app.appendChild(addCard);

  const letterSelect = addCard.querySelector('#sessLetter');
  const typeSelect = addCard.querySelector('#sessType');
  const letterDiv = addCard.querySelector('#letterSelectionDiv');
  const vocabDiv = addCard.querySelector('#vocabSelectionDiv');
  const placeDiv = addCard.querySelector('#placeSelectionDiv'); // ✅ القسم الجديد
  const placeSelect = addCard.querySelector('#sessPlace');

  if (letterSelect) {
    letterSelect.onchange = () => {
      const selectedLetter = letterSelect.value;
      typeSelect.value = getSuggestedSessionType(selectedLetter);
      placeSelect.value = getPlaceByLetter(selectedLetter);
    };
  }

  if (typeSelect) {
    typeSelect.onchange = () => {
      if (typeSelect.value === '5') {
        letterDiv.style.display = 'none';
        vocabDiv.style.display = 'block';
        placeDiv.style.display = 'none'; // ✅ إخفاء مخرج الحرف
      } else {
        letterDiv.style.display = 'block';
        vocabDiv.style.display = 'none';
        placeDiv.style.display = 'block'; // ✅ إظهار مخرج الحرف
        const selectedLetter = letterSelect.value;
        typeSelect.value = getSuggestedSessionType(selectedLetter);
        placeSelect.value = getPlaceByLetter(selectedLetter);
      }
    };
  }

  const createBtn = addCard.querySelector('#createSessBtn');
  if (createBtn) createBtn.onclick = async () => {
    if (!state.currentStudent || !state.user) return;
    
    const sessionType = parseInt(typeSelect.value);
    let letter = null;
    let categoryName = null;
    
    if (sessionType === 5) {
      categoryName = addCard.querySelector('#sessVocabCategory').value;
      letter = 'ثروة لغوية'; 
    } else {
      letter = letterSelect.value;
    }

    let sessionTeacherId = state.user.uid; 
    if (state.role === 'admin' || state.managedSchool) {
      sessionTeacherId = (targetTeacherId && targetTeacherId !== 'none') ? targetTeacherId : state.user.uid;
    }

    try {
      const qCount = query(collection(db, "sessions"), where("studentId", "==", state.currentStudent.id));
      const snapCount = await getDocs(qCount);
      const sessionNumber = snapCount.size + 1;

      await addDoc(collection(db, "sessions"), {
        studentId: state.currentStudent.id,
        teacherId: sessionTeacherId,
        studentName: state.currentStudent.fullName || 'طالب',
        letter: letter, 
        sessionType: sessionType, 
        sessionNumber, 
        vocabCategory: categoryName,
        date: addCard.querySelector('#sessDate').value,
        duration: addCard.querySelector('#sessDuration').value.trim(),
        goal: addCard.querySelector('#sessGoal').value.trim() || (sessionType === 5 ? `إتقان كلمات قسم ${categoryName}` : getDefaultGoal(letter, sessionType)), 
        tools: addCard.querySelector('#sessTools').value,
        place: sessionType === 5 ? null : addCard.querySelector('#sessPlace').value, // ✅ حفظ null للثروة اللغوية
        method: addCard.querySelector('#sessMethod').value,
        evaluation: 'none', successRate: 0, notes: '', recommendations: '',
        disorderType: diag[letter]?.disorderType || 'طبيعي',
        createdAt: new Date().toISOString()
      });
      showToast(`✅ تمت إضافة الجلسة رقم (${sessionNumber}) بنجاح!`);
      render();
    } catch (e) { 
      console.error(e);
      showToast('❌ فشل في إضافة الجلسة: ' + e.message); 
    }
  };

  const listCard = document.createElement('div');
  listCard.className = 'card';
  listCard.innerHTML = '<h3>📋 الجلسات المسجلة للطالب</h3>';
  try {
    if (sessionsLoadError) {
      listCard.innerHTML += '<p class="muted">تعذر تحميل الجلسات. تحقق من الاتصال وحاول مرة أخرى.</p>';
    } else if (existingSessions.length === 0) {
      listCard.innerHTML += '<p class="muted">لا توجد جلسات سابقة.</p>';
    } else {
      existingSessions.sort((a, b) => (a.sessionNumber || 0) - (b.sessionNumber || 0));
      existingSessions.forEach(sess => {
        const typeInfo = SESSION_TYPES.find(t => t.id === sess.sessionType) || (sess.sessionType === 5 ? {icon: '💡', name: 'ثروة لغوية'} : SESSION_TYPES[0]);
        const row = document.createElement('div');
        row.className = 'session-card';
        row.style.borderRight = `4px solid ${sess.evaluation === 'passed' ? '#2E7D32' : sess.evaluation === 'trained' ? '#0288D1' : '#F57F17'}`;
        row.innerHTML = `
          <div>
            <span class="badge badge-assigned">${typeInfo.icon} ${typeInfo.name}</span>
            ${sess.teacherId && state.user && sess.teacherId !== state.user.uid && state.role === 'teacher' ? '<span class="badge" style="background:#FEF3C7;color:#92400E;">📂 من أرشيف معلم سابق</span>' : ''}
            <strong>#${sess.sessionNumber || '?'}</strong> - ${sess.date} | ${sess.sessionType === 5 ? sess.vocabCategory : 'حرف (' + sess.letter + ')'}
            <div style="font-size:12px;color:#6B7A99;">🎯 ${sess.goal}</div>
          </div>
          <button class="btn btn-soft btn-sm" id="viewSess_${sess.id}">📖 فتح</button>
        `;
        listCard.appendChild(row);
        setTimeout(() => {
          const viewBtn = document.getElementById(`viewSess_${sess.id}`);
          if (viewBtn) viewBtn.onclick = () => { state.currentSession = sess; state.view = 'single-session'; render(); };
        }, 0);
      });
    }
  } catch (e) { listCard.innerHTML += `<p class="muted">⚠️ خطأ: ${e.message}</p>`; }
  app.appendChild(listCard);
}
/* ─── [END SEC-41] ─── */


/* ═══════════════════════════════════════════════════════════
   نهاية الجزء 4/6
   ═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   الجزء 5/6 — الجلسة الفردية + الألعاب + ولي الأمر + الخطة الأسبوعية + ملفات الإنجاز
   ═══════════════════════════════════════════════════════════ */
/* ─── [SEC-42] عرض جلسة واحدة — Single Session (v15: الإصلاح النهائي للبيانات الفارغة) ─── */
async function renderSingleSession(app) {
  const sess = state.currentSession;
  if (!sess) {
    state.view = state.role === 'teacher' || state.role === 'admin' ? 'student-menu' : 'home';
    return render();
  }

  const typeInfo = SESSION_TYPES.find(t => t.id === sess.sessionType) || (sess.sessionType === 5 ? {icon: '💡', name: 'ثروة لغوية'} : SESSION_TYPES[0]);
  const letter = sess.letter || '';
  const teacherName = state.user?.displayName || state.user?.email || 'المعلم';
  const days = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const dayName = sess.date ? (days[new Date(sess.date + 'T00:00:00').getDay()] || '') : '';
  const backTarget = state.role === 'teacher' || state.role === 'admin' ? 'speech-sessions' : 'student-menu';

  renderTopbar(app, `${typeInfo.icon} ${typeInfo.name}`, sess.sessionType === 5 ? `قسم: ${sess.vocabCategory}` : `حرف (${letter}) - #${sess.sessionNumber || '?'}`, () => {
    state.view = backTarget;
    render();
  });

  let letterData = null;
  if (sess.sessionType !== 5) {
    try {
      if (typeof window.getLetterData === 'function') {
        letterData = await window.getLetterData(letter);
      }
    } catch (e) { console.warn(e); }

    if (!letterData) {
      letterData = LETTER_DATABASE[letter] || {
        place: 'مخرج الحرف العام',
        vowels: { fatha: `${letter}َ`, damma: `${letter}ُ`, kasra: `${letter}ِ`, sukoon: `${letter}ْ` },
        words: { start: [`${letter}َـ`], middle: [`ـ${letter}ـ`], end: [`ـ${letter}`] },
        sentences: [`جملة تدريبية لحرف ${letter}.`]
      };
    }
  }

  const currentEval = sess.evaluation || 'none';
  const evalLabels = { 'passed': '✅ اجتاز', 'trained': '🔄 اجتاز بعد تدريب', 'need': '⚠️ يحتاج تدريب', 'unclear': '❌ غير واضح', 'none': '⏳ قيد التقييم' };
  const evalColors = { 'passed': '#2E7D32', 'trained': '#0288D1', 'need': '#F57F17', 'unclear': '#C62828', 'none': '#6B7A99' };
  const recommendations = sess.recommendations || sess.notes || '';
  const letterDiagnostic = state.currentStudent?.diagnostic?.[letter] || state.diagEval?.[letter] || {};
  const currentDisorderType = sess.disorderType || letterDiagnostic.disorderType || 'طبيعي';

  const infoCard = document.createElement('div');
  infoCard.className = 'card';
  infoCard.style.borderRadius = '24px';
  infoCard.style.borderRight = '6px solid var(--mint-deep)';

  infoCard.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;background:#F0F7FF;padding:16px;border-radius:18px;margin-bottom:16px;">
      <div><strong>📅 اليوم:</strong> ${dayName}</div>
      <div><strong>📆 التاريخ:</strong> ${sess.date}</div>
      <div><strong>⏱️ المدة:</strong> ${sess.duration || '30 دقيقة'}</div>
      <div><strong>🔢 رقم الجلسة:</strong> #${sess.sessionNumber || '?'}</div>
    </div>
    <div><strong>🎯 الهدف:</strong> ${sess.goal}</div>
    <div><strong>🛠️ الأدوات:</strong> ${sess.tools || 'غير محدد'}</div>
    ${sess.sessionType !== 5 ? `<div><strong>📍 مخرج الحرف:</strong> ${sess.place || letterData.place || 'غير محدد'}</div>` : ''}
    <div><strong>📋 الطريقة:</strong> ${sess.method || 'غير محددة'}</div>

    <div style="margin-top:12px;">
      <label><strong>📝 التوصيات (اختياري):</strong></label>
      ${(state.role === 'teacher' || state.role === 'admin') && !isSchoolManagerOnly() ?
        `<textarea id="recommendationsInput" rows="2" style="width:100%;padding:8px 12px;border-radius:12px;border:1.5px solid var(--line);font-family:'Tajawal';font-size:14px;margin-top:4px;">${recommendations}</textarea>` :
        `<div style="background:#f9f9f9;padding:8px 12px;border-radius:12px;margin-top:4px;">${recommendations || 'لا توجد توصيات'}</div>`
      }
    </div>

    <hr style="border:0;border-top:2px dashed var(--line);margin:16px 0;">
    <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;">
      <div><strong>📊 التقييم الحالي:</strong> <span style="font-size:18px;font-weight:bold;color:${evalColors[currentEval]};">${evalLabels[currentEval]}</span> ${sess.successRate ? `| 📈 نسبة النجاح: <strong>${sess.successRate}%</strong>` : ''}</div>
      <div><strong>🧑‍🏫 مدرب النطق:</strong> ${teacherName}</div>
    </div>

    ${(state.role === 'teacher' || state.role === 'admin') && !isSchoolManagerOnly() ? `
      <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
        <button class="btn-eval" data-value="passed" style="background:#E8F5E9;color:#2E7D32;border:2px solid #2E7D32;border-radius:50px;padding:8px 20px;font-weight:bold;cursor:pointer;${currentEval === 'passed' ? 'box-shadow:0 0 0 3px #2E7D32;' : ''}">✅ اجتاز</button>
        <button class="btn-eval" data-value="trained" style="background:#E3F2FD;color:#0288D1;border:2px solid #0288D1;border-radius:50px;padding:8px 20px;font-weight:bold;cursor:pointer;${currentEval === 'trained' ? 'box-shadow:0 0 0 3px #0288D1;' : ''}">🔄 اجتاز بعد تدريب</button>
        <button class="btn-eval" data-value="need" style="background:#FFF8E1;color:#F57F17;border:2px solid #F57F17;border-radius:50px;padding:8px 20px;font-weight:bold;cursor:pointer;${currentEval === 'need' ? 'box-shadow:0 0 0 3px #F57F17;' : ''}">⚠️ يحتاج تدريب</button>
        <button class="btn-eval" data-value="unclear" style="background:#FFEBEE;color:#C62828;border:2px solid #C62828;border-radius:50px;padding:8px 20px;font-weight:bold;cursor:pointer;${currentEval === 'unclear' ? 'box-shadow:0 0 0 3px #C62828;' : ''}">❌ لم يجتز</button>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span>📊 نسبة النجاح:</span>
          <input type="range" id="successRange" min="0" max="100" value="${sess.successRate || 0}" style="width:120px;">
          <span id="successValue" style="font-weight:bold;color:var(--mint-deep);min-width:40px;">${sess.successRate || 0}%</span>
          <button class="btn btn-sm btn-primary" id="saveRateBtn" style="border-radius:50px;padding:4px 14px;">حفظ النسبة</button>
        </div>
      </div>
      <div style="margin-top:10px;display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-success btn-sm" id="saveEvalBtn" style="border-radius:50px;padding:8px 24px;">💾 حفظ التقييم والتوصيات</button>
        <button class="btn btn-soft btn-sm" id="resetEvalBtn" style="border-radius:50px;padding:8px 24px;">🔄 إعادة ضبط</button>
        ${sess.sessionType < 4 ? `<button class="btn btn-primary btn-sm" id="goNextBtn" style="border-radius:50px;padding:8px 24px;">➡️ الانتقال للجلسة التالية</button>` : ''}
        <button class="btn btn-danger btn-sm" id="deleteSessBtn" style="border-radius:50px;padding:8px 24px;">🗑️ حذف الجلسة</button>
        <button class="btn btn-success btn-sm" id="sendToParentBtn" style="border-radius:50px;padding:8px 24px;">📤 إرسال لولي الأمر</button>
      </div>
    ` : `<div style="margin-top:12px;background:#F0F7FF;padding:12px;border-radius:16px;font-size:14px;color:#0288D1;">💡 ${isSchoolManagerOnly() ? 'أنت تطلع على الجلسة للمتابعة فقط، والتقييم لمعلم الطالب.' : 'التقييم متاح للمعلم فقط.'}</div>`}
  `;
  app.appendChild(infoCard);

  if ((state.role === 'teacher' || state.role === 'admin') && !isSchoolManagerOnly()) {
    const sendToParentBtn = infoCard.querySelector('#sendToParentBtn');
    if (sendToParentBtn) {
      sendToParentBtn.onclick = () => {
        const studentData = state.currentStudent || {};
        const recInput = document.getElementById('recommendationsInput');
        const sessionData = { ...sess, recommendations: (recInput ? recInput.value : '') || sess.recommendations || '', evaluation: sess.evaluation || 'none', successRate: sess.successRate || 0 };
        if (typeof window.sendSessionToParent === 'function') window.sendSessionToParent(sessionData, studentData);
        else showToast('⚠️ دالة الإرسال غير متوفرة');
      };
    }

    if (typeof window.createAIButton === 'function') {
      const aiSection = document.createElement('div');
      aiSection.className = 'card';
      aiSection.style.cssText = 'background:linear-gradient(135deg, #F3E8FF, #EDE9FE);border:2px solid #7C3AED;text-align:center;margin-top:16px;';
      aiSection.innerHTML = `<h3 style="color:#6D28D9;margin-bottom:8px;">🤖 أدوات الذكاء الاصطناعي</h3><div id="aiButtonsContainer" style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;"></div>`;
      const container = aiSection.querySelector('#aiButtonsContainer');
      container.appendChild(window.createAIButton(sess, state.currentStudent || {}));
      if (window.createHomeworkButton) container.appendChild(window.createHomeworkButton(sess, state.currentStudent || {}));
      if (window.createShortStoryButton) container.appendChild(window.createShortStoryButton(sess, state.currentStudent || {}));
      app.appendChild(aiSection);
    }

    let selectedEval = currentEval;
    let selectedRate = sess.successRate || 0;
    const evalBtns = infoCard.querySelectorAll('.btn-eval');
    evalBtns.forEach(btn => {
      btn.onclick = function() {
        selectedEval = this.dataset.value;
        evalBtns.forEach(b => b.style.boxShadow = 'none');
        this.style.boxShadow = '0 0 0 3px ' + evalColors[selectedEval];
      };
    });

    const range = infoCard.querySelector('#successRange');
    const successValue = infoCard.querySelector('#successValue');
    if (range && successValue) range.oninput = () => { selectedRate = parseInt(range.value); successValue.textContent = selectedRate + '%'; };

    const saveRateBtn = infoCard.querySelector('#saveRateBtn');
    if (saveRateBtn) saveRateBtn.onclick = async () => { try { await updateDoc(doc(db, "sessions", sess.id), { successRate: selectedRate }); showToast('تم حفظ نسبة النجاح'); } catch (e) { showToast('خطأ: ' + e.message); } };

    const saveEvalBtn = infoCard.querySelector('#saveEvalBtn');
    if (saveEvalBtn) saveEvalBtn.onclick = async () => {
      try {
        const recInput = infoCard.querySelector('#recommendationsInput');
        const recText = recInput ? recInput.value : '';
        await updateDoc(doc(db, "sessions", sess.id), { evaluation: selectedEval, successRate: selectedRate, recommendations: recText });
        showToast('تم حفظ التقييم والتوصيات');
        state.currentSession = { ...sess, evaluation: selectedEval, successRate: selectedRate, recommendations: recText };
        const scrollY = window.scrollY; render(); setTimeout(() => window.scrollTo(0, scrollY), 50);
        if (sess.sessionType !== 5) checkAndSuggestMastery(sess.studentId, sess.letter);
      } catch (e) { showToast('خطأ: ' + e.message); }
    };

    const resetEvalBtn = infoCard.querySelector('#resetEvalBtn');
    if (resetEvalBtn) resetEvalBtn.onclick = async () => {
      try {
        await updateDoc(doc(db, "sessions", sess.id), { evaluation: 'none', successRate: 0, recommendations: '' });
        showToast('تم إعادة ضبط التقييم');
        state.currentSession = { ...sess, evaluation: 'none', successRate: 0, recommendations: '' };
        const scrollY = window.scrollY; render(); setTimeout(() => window.scrollTo(0, scrollY), 50);
      } catch (e) { showToast('خطأ: ' + e.message); }
    };

    const goNextBtn = infoCard.querySelector('#goNextBtn');
    if (goNextBtn) goNextBtn.onclick = async () => {
      const nextType = sess.sessionType + 1;
      if (nextType <= 4) {
        try {
          const qCount = query(collection(db, "sessions"), where("studentId", "==", sess.studentId));
          const snapCount = await getDocs(qCount);
          await addDoc(collection(db, "sessions"), {
            studentId: sess.studentId, teacherId: state.user.uid, studentName: sess.studentName || 'غير محدد', letter: sess.letter, sessionType: nextType,
            sessionNumber: snapCount.size + 1, date: new Date().toISOString().split('T')[0],
            duration: sess.duration || '30 دقيقة', goal: getDefaultGoal(sess.letter, nextType),
            tools: sess.tools, method: sess.method, evaluation: 'none', successRate: 0, notes: '', recommendations: '',
            createdAt: new Date().toISOString()
          });
          showToast('تم إنشاء الجلسة التالية'); state.view = 'speech-sessions'; render();
        } catch (e) { showToast('خطأ: ' + e.message); }
      } else { showToast('هذه آخر جلسة'); }
    };

    const deleteBtn = infoCard.querySelector('#deleteSessBtn');
    if (deleteBtn) deleteBtn.onclick = async () => {
      if (confirm('هل أنت متأكد من حذف هذه الجلسة؟')) {
        try { await deleteDoc(doc(db, "sessions", sess.id)); showToast('تم الحذف'); state.view = 'speech-sessions'; render(); }
        catch (e) { showToast('خطأ: ' + e.message); }
      }
    };
  }

  const trainCard = document.createElement('div');
  trainCard.className = 'card';
  trainCard.style.borderRadius = '24px';
  let content = '';
  const st = sess.sessionType || 1;

  const savedRecordingHtml = (rec) => {
    if (!rec || typeof rec.base64 !== 'string' || !rec.base64.startsWith('data:audio')) return '';
    const savedAt = rec.savedAt ? new Date(rec.savedAt).toLocaleString('ar-SA') : '';
    return `<div style="padding:10px;background:white;border:2px solid #4CAF50;border-radius:12px;margin-bottom:8px;"><audio controls src="${rec.base64}" style="width:100%;"></audio>${savedAt ? `<div style="font-size:12px;color:#6B7A99;text-align:center;margin-top:4px;">محفوظ: ${savedAt}</div>` : ''}</div>`;
  };
  const beforeSaved = savedRecordingHtml(sess.beforeRecording);
  const afterSaved = savedRecordingHtml(sess.afterRecording);
  // مدير المدرسة يطلع فقط: لا قسم تسجيل في جلسته
  const recordSection = isSchoolManagerOnly() ? '' : `
    <div style="margin:16px 0;">
      <div id="beforeSection" style="background:#FFF3E0;border:2px solid #FF9800;border-radius:16px;padding:14px;margin-bottom:12px;display:block;">
        <h4 style="margin:0 0 8px 0;color:#E65100;">🔴 تسجيل قبل التدريب</h4>
        ${beforeSaved}
        <div id="beforeContent" style="text-align:center;"><button class="btn-record" id="recordBeforeBtn" data-letter="${letter}">🎤 ${beforeSaved ? 'إعادة التسجيل' : 'سجل الآن'}</button></div>
        <div id="beforePreview" style="margin-top:10px;"></div>
      </div>
      <div id="afterSection" style="background:#E8F5E9;border:2px solid #4CAF50;border-radius:16px;padding:14px;display:block;">
        <h4 style="margin:0 0 8px 0;color:#1B5E20;">🟢 تسجيل بعد التدريب</h4>
        ${afterSaved}
        <div id="afterContent" style="text-align:center;"><button class="btn-record" id="recordAfterBtn" data-letter="${letter}">🎤 ${afterSaved ? 'إعادة التسجيل' : 'سجل الآن'}</button></div>
        <div id="afterPreview" style="margin-top:10px;"></div>
      </div>
    </div>
  `;

  if (st === 5) {
    const category = sess.vocabCategory || 'الأسرة';
    const words = window.VOCAB_CATEGORIES_DATA ? (window.VOCAB_CATEGORIES_DATA[category] || []) : [];
    const wordEval = sess.wordsEvaluation || {}; 
    content = `
      <div style="text-align:center; padding:10px;">
        <h3 style="color:var(--mint-deep); margin-bottom:15px;">💡 الثروة اللغوية: ${category}</h3>
        <div style="display:flex; flex-wrap:wrap; gap:15px; justify-content:center;">
          ${words.map(word => {
            const evalStatus = wordEval[word] || 'none';
            const btnColor = evalStatus === 'correct' ? '#E8F5E9' : (evalStatus === 'wrong' ? '#FFEBEE' : 'white');
            const borderColor = evalStatus === 'correct' ? '#2E7D32' : (evalStatus === 'wrong' ? '#C62828' : 'var(--line)');
            return `
              <div style="background:${btnColor}; border:2px solid ${borderColor}; border-radius:16px; padding:15px; text-align:center; width:140px;">
                <div style="font-size:20px; font-weight:bold; cursor:pointer; margin-bottom:10px;" onclick="speakText('${word}')">${word} 🔉</div>
                <div style="margin-bottom:10px;" id="imgBtn_${word}"></div>
                <div style="display:flex; gap:8px; justify-content:center;">
                  <button class="btn btn-sm" style="background:#E8F5E9; border:1px solid #2E7D32; color:#2E7D32;" onclick="evaluateWord('${word}', 'correct')">✅ صح</button>
                  <button class="btn btn-sm" style="background:#FFEBEE; border:1px solid #C62828; color:#C62828;" onclick="evaluateWord('${word}', 'wrong')">❌ خطأ</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  } else if (st === 1) {
    content = `
      <div style="text-align:center;padding:20px;">
        <div style="font-size:80px;font-weight:bold;color:var(--mint-deep);cursor:pointer;padding:20px;background:white;border-radius:30px;display:inline-block;" onclick="speakText('${letter}')">${letter}</div>
        <p style="font-size:18px;font-weight:bold;margin-top:15px;">🔊 اضغط للاستماع</p>
        <div style="margin-top:20px;background:#f9f9f9;padding:15px;border-radius:12px;text-align:right;"><p style="font-weight:bold;">📍 مخرج الحرف:</p><p>${letterData.place || 'غير محدد'}</p></div>
        ${recordSection}
      </div>
    `;
  } else if (st === 2) {
    const vowelKeys = ['fatha', 'damma', 'kasra', 'sukoon'];
    const vowelLabels = { fatha: 'فتحة', damma: 'ضمة', kasra: 'كسرة', sukoon: 'سكون' };
    const vowelChars = letterData.vowels || {};
    content = `
      <div style="text-align:center;">
        <h3>📖 الحرف مع الحركات</h3>
        <div style="display:flex;gap:20px;justify-content:center;flex-wrap:wrap;margin:20px 0;">
          ${vowelKeys.map(v => `
            <div style="background:white;border-radius:20px;padding:15px 25px;box-shadow:0 2px 8px rgba(0,0,0,0.1);cursor:pointer;" onclick="speakText('${vowelChars[v] || ''}')">
              <div style="font-size:40px;font-weight:bold;color:var(--mint-deep);">${vowelChars[v] || ''}</div>
              <div style="margin-top:5px;color:#6B7A99;">${vowelLabels[v]}</div>
            </div>
          `).join('')}
        </div>
        ${recordSection}
      </div>
    `;
  } else if (st === 3) {
    const positionsData = letterData.words || {};
    // ✅ التحقق من وجود كلمات
    const hasWords = (positionsData.start && positionsData.start.length > 0) || 
                     (positionsData.middle && positionsData.middle.length > 0) || 
                     (positionsData.end && positionsData.end.length > 0);

    if (!hasWords) {
      content = `
        <div style="text-align:center; padding:30px; background:#FFF3E0; border-radius:16px; border:2px dashed #FF9800; margin:20px 0;">
          <h3 style="color:#E65100;">⚠️ لم يتم العثور على كلمات</h3>
          <p style="color:#555;">البيانات المحفوظة لهذا الحرف فارغة أو لم يتم توليدها بعد. يرجى الضغط على زر "توليد محتوى الحرف" بالأسفل لتوليد الكلمات.</p>
        </div>
        ${recordSection}
      `;
    } else {
      const positions = [
        { label: 'بداية الكلمة', words: positionsData.start || [] },
        { label: 'وسط الكلمة', words: positionsData.middle || [] },
        { label: 'نهاية الكلمة', words: positionsData.end || [] }
      ];
      content = `
        <div>
          <h3 style="text-align:center;">📝 الحرف في كلمات</h3>
          ${positions.map(pos => `
            <div style="margin:15px 0;">
              <h4 style="color:var(--mint-deep);">${pos.label}</h4>
              <div style="display:flex;gap:12px;flex-wrap:wrap;">
                ${pos.words.map(word => `
                  <span class="word-chip" data-word="${word}" style="background:#EAF6F4;padding:8px 16px;border-radius:20px;font-size:18px;font-weight:bold;cursor:pointer;display:inline-flex;align-items:center;gap:6px;" onclick="speakText('${word}')">${word}</span>
                `).join('')}
              </div>
            </div>
          `).join('')}
          ${recordSection}
        </div>
      `;
    }
  } else if (st === 4) {
    const sentences = letterData.sentences || [];
    content = `
      <div>
        <h3 style="text-align:center;">✍️ الحرف في جمل</h3>
        <div style="margin:20px 0;">
          ${sentences.map(sentence => `
            <div style="background:white;padding:15px;border-radius:12px;margin-bottom:10px;font-size:18px;line-height:1.8;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <span style="flex:1;cursor:pointer;" onclick="speakText('${sentence}')">${sentence}</span>
              <span class="sentence-actions" data-sentence="${sentence}"><button class="speak-btn" onclick="speakText('${sentence}')" style="background:var(--mint);color:white;border:none;border-radius:50%;width:36px;height:36px;cursor:pointer;font-size:14px;">🔊</button></span>
            </div>
          `).join('')}
        </div>
        ${recordSection}
      </div>
    `;
  }

  trainCard.innerHTML = content;
  app.appendChild(trainCard);

  // ✅ إضافة أزرار الصور
  if (typeof window.createImageButton === 'function') {
    trainCard.querySelectorAll('.word-chip').forEach(chip => {
      const word = chip.dataset.word;
      if (word) chip.appendChild(window.createImageButton(word));
    });
    trainCard.querySelectorAll('.sentence-actions').forEach(container => {
      const sentence = container.dataset.sentence;
      if (sentence) {
        const mainWord = sentence.split(' ')[0].replace(/[.,!؟]/g, '');
        if (mainWord && mainWord.length > 2) container.appendChild(window.createImageButton(mainWord));
      }
    });
    if (st === 5) {
      const category = sess.vocabCategory || 'الأسرة';
      const words = window.VOCAB_CATEGORIES_DATA[category] || [];
      words.forEach(word => {
        const btnContainer = document.getElementById(`imgBtn_${word}`);
        if (btnContainer) btnContainer.appendChild(window.createImageButton(word));
      });
    }
  }

  // ✅ إضافة قسم توليد الحروف
  if (state.role === 'teacher' || state.role === 'admin') {
    if (st !== 5) {
      const generateLetterSection = document.createElement('div');
      generateLetterSection.className = 'card';
      generateLetterSection.style.cssText = 'background:linear-gradient(135deg, #F3E8FF, #EDE9FE);border:2px solid #7C3AED;text-align:center;margin-top:16px;';
      generateLetterSection.innerHTML = `
        <h3 style="color:#6D28D9;margin-bottom:8px;">📚 توليد محتوى هذا الحرف بالذكاء الاصطناعي</h3>
        <div id="generateLetterContainer" style="text-align:center;"></div>
      `;
      const genContainer = generateLetterSection.querySelector('#generateLetterContainer');
      if (typeof window.createGenerateLetterButton === 'function') {
        // ✅ تحديث الصفحة بعد التوليد
        genContainer.appendChild(window.createGenerateLetterButton(letter, () => { setTimeout(() => { render(); }, 1000); }));
      }
      app.appendChild(generateLetterSection);
    }
  }

  // ✅ تشغيل التسجيل
  const beforePreview = trainCard.querySelector('#beforePreview');
  const afterPreview = trainCard.querySelector('#afterPreview');
  const beforeContent = trainCard.querySelector('#beforeContent');
  const afterContent = trainCard.querySelector('#afterContent');

  function setupRecording(btnId, type, previewEl, contentEl) {
    const btn = trainCard.querySelector('#' + btnId);
    if (!btn) return;
    btn.onclick = function() {
      const l = this.dataset.letter;
      contentEl.innerHTML = '<div style="color:#0288D1;font-weight:bold;">⏳ جاري التسجيل...</div>';
      startLetterRecording(l, async (transcript, analysis, audioUrl) => {
        if (!audioUrl) {
          contentEl.innerHTML = `<button class="btn-record" id="${btnId}" data-letter="${l}">🎤 حاول مرة أخرى</button>`;
          setupRecording(btnId, type, previewEl, contentEl);
          return;
        }
        previewEl.innerHTML = `
          <div style="padding:10px;background:white;border:2px dashed #0288D1;border-radius:12px;">
            <audio controls src="${audioUrl}" style="width:100%;margin-bottom:8px;"></audio>
            <button class="btn btn-success btn-sm" id="save-${type}-btn">💾 حفظ</button>
          </div>
        `;
        previewEl.querySelector('#save-' + type + '-btn').onclick = async () => {
          try {
            const response = await fetch(audioUrl);
            const blob = await response.blob();
            const base64 = await blobToBase64(blob);
            await updateDoc(doc(db, "sessions", sess.id), {
              [type === 'before' ? 'beforeRecording' : 'afterRecording']: { base64, savedAt: new Date().toISOString(), size: blob.size }
            });
            previewEl.innerHTML = `<div style="padding:10px;background:white;border:2px solid #4CAF50;border-radius:12px;"><audio controls src="${base64}" style="width:100%;"></audio></div>`;
            contentEl.innerHTML = '<div style="color:#2E7D32;font-weight:bold;">✅ تم التسجيل</div>';
            showToast('تم الحفظ');
          } catch (e) { showToast('خطأ: ' + e.message); }
        };
      });
    };
  }

  if (st !== 5) {
    setupRecording('recordBeforeBtn', 'before', beforePreview, beforeContent);
    setupRecording('recordAfterBtn', 'after', afterPreview, afterContent);
  }
}
/* ─── [END SEC-42] ─── */



/* ─── [SEC-43] اقتراح الإتقان — Mastery Suggestion (v3: نافذة مخصصة) ─── */
async function checkAndSuggestMastery(studentId, letter) {
  try {
    const qS = query(
      collection(db, "sessions"),
      where("studentId", "==", studentId),
      where("letter", "==", letter)
    );
    const snap = await getDocs(qS);
    const sessions = [];
    snap.forEach(d => sessions.push({ id: d.id, ...d.data() }));

    const successful = sessions.filter(s => s.evaluation === 'passed' || s.evaluation === 'trained');
    const totalNeeded = 4;

    if (successful.length >= totalNeeded) {
      // ✅ استخدام النافذة المخصصة بدلاً من confirm
      window.customConfirm(
        '🎉 اقتراح الإتقان',
        `الطالب أتم ${totalNeeded} جلسات ناجحة لحرف (${letter}). هل تريد نقل الحرف إلى المتقن؟`,
        async () => {
          try {
            const studentDoc = await getDoc(doc(db, "users", studentId));
            if (studentDoc.exists()) {
              const studentData = studentDoc.data();
              const diag = studentData.diagnostic || {};
              diag[letter] = diag[letter] || {};
              diag[letter].status = 'passed';
              await updateDoc(doc(db, "users", studentId), { diagnostic: diag });
              showToast(`✅ تم نقل حرف (${letter}) إلى المتقن!`);
              showNotification(`تم نقل حرف (${letter}) إلى المتقن`, 'success');
            }
          } catch (e) {
            showToast('❌ فشل حفظ الإتقان: ' + e.message);
          }
        }
      );
    }
  } catch (e) {
    console.error('خطأ في التحقق من الإتقان:', e);
  }
}
/* ─── [END SEC-43] ─── */


/* ─── [SEC-44] سجل الجلسات — Sessions Log (v3: دعم تصفح المعلمين) ─── */
async function renderSessionsLog(app) {
  if (!state.user) {
    showToast('⚠️ يجب تسجيل الدخول أولاً');
    state.view = 'home';
    return render();
  }

  // تحديد المعلم المستهدف (إما أنا، أو معلم أتصفحه كمدير)
  const targetTeacherId = state.targetTeacherId || state.user.uid;
  const isViewingOther = isViewingOtherTeacher();
  const titleName = isViewingOther ? (state.targetTeacherName || 'المعلم') : 'جلساتي';
  
  const backTarget = (state.role === 'admin' || state.user.email === 'manarat.alnutq@gmail.com') 
    ? 'admin-dashboard' 
    : (state.managedSchool ? 'school-dashboard' : 'teacher-dashboard');

  renderTopbar(app, `📊 سجل الجلسات`, isViewingOther ? `عرض جلسات: ${titleName}` : 'جلساتك المسجلة', () => {
    state.targetTeacherId = null;
    state.targetTeacherAliasIds = [];
    state.targetTeacherName = null;
    state.view = backTarget;
    render();
  });

  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
      <h3 style="margin:0;">📋 ${isViewingOther ? 'جلسات المعلم: ' + titleName : 'جلساتي'}</h3>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" id="printSessionsLogBtn" style="border-radius:50px;padding:6px 16px;">🖨️ طباعة</button>
      </div>
    </div>
    <div id="sessionsStatsBox" style="background:#F0F9FF; padding:12px; border-radius:10px; margin-bottom:15px; text-align:center; font-size:14px; color:#155E75;"></div>
  `;
  app.appendChild(card);

  const tableContainer = document.createElement('div');
  tableContainer.className = 'table-container';
  card.appendChild(tableContainer);

  const printBtn = card.querySelector('#printSessionsLogBtn');
  if (printBtn) {
    printBtn.onclick = () => printSessionsLog();
  }

  function getStudentNameById(studentId) {
    const allStudents = [...state.myStudents, ...state.freeStudents];
    const found = allStudents.find(s => s.id === studentId);
    return found ? (found.fullName || found.email || 'غير محدد') : null;
  }

  try {
    const sessionById = new Map();
    for (const tid of (getTargetTeacherIds().length ? getTargetTeacherIds() : [targetTeacherId])) {
      const snap = await getDocs(query(collection(db, "sessions"), where("teacherId", "==", tid)));
      snap.forEach(d => { if (!sessionById.has(d.id)) sessionById.set(d.id, { id: d.id, ...d.data() }); });
    }
    const allSessions = [...sessionById.values()];

    allSessions.sort((a, b) => {
      const dateA = new Date(a.date || 0);
      const dateB = new Date(b.date || 0);
      if (dateB.getTime() !== dateA.getTime()) return dateB - dateA;
      return (b.sessionNumber || 0) - (a.sessionNumber || 0);
    });

    const statsBox = card.querySelector('#sessionsStatsBox');
    if (statsBox) {
      const totalSessions = allSessions.length;
      const evaluatedSessions = allSessions.filter(s => s.evaluation && s.evaluation !== 'none');
      const avgSuccess = evaluatedSessions.length > 0
        ? Math.round(evaluatedSessions.reduce((sum, s) => sum + (s.successRate || 0), 0) / evaluatedSessions.length)
        : 0;
      statsBox.innerHTML = `
        📊 إجمالي الجلسات: <strong>${totalSessions}</strong> | 
        ✅ مقيمة: <strong>${evaluatedSessions.length}</strong> | 
        📈 متوسط النجاح: <strong>${avgSuccess}%</strong>
      `;
    }

    if (allSessions.length === 0) {
      tableContainer.innerHTML = '<p class="muted" style="text-align:center;padding:20px;">لا توجد جلسات مسجلة.</p>';
    } else {
      const table = document.createElement('table');
      table.className = 'sessions-table';
      table.innerHTML = `
        <thead>
          <tr>
            <th>م</th>
            <th>التاريخ</th>
            <th>الطالب</th>
            <th>الحرف</th>
            <th>نوع الجلسة</th>
            <th>التقييم</th>
            <th>النسبة</th>
            ${!isViewingOther ? '<th>حذف</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${allSessions.map((sess, index) => {
            let studentName = sess.studentName;
            if (!studentName) studentName = getStudentNameById(sess.studentId) || 'غير محدد';
            const typeInfo = SESSION_TYPES.find(t => t.id === sess.sessionType) || SESSION_TYPES[0];
            const evalMap = { 'passed': '✅ اجتاز', 'trained': '🔄 تدريب', 'need': '⚠️ يحتاج تدريب', 'unclear': '❌ غير واضح', 'none': '⏳ قيد التقييم' };
            const evalText = evalMap[sess.evaluation] || 'غير مقيم';
            return `
              <tr>
                <td style="font-weight:bold; color:#0891B2;">${index + 1}</td>
                <td>${sess.date || 'غير محدد'}</td>
                <td>${studentName}</td>
                <td style="font-weight:bold;">${sess.letter}</td>
                <td>${typeInfo.icon} ${typeInfo.name}</td>
                <td>${evalText}</td>
                <td>${sess.successRate || 0}%</td>
                ${!isViewingOther ? `<td><button class="btn btn-danger btn-sm delete-session-btn" data-id="${sess.id}">🗑️</button></td>` : ''}
              </tr>
            `;
          }).join('')}
        </tbody>
      `;
      tableContainer.appendChild(table);
      
      if (!isViewingOther) {
        tableContainer.querySelectorAll('.delete-session-btn').forEach(btn => {
          btn.onclick = async () => {
            if (confirm('حذف هذه الجلسة؟')) {
              try {
                await deleteDoc(doc(db, "sessions", btn.dataset.id));
                showToast('تم حذف الجلسة');
                renderSessionsLog(app);
              } catch (e) { showToast('خطأ: ' + e.message); }
            }
          };
        });
      }
    }
  } catch (e) {
    tableContainer.innerHTML = `<p class="muted">⚠️ خطأ: ${e.message}</p>`;
  }
}

function printSessionsLog() {
  let printArea = document.getElementById('iep-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'iep-print-area';
    document.body.appendChild(printArea);
  }

  const tableElement = document.querySelector('.sessions-table');
  const statsHTML = document.getElementById('sessionsStatsBox')?.innerHTML || '';
  const teacherName = state.user?.displayName || state.user?.email || 'المعلم';

  if (!tableElement) {
    showToast('⚠️ لا توجد بيانات للطباعة');
    return;
  }

  printArea.innerHTML = `
    <div style="font-family:'Tajawal',sans-serif;direction:rtl;padding:20px;background:white;color:#1E2A47;">
      <div style="text-align:center;margin-bottom:20px;">
        <h1 style="font-size:24px;color:#357E74;margin:0;">منارة النطق</h1>
        <p style="margin:5px 0 0;font-size:14px;color:#555;">جدول سجل الجلسات</p>
        <hr style="border:1px solid #ddd;margin:10px 0;">
      </div>
      <div style="margin-bottom:15px;text-align:center;font-size:13px;">
        <strong>المعلم:</strong> ${teacherName} | 
        <strong>التاريخ:</strong> ${new Date().toLocaleDateString('ar-SA')}
      </div>
      <div style="margin-bottom:15px;padding:10px;background:#f5f5f5;border-radius:8px;text-align:center;font-size:13px;">
        ${statsHTML}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        ${tableElement.innerHTML}
      </table>
      <style>
        #iep-print-area table th, #iep-print-area table td { border: 1px solid #ddd; padding: 8px 6px; text-align: center; }
        #iep-print-area table th { background: #EAF6F4; color: #357E74; }
        #iep-print-area .delete-session-btn, #iep-print-area th:last-child, #iep-print-area td:last-child { display: none !important; }
      </style>
    </div>
  `;
  window.print();
  setTimeout(() => { if (printArea) printArea.remove(); }, 1000);
}
/* ─── [END SEC-44] ─── */

/* ─── [SEC-45] قائمة IEP — IEP Session List (v2: دعم تصفح المعلمين) ─── */
async function renderIEPSession(app) {
  const isViewingOther = isViewingOtherTeacher();
  
  // تحديد زر الرجوع بناءً على من قام بفتح الصفحة
  const backTarget = isViewingOther 
    ? 'teacher-achievement' 
    : ((state.role === 'admin' || state.user.email === 'manarat.alnutq@gmail.com') 
        ? 'admin-dashboard' 
        : (state.managedSchool ? 'school-dashboard' : 'teacher-dashboard'));

  renderTopbar(app, '📋 الخطط الفردية (IEP)', isViewingOther ? 'عرض خطط طلاب المعلم' : 'اختر طالباً لعرض خطته', () => {
    state.view = backTarget;
    if (!isSchoolManagerOnly()) {
      state.targetTeacherId = null;
      state.targetTeacherAliasIds = [];
      state.targetTeacherName = null;
    }
    render();
  });

  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = '<h3>👥 الطلاب</h3><div id="iepListContainer"><p class="muted">⏳ جاري تحميل البيانات...</p></div>';
  app.appendChild(card);

  const listContainer = card.querySelector('#iepListContainer');
  
  let studentsToShow = [];
  try {
    if (state.targetTeacherId) {
      // جلب طلاب المعلم المستهدف
      const stuById = new Map();
      for (const tid of getTargetTeacherIds()) {
        const snap = await getDocs(query(
          collection(db, "users"),
          where("teacherId", "==", tid),
          where("role", "==", "student")
        ));
        snap.forEach(d => { if (!stuById.has(d.id)) stuById.set(d.id, { id: d.id, ...d.data() }); });
      }
      studentsToShow = [...stuById.values()];
    } else {
      // جلب طلابي (إذا كان المستخدم معلماً)
      studentsToShow = state.myStudents;
    }
  } catch(e) {
    console.error('تعذر جلب طلاب الخطط:', e); listContainer.innerHTML = '<p class="muted">⚠️ تعذر تحميل الخطط الفردية. تحقق من الاتصال وحاول مرة أخرى.</p>';
    return;
  }

  if (!studentsToShow || studentsToShow.length === 0) {
    listContainer.innerHTML = '<p class="muted" style="text-align:center; padding:20px;">لا يوجد طلاب مضافون.</p>';
    return;
  }

  listContainer.innerHTML = '';
  const list = document.createElement('div');
  list.className = 'iep-student-list';
  listContainer.appendChild(list);

  studentsToShow.forEach(st => {
    const item = document.createElement('div');
    item.className = 'iep-student-item';
    item.innerHTML = `
      <div style="font-size:40px;">🧒</div>
      <div class="student-name">${st.fullName || 'طالب'}</div>
    `;
    item.onclick = () => {
      state.currentStudent = st;
      state.view = 'iep-single-student';
      render();
    };
    list.appendChild(item);
  });
}
/* ─── [END SEC-45] ─── */


/* ─── [SEC-46] عرض IEP لطالب واحد — IEP Single Student ─── */
async function renderIEPSingleStudent(app) {
  if (!state.currentStudent) {
    showToast('اختر طالباً أولاً');
    state.view = 'iep-session';
    return render();
  }

  const student = state.currentStudent;

  renderTopbar(app, `📋 خطة ${student.fullName || 'طالب'}`, 'الخطة الفردية (IEP)', () => {
    state.view = 'iep-session';
    render();
  });

  const backCard = document.createElement('div');
  backCard.className = 'card';
  backCard.style.textAlign = 'center';
  backCard.innerHTML = `
    <button class="btn btn-soft" id="backToIEPListBtn" style="border-radius:50px; padding:10px 30px;">
      ← الرجوع لقائمة الطلاب
    </button>
  `;
  app.appendChild(backCard);

  const backBtn = backCard.querySelector('#backToIEPListBtn');
  if (backBtn) backBtn.onclick = () => {
    state.view = 'iep-session';
    render();
  };

  try {
    const iepDoc = await getDoc(doc(db, "iep", student.id));

    if (!iepDoc.exists()) {
      const emptyCard = document.createElement('div');
      emptyCard.className = 'card';
      emptyCard.style.textAlign = 'center';
      emptyCard.innerHTML = `
        <div style="font-size:60px; margin-bottom:15px;">⚠️</div>
        <h3 style="color:var(--coral);">لا توجد خطة فردية لهذا الطالب</h3>
        <p class="muted">يجب إجراء التشخيص أولاً لإنشاء الخطة الفردية</p>
        ${isSchoolManagerOnly() ? '<p class="muted">أنت تطلع على الخطة للمتابعة فقط، والتشخيص لمعلم الطالب.</p>' : `<button class="btn btn-primary" id="goToDiagBtn" style="border-radius:50px; padding:10px 30px; margin-top:10px;">
          🔍 اذهب للتشخيص
        </button>`}
      `;
      app.appendChild(emptyCard);

      const diagBtn = emptyCard.querySelector('#goToDiagBtn');
      if (diagBtn) diagBtn.onclick = () => {
        state.diagEval = student.diagnostic || {};
        if (student.comprehensive) state.comprehensive = student.comprehensive;
        state.view = 'diagnostic-session';
        render();
      };
      return;
    }

    const iepData = iepDoc.data();

    const studentCard = document.createElement('div');
    studentCard.className = 'card';
    studentCard.style.background = 'linear-gradient(135deg, #E0F7FA, #B2EBF2)';
    studentCard.style.border = '2px solid var(--mint-deep)';
    studentCard.style.textAlign = 'center';
    studentCard.innerHTML = `
      <div style="font-size:70px; margin-bottom:10px;">🧒</div>
      <h2 style="margin:8px 0; color:var(--mint-deep);">${student.fullName || 'طالب'}</h2>
      ${student.ageGroup ? `<span class="badge" style="background:#FFF8E1; color:#F57F17; font-size:13px; padding:4px 12px; margin-top:6px; display:inline-block;">👶 ${student.ageGroup} سنوات</span>` : ''}
    `;
    app.appendChild(studentCard);

    const printCard = document.createElement('div');
    printCard.className = 'card';
    printCard.style.textAlign = 'center';
    printCard.innerHTML = `
      <button class="btn btn-primary" id="printIEPPageBtn" style="border-radius:50px; padding:10px 30px;">
        🖨️ طباعة الخطة
      </button>
    `;
    app.appendChild(printCard);

    const printBtn = printCard.querySelector('#printIEPPageBtn');
    if (printBtn) printBtn.onclick = () => printIEP(student, iepData);

    const diagnosisCard = document.createElement('div');
    diagnosisCard.className = 'card';
    diagnosisCard.innerHTML = `
      <h3 style="color:#357E74; border-bottom:2px solid #357E74; padding-bottom:8px; margin-bottom:15px;">📝 تشخيص الحالة</h3>
      <div style="white-space:pre-wrap; line-height:1.9; font-size:15px;">${iepData.diagnosis || 'لا يوجد تشخيص'}</div>
    `;
    app.appendChild(diagnosisCard);

    const longGoalCard = document.createElement('div');
    longGoalCard.className = 'card';
    longGoalCard.style.borderRight = '5px solid #7C3AED';
    longGoalCard.innerHTML = `
      <h3 style="color:#7C3AED; border-bottom:2px solid #7C3AED; padding-bottom:8px; margin-bottom:15px;">🎯 الهدف العام</h3>
      <div style="white-space:pre-wrap; line-height:1.9; font-size:15px;">${iepData.longGoal || 'غير محدد'}</div>
    `;
    app.appendChild(longGoalCard);

    const shortGoalsCard = document.createElement('div');
    shortGoalsCard.className = 'card';
    shortGoalsCard.style.borderRight = '5px solid #0891B2';
    shortGoalsCard.innerHTML = `
      <h3 style="color:#0891B2; border-bottom:2px solid #0891B2; padding-bottom:8px; margin-bottom:15px;">📌 الأهداف القصيرة</h3>
      <div style="white-space:pre-wrap; line-height:1.9; font-size:15px;">${iepData.shortGoals || 'غير محددة'}</div>
    `;
    app.appendChild(shortGoalsCard);

    const notesCard = document.createElement('div');
    notesCard.className = 'card';
    notesCard.style.borderRight = '5px solid #16A34A';
    notesCard.innerHTML = `
      <h3 style="color:#16A34A; border-bottom:2px solid #16A34A; padding-bottom:8px; margin-bottom:15px;">💡 التوصيات</h3>
      <div style="white-space:pre-wrap; line-height:1.9; font-size:15px;">${iepData.notes || 'لا توجد توصيات'}</div>
    `;
    app.appendChild(notesCard);

    const updateCard = document.createElement('div');
    updateCard.className = 'card';
    updateCard.style.textAlign = 'center';
    updateCard.style.fontSize = '13px';
    updateCard.style.color = '#999';
    updateCard.innerHTML = `
      📅 آخر تحديث للخطة: <strong>${iepData.updatedAt ? new Date(iepData.updatedAt).toLocaleDateString('ar-SA') : 'غير معروف'}</strong>
    `;
    app.appendChild(updateCard);

  } catch (e) {
    const errCard = document.createElement('div');
    errCard.className = 'card';
    errCard.innerHTML = `<p class="muted">⚠️ خطأ في تحميل الخطة: ${e.message}</p>`;
    app.appendChild(errCard);
  }
}
/* ─── [END SEC-46] ─── */


/* ─── [SEC-47] طباعة IEP — Print IEP ─── */
function printIEP(student, iepData) {
  let printArea = document.getElementById('iep-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'iep-print-area';
    document.body.appendChild(printArea);
  }
  printArea.innerHTML = `
    <div style="font-family:'Tajawal',sans-serif;direction:rtl;padding:20px;background:white;color:#1E2A47;">
      <div style="text-align:center;margin-bottom:20px;">
        <h1 style="font-size:24px;color:#357E74;margin:0;">منارة النطق</h1>
        <p style="margin:5px 0 0;font-size:14px;color:#555;">الخطة الفردية للطالب (IEP)</p>
        <hr style="border:1px solid #ddd;margin:10px 0;">
      </div>
      <div style="margin-bottom:15px;"><strong>اسم الطالب:</strong> ${student.fullName || 'طالب'}</div>
      <div style="margin-bottom:15px;"><h3 style="color:#357E74;">📝 تشخيص الحالة</h3><div style="white-space:pre-wrap;">${iepData.diagnosis || ''}</div></div>
      <div style="margin-bottom:15px;"><h3 style="color:#357E74;">🎯 الهدف العام</h3><div style="white-space:pre-wrap;">${iepData.longGoal || ''}</div></div>
      <div style="margin-bottom:15px;"><h3 style="color:#357E74;">📌 الأهداف القصيرة</h3><div style="white-space:pre-wrap;">${iepData.shortGoals || ''}</div></div>
      <div style="margin-bottom:15px;"><h3 style="color:#357E74;">💡 التوصيات</h3><div style="white-space:pre-wrap;">${iepData.notes || ''}</div></div>
      <div style="margin-top:20px;font-size:12px;color:#999;text-align:center;">بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</div>
    </div>
  `;
  window.print();
  setTimeout(() => { if (printArea) printArea.remove(); }, 1000);
}
/* ─── [END SEC-47] ─── */


/* ─── [SEC-48] عرض الحروف — Letter Display ─── */
function renderLetterDisplay(app) {
  renderTopbar(app, '🔤 الحروف الأبجدية', '28 حرفاً مع الصور', () => { state.view = 'home'; render(); });
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <h3>🔤 الحروف</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(100px,1fr));gap:12px;">
      ${alphabetData.map(item => `
        <div style="text-align:center;background:#F8FAFC;border-radius:12px;padding:12px;cursor:pointer;" onclick="speakText('${item.letter}')">
          <div style="font-size:40px;font-weight:bold;color:var(--mint-deep);">${item.letter}</div>
          <div style="font-size:12px;color:#6B7A99;">${item.title}</div>
        </div>
      `).join('')}
    </div>
  `;
  app.appendChild(card);
}
/* ─── [END SEC-48] ─── */


/* ─── [SEC-49] الألعاب التعليمية — Games ─── */
function renderGames(app) {
  renderTopbar(app, '🎮 الألعاب التعليمية', 'تعلم والعب مع النطق', () => {
    state.view = 'home';
    render();
  });

  const container = document.createElement('div');
  container.innerHTML = `
    <div class="game-container">
      <div class="game-header">
        <span class="game-title">🎯 اختر الحرف الصحيح</span>
        <span class="game-score" id="letterGameScore">النقاط: 0</span>
      </div>
      <div class="game-question" id="letterQuestion">اضغط ابدأ للعب</div>
      <div class="game-options" id="letterOptions"></div>
      <div class="game-feedback" id="letterFeedback"></div>
      <button class="btn btn-primary" id="startLetterGameBtn" style="margin-top:10px;">ابدأ اللعبة</button>
    </div>

    <div class="game-container">
      <div class="game-header">
        <span class="game-title">🖼️ طابق الكلمة مع الصورة</span>
        <span class="game-score" id="matchGameScore">النقاط: 0</span>
      </div>
      <div class="game-question" id="matchQuestion">اضغط ابدأ للعب</div>
      <div class="game-options" id="matchOptions"></div>
      <div class="game-feedback" id="matchFeedback"></div>
      <button class="btn btn-primary" id="startMatchGameBtn" style="margin-top:10px;">ابدأ اللعبة</button>
    </div>
  `;
  app.appendChild(container);

  let letterScore = 0;
  let currentLetter = '';
  const startLetterBtn = container.querySelector('#startLetterGameBtn');
  const letterQuestion = container.querySelector('#letterQuestion');
  const letterOptions = container.querySelector('#letterOptions');
  const letterFeedback = container.querySelector('#letterFeedback');
  const letterGameScore = container.querySelector('#letterGameScore');

  function generateLetterQuestion() {
    const randomLetter = ALL_LETTERS[Math.floor(Math.random() * ALL_LETTERS.length)];
    currentLetter = randomLetter;
    letterQuestion.textContent = `ما هو الحرف الذي تبدأ به كلمة "${letterTitleMap[randomLetter] || randomLetter}"؟`;
    letterFeedback.textContent = '';
    letterOptions.innerHTML = '';
    const options = [randomLetter];
    while (options.length < 4) {
      const l = ALL_LETTERS[Math.floor(Math.random() * ALL_LETTERS.length)];
      if (!options.includes(l)) options.push(l);
    }
    options.sort(() => Math.random() - 0.5);
    options.forEach(letter => {
      const btn = document.createElement('button');
      btn.className = 'game-option';
      btn.textContent = letter;
      btn.onclick = () => {
        if (letter === currentLetter) {
          btn.classList.add('correct');
          letterFeedback.innerHTML = '<span class="feedback-correct">✅ أحسنت! إجابة صحيحة</span>';
          letterScore += 10;
          letterGameScore.textContent = `النقاط: ${letterScore}`;
          showNotification('أحسنت! إجابة صحيحة +10 نقاط', 'success');
          setTimeout(generateLetterQuestion, 1500);
        } else {
          btn.classList.add('wrong');
          letterFeedback.innerHTML = '<span class="feedback-wrong">❌ خطأ! حاول مرة أخرى</span>';
          speakText(letter);
        }
      };
      letterOptions.appendChild(btn);
    });
  }
  if (startLetterBtn) startLetterBtn.onclick = generateLetterQuestion;

  let matchScore = 0;
  let currentMatch = null;
  const startMatchBtn = container.querySelector('#startMatchGameBtn');
  const matchQuestion = container.querySelector('#matchQuestion');
  const matchOptions = container.querySelector('#matchOptions');
  const matchFeedback = container.querySelector('#matchFeedback');
  const matchGameScore = container.querySelector('#matchGameScore');
  const allVocab = [];
  VOCAB_CATEGORIES.forEach(cat => {
    VOCAB_LISTS[cat].forEach(item => allVocab.push({ word: item.word, icon: item.icon }));
  });

  function generateMatchQuestion() {
    const randomItem = allVocab[Math.floor(Math.random() * allVocab.length)];
    currentMatch = randomItem;
    matchQuestion.textContent = `اختر الصورة الصحيحة لكلمة "${randomItem.word}"`;
    matchFeedback.textContent = '';
    matchOptions.innerHTML = '';
    const options = [randomItem];
    while (options.length < 4) {
      const item = allVocab[Math.floor(Math.random() * allVocab.length)];
      if (!options.includes(item)) options.push(item);
    }
    options.sort(() => Math.random() - 0.5);
    options.forEach(item => {
      const btn = document.createElement('button');
      btn.className = 'game-option';
      btn.textContent = item.icon;
      btn.style.fontSize = '48px';
      btn.onclick = () => {
        if (item.word === currentMatch.word) {
          btn.classList.add('correct');
          matchFeedback.innerHTML = '<span class="feedback-correct">✅ أحسنت! إجابة صحيحة</span>';
          matchScore += 10;
          matchGameScore.textContent = `النقاط: ${matchScore}`;
          showNotification('أحسنت! إجابة صحيحة +10 نقاط', 'success');
          setTimeout(generateMatchQuestion, 1500);
        } else {
          btn.classList.add('wrong');
          matchFeedback.innerHTML = '<span class="feedback-wrong">❌ خطأ! حاول مرة أخرى</span>';
          speakText(item.word);
        }
      };
      matchOptions.appendChild(btn);
    });
  }
  if (startMatchBtn) startMatchBtn.onclick = generateMatchQuestion;
}
/* ─── [END SEC-49] ─── */


/* ─── [SEC-50] توجيهات أولياء الأمور — Parent Guide ─── */
function renderParentGuide(app) {
  renderTopbar(app, '👨‍👩‍👧 توجيهات أولياء الأمور', 'دليل شامل لتدريب النطق في المنزل', () => {
    state.view = isSchoolManagerOnly() ? 'teacher-achievement' : 'home';
    render();
  });

  const container = document.createElement('div');

  const introCard = document.createElement('div');
  introCard.className = 'card';
  introCard.style.background = 'linear-gradient(135deg, #E0F7FA, #B2EBF2)';
  introCard.style.border = '2px solid var(--mint-deep)';
  introCard.innerHTML = `
    <h3 style="margin:0;color:var(--mint-deep);text-align:center;">دليل ولي الأمر لتدريب النطق</h3>
    <p style="font-size:14px;line-height:1.8;margin-top:10px;">
      عزيزي ولي الأمر، دورك أساسي في تحسين نطق طفلك. التدريب المنزلي المنتظم (حتى 10-15 دقيقة يومياً) يضاعف نتائج جلسات المعلم. هذا الدليل يقدم لك نصائح وتمارين بسيطة يمكن تطبيقها بسهولة.
    </p>
  `;
  container.appendChild(introCard);

  const tipsSection = document.createElement('div');
  tipsSection.className = 'parent-guide-section';
  tipsSection.innerHTML = `<div class="parent-guide-title">💡 نصائح عامة</div>`;
  const tips = [
    { icon: '🗣️', text: 'تحدث مع طفلك بوضوح وبطء، وانطق الحروف بشكل صحيح أمامه.' },
    { icon: '🪞', text: 'استخدم المرآة أثناء التدريب ليرى طفلك حركة فمه ولسانه.' },
    { icon: '🔁', text: 'كرر الكلمات الصعبة بهدوء دون إجبار الطفل.' },
    { icon: '🎮', text: 'حوّل التدريب إلى لعبة ممتعة، مثل "من يستطيع نطق الحرف أولاً؟".' },
    { icon: '⭐', text: 'كافئ طفلك عند المحاولة الصحيحة، وكافئ المحاولة وليس الكمال.' },
    { icon: '📅', text: 'حدد وقتاً ثابتاً يومياً للتدريب، واجعله قصيراً وممتعاً.' },
    { icon: '👂', text: 'استمع لطفلك دون مقاطعته، ثم أعد نطق الكلمة الصحيحة بلطف.' },
    { icon: '📚', text: 'اقرأ لطفلك قصصاً قصيرة يومياً، وناقشه في الصور والأحداث.' }
  ];
  tips.forEach(tip => {
    const tipDiv = document.createElement('div');
    tipDiv.className = 'parent-guide-tip';
    tipDiv.innerHTML = `<span class="icon">${tip.icon}</span><span>${tip.text}</span>`;
    tipsSection.appendChild(tipDiv);
  });
  container.appendChild(tipsSection);

  const exercisesSection = document.createElement('div');
  exercisesSection.className = 'parent-guide-section';
  exercisesSection.innerHTML = `<div class="parent-guide-title">🏋️ تمارين منزلية بسيطة</div>`;

  const exercises = [
    { title: 'تمارين اللسان', items: ['أخرج اللسان ثم أدخله ببطء (10 مرات).', 'حرك اللسان يميناً ويساراً (10 مرات).', 'المس طرف الأنف باللسان (5 مرات).', 'المس الذقن باللسان (5 مرات).'] },
    { title: 'تمارين الشفاه', items: ['ضم الشفاه وانفخ خديك (5 ثوانٍ).', 'ابتسم ابتسامة عريضة (5 ثوانٍ).', 'قل "ووو" مع ضم الشفاه بقوة.', 'قل "إييي" مع توسيع الفم.'] },
    { title: 'تمارين التنفس', items: ['نفخ بالونات أو ريشة خفيفة.', 'شم زهرة (شهيق عميق) ثم إطفاء شمعة (زفير بطيء).', 'نفخ فقاعات صابون.', 'تكرار أصوات الحروف مع الزفير مثل: سسسس، شششش، فففف.'] },
    { title: 'تمارين التمييز السمعي', items: ['لعبة "اسمع وكرر": قل كلمة واطلب من طفلك تكرارها.', 'لعبة "من يجد الصورة؟": اعرض صوراً واطلب تحديد الصورة التي تبدأ بحرف معين.', 'لعبة "صوت الحيوان": قلد صوت حيوان واطلب من الطفل تخمينه.', 'استمع لأغاني أطفال تحتوي على تكرار الحروف.'] }
  ];

  exercises.forEach(ex => {
    const box = document.createElement('div');
    box.className = 'exercise-box';
    box.innerHTML = `
      <h4>${ex.title}</h4>
      <ul>
        ${ex.items.map(item => `<li>${item}</li>`).join('')}
      </ul>
    `;
    exercisesSection.appendChild(box);
  });
  container.appendChild(exercisesSection);

  const weeklyTableSection = document.createElement('div');
  weeklyTableSection.className = 'parent-guide-section';
  weeklyTableSection.innerHTML = `<div class="parent-guide-title">📅 جدول متابعة أسبوعي مقترح</div>`;
  const weeklyTable = document.createElement('div');
  weeklyTable.className = 'card';
  weeklyTable.innerHTML = `
    <table class="sessions-table" style="font-size:13px;">
      <thead>
        <tr><th>اليوم</th><th>النشاط</th><th>المدة</th></tr>
      </thead>
      <tbody>
        <tr><td>السبت</td><td>تمارين اللسان + تكرار الحرف المستهدف</td><td>10 دقائق</td></tr>
        <tr><td>الأحد</td><td>قراءة قصة + مناقشة الصور</td><td>10 دقائق</td></tr>
        <tr><td>الإثنين</td><td>تمارين الشفاه + لعبة التمييز السمعي</td><td>10 دقائق</td></tr>
        <tr><td>الثلاثاء</td><td>نفخ وتنفس + تكرار كلمات بالحرف المستهدف</td><td>10 دقائق</td></tr>
        <tr><td>الأربعاء</td><td>لعبة "اختر الصورة" أو "اختر الحرف"</td><td>10 دقائق</td></tr>
        <tr><td>الخميس</td><td>مراجعة شاملة + مكافأة</td><td>10 دقائق</td></tr>
      </tbody>
    </table>
  `;
  weeklyTableSection.appendChild(weeklyTable);
  container.appendChild(weeklyTableSection);

  const frustrationSection = document.createElement('div');
  frustrationSection.className = 'parent-guide-section';
  frustrationSection.innerHTML = `<div class="parent-guide-title">💪 عند شعور الطفل بالإحباط</div>`;
  const frustrationCard = document.createElement('div');
  frustrationCard.className = 'card';
  frustrationCard.innerHTML = `
    <ul style="list-style:disc;padding-right:20px;font-size:14px;line-height:1.8;">
      <li>لا تظهر الغضب أو الاستعجال.</li>
      <li>قلل صعوبة التمرين وارجع خطوة للخلف.</li>
      <li>استخدم التشجيع اللفظي: "أحسنت المحاولة، أنا فخور بك".</li>
      <li>خذ استراحة قصيرة وعد للتدريب لاحقاً.</li>
      <li>احتفل بالإنجازات الصغيرة مهما كانت.</li>
    </ul>
  `;
  frustrationSection.appendChild(frustrationCard);
  container.appendChild(frustrationSection);

  const printDiv = document.createElement('div');
  printDiv.className = 'print-btn-guide';
  printDiv.innerHTML = `<button class="btn btn-primary" id="printGuideBtn" style="border-radius:50px;padding:10px 30px;">🖨️ طباعة / حفظ PDF</button>`;
  container.appendChild(printDiv);

  app.appendChild(container);

  const printBtn = container.querySelector('#printGuideBtn');
  if (printBtn) {
    printBtn.onclick = () => {
      printParentGuide(container.innerHTML);
    };
  }
}

function printParentGuide(contentHTML) {
  let printArea = document.getElementById('iep-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'iep-print-area';
    document.body.appendChild(printArea);
  }
  printArea.innerHTML = `
    <div style="font-family:'Tajawal',sans-serif;direction:rtl;padding:20px;background:white;color:#1E2A47;">
      <div style="text-align:center;margin-bottom:20px;">
        <h1 style="font-size:24px;color:#357E74;margin:0;">منارة النطق</h1>
        <p style="margin:5px 0 0;font-size:14px;color:#555;">توجيهات أولياء الأمور</p>
        <hr style="border:1px solid #ddd;margin:10px 0;">
      </div>
      ${contentHTML}
      <div style="margin-top:20px;font-size:12px;color:#999;text-align:center;">تم إنشاء هذا الدليل بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</div>
    </div>
  `;
  window.print();
  setTimeout(() => { if (printArea) printArea.remove(); }, 1000);
}
/* ─── [END SEC-50] ─── */


/* ─── [SEC-51] الخطة الأسبوعية الذكية — Weekly Plan (v8: مجموعتان + تقوية الخميس) ─── */
async function renderWeeklyPlan(app) {
  renderTopbar(app, '📅 الخطة الأسبوعية الذكية', 'مجموعتان متوازنتان + جلسة تقوية جماعية الخميس', () => {
    state.view = 'teacher-dashboard';
    render();
  });

  state._weeklyPlanData = {
    groupA: { name: 'المجموعة أ', days: ['الأحد', 'الثلاثاء'], students: [] },
    groupB: { name: 'المجموعة ب', days: ['الإثنين', 'الأربعاء'], students: [] },
    thursdayGroup: { name: 'جلسة التقوية الجماعية', day: 'الخميس', students: [] }
  };
  state._weeklyPlanTeacherName = 'المعلم';

  try {
    if (state.user?.uid) {
      const teacherSnap = await getDoc(doc(db, "users", state.user.uid));
      if (teacherSnap.exists()) {
        const tData = teacherSnap.data();
        state._weeklyPlanTeacherName = tData.fullName || tData.email || 'المعلم';
      } else {
        state._weeklyPlanTeacherName = state.user.email || 'المعلم';
      }
    }
  } catch (e) {
    console.warn('تعذر جلب اسم المعلم:', e);
  }

  const container = document.createElement('div');
  container.innerHTML = `
    <div class="card" style="background:linear-gradient(135deg, #E0F7FA, #B2EBF2); border:2px solid var(--mint-deep); margin-bottom:15px;">
      <h3 style="margin:0;color:var(--mint-deep);text-align:center;">📅 خطة المجموعات الأسبوعية</h3>
      <p class="muted" style="text-align:center;">مجموعتان متوازنتان + جلسة تقوية جماعية الخميس للأشد ضعفاً</p>
      <div style="text-align:center;margin-top:10px;">
        <button class="btn btn-primary btn-sm" id="printWeeklyPlanBtn" style="border-radius:50px;">🖨️ طباعة / حفظ PDF</button>
      </div>
    </div>
  `;
  app.appendChild(container);

  const printBtn = container.querySelector('#printWeeklyPlanBtn');
  if (printBtn) printBtn.onclick = () => printWeeklyPlan();

  if (!state.myStudents.length) {
    const emptyCard = document.createElement('div');
    emptyCard.className = 'card';
    emptyCard.innerHTML = '<p class="muted">لا يوجد طلاب لعرض الخطة.</p>';
    app.appendChild(emptyCard);
    return;
  }

  const allSessionsSnap = await getDocs(
    query(collection(db, "sessions"), where("teacherId", "==", state.user.uid))
  );
  const allSessions = [];
  const seenSessionIds = new Set();
  allSessionsSnap.forEach(d => { seenSessionIds.add(d.id); allSessions.push({ id: d.id, ...d.data() }); });
  // جلسات طلابي عند معلميهم السابقين تدخل حساب التقدم حتى يكمل المعلم الجديد من حيث وقف الطالب
  for (const st of state.myStudents) {
    try {
      const prevSnap = await getDocs(query(collection(db, "sessions"), where("studentId", "==", st.id)));
      prevSnap.forEach(d => { if (!seenSessionIds.has(d.id)) { seenSessionIds.add(d.id); allSessions.push({ id: d.id, ...d.data() }); } });
    } catch (e) { console.warn('تعذر جلب أرشيف طالب في الخطة الأسبوعية:', e); }
  }

  function getCompletedSessions(letter, studentId) {
    return allSessions.filter(s => s.studentId === studentId && s.letter === letter && (s.evaluation === 'passed' || s.evaluation === 'trained')).length;
  }

  // 1. تجميع الطلاب النشطين وحساب الجهد
  const activeStudents = [];
  const completedStudents = [];

  for (const student of state.myStudents) {
    const studentDoc = await getDoc(doc(db, "users", student.id));
    const studentData = studentDoc.exists() ? studentDoc.data() : {};
    const diag = studentData.diagnostic || {};
    const needLetters = ALL_LETTERS.filter(l => diag[l]?.status === 'need' || diag[l]?.status === 'unclear');

    if (needLetters.length === 0) {
      completedStudents.push(student.fullName || 'طالب');
      continue;
    }

    const severeTypes = ['حذف', 'قلب', 'خنف', 'تأتأة / تلعثم', 'حبسة'];
    let severity = 0;
    needLetters.forEach(letter => {
      const info = diag[letter] || {};
      if (severeTypes.includes(info.disorderType)) severity += 2;
      else severity += 1;
    });

    activeStudents.push({
      student,
      needLetters,
      severity
    });
  }

  // 2. ترتيب الطلاب حسب الجهد (تنازلياً)
  activeStudents.sort((a, b) => b.severity - a.severity);

  // 3. تحديد "الأشد ضعفاً" لجلسة الخميس
  // المعيار: الطلاب الذين لديهم جهد عالٍ (severity >= 3) أو أعلى 30% من الطلاب
  const threshold = activeStudents.length > 0 
    ? Math.max(3, Math.ceil(activeStudents[0].severity * 0.6)) 
    : 3;
  const thursdayStudents = activeStudents.filter(s => s.severity >= threshold);

  // 4. توزيع باقي الطلاب على المجموعتين بالتناوب (لتحقيق التوازن)
  // نوزع من الأعلى جهداً للأقل لضمان توازن المجموعتين
  activeStudents.forEach((s, idx) => {
    const target = idx % 2 === 0 ? 'groupA' : 'groupB';
    state._weeklyPlanData[target].students.push(s);
  });

  state._weeklyPlanData.thursdayGroup.students = thursdayStudents;

  // 5. عرض المجموعتين
  ['groupA', 'groupB'].forEach(key => {
    const group = state._weeklyPlanData[key];
    if (group.students.length === 0) return;

    const planCard = document.createElement('div');
    planCard.className = 'card weekly-plan-card';
    planCard.style.borderRight = '4px solid var(--mint-deep)';
    
    let studentsHtml = '';
    group.students.forEach(s => {
      const completedPerLetter = s.needLetters.slice(0, 3).map(letter => {
        const comp = getCompletedSessions(letter, s.student.id);
        return `<span style="font-size:11px;color:${comp >= 4 ? 'green' : '#F57F17'};">${letter}(${comp}/4)</span>`;
      }).join(' - ');
      
      const severityLabel = s.severity >= threshold 
        ? '<span style="color:#C62828;font-size:11px;">(جهد عالٍ)</span>' 
        : '<span style="color:#2E7D32;font-size:11px;">(جهد متوسط)</span>';
      
      studentsHtml += `
        <div style="display:flex; flex-direction:column; padding:6px 0; border-bottom:1px dashed #eee;">
          <div style="display:flex; justify-content:space-between;">
            <strong>👤 ${s.student.fullName || 'طالب'}</strong>
            ${severityLabel}
          </div>
          <div style="font-size:12px; color:#6B7A99; margin-top:2px;">
            الحروف: ${s.needLetters.slice(0, 3).join('، ')} ${s.needLetters.length > 3 ? '...' : ''}
            <br>الإنجاز: ${completedPerLetter}
          </div>
        </div>
      `;
    });

    planCard.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <h4 style="margin:0;color:var(--mint-deep);">👥 ${group.name}</h4>
        <span class="badge badge-assigned" style="background:#EAF6F4;color:var(--mint-deep);">${group.students.length} طالب</span>
      </div>
      <p style="font-size:13px;color:#555;margin:4px 0;">
        📅 أيام التدريب: <strong>${group.days.join(' و ')}</strong>
      </p>
      <div style="margin-top:8px; background:#F9FDFC; padding:10px; border-radius:12px;">
        ${studentsHtml}
      </div>
    `;
    app.appendChild(planCard);
  });

  // 6. عرض جلسة الخميس الجماعية
  const thursday = state._weeklyPlanData.thursdayGroup;
  if (thursday.students.length > 0) {
    const thursdayCard = document.createElement('div');
    thursdayCard.className = 'card weekly-plan-card';
    thursdayCard.style.borderRight = '4px solid #EA580C';
    thursdayCard.style.background = 'linear-gradient(135deg, #FFF7ED, #FFEDD5)';

    let studentsHtml = '';
    thursday.students.forEach(s => {
      const completedPerLetter = s.needLetters.slice(0, 3).map(letter => {
        const comp = getCompletedSessions(letter, s.student.id);
        return `<span style="font-size:11px;color:${comp >= 4 ? 'green' : '#C2410C'};">${letter}(${comp}/4)</span>`;
      }).join(' - ');
      
      studentsHtml += `
        <div style="display:flex; flex-direction:column; padding:6px 0; border-bottom:1px dashed #FED7AA;">
          <strong>👤 ${s.student.fullName || 'طالب'}</strong>
          <div style="font-size:12px; color:#9A3412; margin-top:2px;">
            الحروف: ${s.needLetters.slice(0, 3).join('، ')} ${s.needLetters.length > 3 ? '...' : ''}
            <br>الإنجاز: ${completedPerLetter}
          </div>
        </div>
      `;
    });

    thursdayCard.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <h4 style="margin:0;color:#9A3412;">🤝 ${thursday.name}</h4>
        <span class="badge" style="background:#FED7AA;color:#9A3412;">${thursday.students.length} طالب</span>
      </div>
      <p style="font-size:13px;color:#9A3412;margin:4px 0;">
        📅 اليوم: <strong>الخميس</strong> — <span style="font-weight:bold;">للطلاب الأشد ضعفاً فقط (من كلتا المجموعتين)</span>
      </p>
      <p style="font-size:12px;color:#9A3412;margin:2px 0;">
        🎯 الهدف: تقوية جماعية مركّزة للحروف الأصعب، مع أنشطة تفاعلية بين الطلاب.
      </p>
      <div style="margin-top:8px; background:#FFFBEB; padding:10px; border-radius:12px;">
        ${studentsHtml}
      </div>
    `;
    app.appendChild(thursdayCard);
  }

  // 7. عرض الطلاب المكتملين
  if (completedStudents.length > 0) {
    const okCard = document.createElement('div');
    okCard.className = 'card';
    okCard.innerHTML = `<h4 style="margin:0;color:#16A34A;">✅ طلاب أتقنوا جميع الحروف</h4>
      <p class="muted" style="font-size:13px; margin-top:6px;">${completedStudents.join('، ')}</p>`;
    app.appendChild(okCard);
  }
                              }
function printWeeklyPlan() {
  const data = state._weeklyPlanData;
  if (!data) {
    showToast('⚠️ لا توجد بيانات للطباعة');
    return;
  }

  let printArea = document.getElementById('iep-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'iep-print-area';
    document.body.appendChild(printArea);
  }

  const teacherName = state._weeklyPlanTeacherName || 'المعلم';
  const today = new Date();
  const day = String(today.getDate()).padStart(2, '0');
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const year = today.getFullYear();
  const gregDate = `${day}/${month}/${year}`;

  let hijriDate = '';
  try {
    hijriDate = today.toLocaleDateString('ar-SA-u-ca-islamic-umalqura', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch (e) {}
  const dateLine = hijriDate ? `${gregDate} م — ${hijriDate} هـ` : `${gregDate} م`;

  const tdStyle = 'border:1px solid #333;padding:8px;vertical-align:top;';
  const thStyle = 'border:1px solid #333;padding:8px;background:#EAF6F4;color:#357E74;font-weight:bold;';

  function renderGroupRow(group, isThursday = false) {
    if (group.students.length === 0) {
      return `
        <tr>
          <td style="${tdStyle}text-align:center;font-weight:bold;">${group.name}</td>
          <td style="${tdStyle}text-align:center;">${group.days ? group.days.join(' / ') : group.day}</td>
          <td colspan="2" style="${tdStyle}text-align:center;color:#999;">لا يوجد طلاب</td>
        </tr>
      `;
    }
    
    const studentsStr = group.students.map(s => 
      `<div style="margin-bottom:4px;">
        <strong>${s.student.fullName || 'طالب'}</strong>
        <span style="font-size:11px;color:#555;">(${s.needLetters.slice(0, 3).join('، ')})</span>
      </div>`
    ).join('');
    
    const daysStr = group.days ? group.days.join(' / ') : group.day;
    const badgeColor = isThursday ? 'color:#9A3412;font-weight:bold;' : '';
    
    return `
      <tr>
        <td style="${tdStyle}text-align:center;font-weight:bold;${badgeColor}">${group.name}</td>
        <td style="${tdStyle}text-align:center;${badgeColor}">${daysStr}</td>
        <td style="${tdStyle}text-align:center;">${group.students.length}</td>
        <td style="${tdStyle}">${studentsStr}</td>
      </tr>
    `;
  }

  printArea.innerHTML = `
    <div style="font-family:'Tajawal','Arial',sans-serif;direction:rtl;padding:25px;background:white;color:#1E2A47;">
      <div style="text-align:center;margin-bottom:20px;">
        <h1 style="font-size:24px;color:#357E74;margin:0;">منارة النطق</h1>
        <p style="margin:5px 0 0;font-size:14px;color:#555;">الخطة الأسبوعية للتدريب — المجموعات المتوازنة</p>
        <hr style="border:1px solid #ddd;margin:10px 0;">
      </div>
      <div style="margin-bottom:15px;text-align:center;font-size:13px;line-height:1.9;">
        <div><strong>المعلم:</strong> ${teacherName}</div>
        <div><strong>التاريخ:</strong> ${dateLine}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #333;">
        <thead>
          <tr>
            <th style="${thStyle}">المجموعة</th>
            <th style="${thStyle}">الأيام</th>
            <th style="${thStyle}">عدد الطلاب</th>
            <th style="${thStyle}">الطلاب (الحروف المستهدفة)</th>
          </tr>
        </thead>
        <tbody>
          ${renderGroupRow(data.groupA)}
          ${renderGroupRow(data.groupB)}
          ${renderGroupRow(data.thursdayGroup, true)}
        </tbody>
      </table>
      <div style="margin-top:20px;font-size:12px;color:#999;text-align:center;">
        * جلسة الخميس مخصصة كتقوية جماعية للطلاب الأشد ضعفاً من كلا المجموعتين.
        <br>تم توليد هذه الخطة تلقائياً من منصة منارة النطق بتاريخ ${gregDate}
      </div>
    </div>
  `;
  window.print();
  setTimeout(() => { if (printArea) printArea.remove(); }, 1000);
}
/* ─── [END SEC-51] ─── */
/* ─── [SEC-52] قائمة ملفات إنجاز الطلاب — Achievement List ─── */
async function renderStudentAchievementList(app) {
  const oversight = isSchoolManagerOnly();
  renderTopbar(app, '🏆 ملفات إنجاز الطلاب', 'اختر طالباً لعرض ملف إنجازه', () => {
    state.view = oversight ? (state.targetTeacherId ? 'teacher-achievement' : 'school-dashboard') : 'teacher-dashboard';
    render();
  });
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = '<h3>👥 الطلاب</h3>';
  app.appendChild(card);
  let studentsToShow = state.myStudents;
  if (oversight) {
    // مدير المدرسة: طلاب المعلم المستهدف فقط، باستعلام مقيد بمعلمهم
    // حتى تثبت القواعد الإذن، وللاطلاع فقط دون أي تعديل.
    studentsToShow = [];
    try {
      const stuById = new Map();
      for (const tid of (getTargetTeacherIds().length ? getTargetTeacherIds() : ['none'])) {
        const snap = await getDocs(query(collection(db, "users"),
          where("teacherId", "==", tid),
          where("role", "==", "student")));
        snap.forEach(d => { if (!stuById.has(d.id)) stuById.set(d.id, { id: d.id, ...d.data() }); });
      }
      studentsToShow = [...stuById.values()];
    } catch (e) {
      console.error('تعذر جلب طلاب المعلم:', e);
      card.innerHTML += '<p class="muted">⚠️ تعذر تحميل ملفات إنجاز الطلاب. تحقق من الاتصال وحاول مرة أخرى.</p>';
      return;
    }
  }
  if (!studentsToShow.length) {
    card.innerHTML += '<p class="muted">لا يوجد طلاب مضافون.</p>';
    return;
  }
  const list = document.createElement('div');
  list.className = 'iep-student-list';
  card.appendChild(list);
  studentsToShow.forEach(st => {
    const item = document.createElement('div');
    item.className = 'iep-student-item';
    item.innerHTML = `
      <div style="font-size:40px;">🧒</div>
      <div class="student-name">${st.fullName || 'طالب'}</div>
    `;
    item.onclick = () => {
      state.currentStudent = st;
      if (oversight) state.schoolOversight = true;
      state.view = 'achievement';
      render();
    };
    list.appendChild(item);
  });
}
/* ─── [END SEC-52] ─── */


/* ═══════════════════════════════════════════════════════════
   نهاية الجزء 5/6
   ═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   الجزء 6/6 — ملفات الإنجاز + التهيئة النهائية + التصدير
   ═══════════════════════════════════════════════════════════ */


/* ─── [SEC-53] معايير ملف إنجاز المعلم — Teacher Standards ─── */
const TEACHER_STANDARDS = [
  { id: 1, title: 'أداء الواجبات الوظيفية', evidences: 'سجل الدوام، سجل المناوبة والإشراف، سجل الانتظار، خطة توزيع المنهج.' },
  { id: 2, title: 'التفاعل مع المجتمع المحلي', evidences: 'سجل مجتمعات التعلم، سجل تبادل الزيارات، تقرير درس تطبيقي، شهادات حضور.' },
  { id: 3, title: 'التفاعل مع أولياء الأمور', evidences: 'صور من الجمعية العمومية، تقرير اجتماع مع ولي الأمر، نسخة من الخطة الأسبوعية.' },
  { id: 4, title: 'التنويع في استراتيجيات التدريس', evidences: 'تقرير عن تطبيق استراتيجية، ملف إنجاز المعلم.' },
  { id: 5, title: 'تحسين نتائج المتعلمين', evidences: 'نتائج الاختبارات القبلية والبعدية، كشف متابعة الطلاب.' },
  { id: 6, title: 'إعداد وتنفيذ خطة التعلم', evidences: 'خطة توزيع المنهج، نماذج من إعداد الدروس، نماذج من الواجبات والاختبارات.' },
  { id: 7, title: 'توظيف تقنيات ووسائل التعلم', evidences: 'صور من الوسائل التعليمية، تقرير عن برنامج تقني.' },
  { id: 8, title: 'تهيئة البيئة التعليمية', evidences: 'تقرير تصنيف الطلاب حسب أنماط التعلم، نماذج من التحفيز المادي والمعنوي.' },
  { id: 9, title: 'الإدارة الصفية', evidences: 'كشف المتابعة، تطبيق إدارة الصف.' },
  { id: 10, title: 'تحليل نتائج المتعلمين', evidences: 'تقرير تحليل نتائج الطلاب، سجل معالجة الفاقد التعليمي.' },
  { id: 11, title: 'تنوع أساليب التقويم', evidences: 'نماذج من الاختبارات، ملفات إنجاز الطلاب، نماذج من المهام الأدائية والمشاريع.' }
];
/* ─── [END SEC-53] ─── */


/* ─── [SEC-54] ملف إنجاز المعلم — Teacher Achievement (v4) ─── */
async function renderTeacherAchievement(app) {
  if (!state.user) {
    showToast('يجب تسجيل الدخول');
    state.view = 'auth';
    return render();
  }
  
  const targetTeacherId = state.targetTeacherId || state.user.uid;
  const isViewingOther = isViewingOtherTeacher();
  if (isSchoolManagerOnly() && !isViewingOther) {
    showToast('حسابك مكلّف بإدارة المدرسة، فتظهر لك لوحة المدرسة وملفك الشخصي فقط.');
    state.view = 'school-dashboard';
    return render();
  }
  
  const backTarget = (state.role === 'admin' || state.user.email === 'manarat.alnutq@gmail.com') 
    ? 'admin-dashboard' 
    : (state.managedSchool ? 'school-dashboard' : 'teacher-dashboard');

  renderTopbar(app, '📁 ملف إنجاز المعلم', isViewingOther ? `عرض إنجاز المعلم` : 'المعايير والأدلة والشواهد', () => {
    state.targetTeacherId = null;
    state.targetTeacherAliasIds = [];
    state.targetTeacherName = null;
    state.view = backTarget;
    render();
  });

  let teacherData = {};
  try {
    for (const tid of (getTargetTeacherIds().length ? getTargetTeacherIds() : [targetTeacherId])) {
      const teacherDoc = await getDoc(doc(db, "users", tid));
      if (teacherDoc.exists()) {
        const data = teacherDoc.data();
        for (const k of Object.keys(data)) if (!teacherData[k]) teacherData[k] = data[k];
      }
    }
  } catch (e) { console.error('خطأ في جلب بيانات المعلم:', e); }
  
  const teacherName = teacherData.fullName || teacherData.email || (isViewingOther ? state.targetTeacherName : 'المعلم');
  const schoolName = teacherData.schoolName || '—';
  const principalName = teacherData.principalName || '';

  let existingFiles = {};
  try {
    const fileIds = new Set();
    for (const tid of (getTargetTeacherIds().length ? getTargetTeacherIds() : [targetTeacherId])) {
      const filesSnap = await getDocs(query(collection(db, "teacher_files"), where("teacherId", "==", tid)));
      filesSnap.forEach(d => {
        if (fileIds.has(d.id)) return;
        fileIds.add(d.id);
        const data = d.data();
        const standardId = data.standardId;
        if (!existingFiles[standardId]) existingFiles[standardId] = [];
        existingFiles[standardId].push({ id: d.id, ...data });
      });
    }
  } catch (e) { console.warn('تعذر جلب المرفقات:', e); }

  let teacherSessions = [];
  try {
    const sessIds = new Set();
    for (const tid of (getTargetTeacherIds().length ? getTargetTeacherIds() : [targetTeacherId])) {
      const snapS = await getDocs(query(collection(db, "sessions"), where("teacherId", "==", tid)));
      snapS.forEach(d => { if (!sessIds.has(d.id)) { sessIds.add(d.id); teacherSessions.push({id: d.id, ...d.data()}); } });
    }
  } catch (e) { console.warn(e); }

  let studentCount = 0;
  try {
    const stuIds = new Set();
    for (const tid of (getTargetTeacherIds().length ? getTargetTeacherIds() : [targetTeacherId])) {
      const snapSt = await getDocs(query(collection(db, "users"), where("teacherId", "==", tid), where("role", "==", "student")));
      snapSt.forEach(d => stuIds.add(d.id));
    }
    studentCount = stuIds.size;
  } catch (e) { console.warn(e); }

  const totalSessions = teacherSessions.length;
  const evaluatedSessions = teacherSessions.filter(s => s.evaluation && s.evaluation !== 'none');
  const averageSuccess = evaluatedSessions.length > 0
    ? Math.round(evaluatedSessions.reduce((sum, s) => sum + (s.successRate || 0), 0) / evaluatedSessions.length)
    : 0;
  const totalStudents = studentCount;

  const autoEvidences = {
    1: [
      { title: 'سجل الحصص والخطط المعتمدة', detail: `إجمالي الخطط الفردية المسجلة: ${totalStudents} خطة معتمدة`, targetView: 'iep-session' },
      { title: 'سجل تنفيذ الجلسات اليومية', detail: `توثيق شامل للجلسات المنفذة عبر النظام`, targetView: 'sessions-log' }
    ],
    3: [
      { title: 'تقارير المتابعة والتواصل مع أولياء الأمور', detail: `جلسات مرسلة وموثقة بالتاريخ والتقييمات`, targetView: 'sessions-log' },
      { title: 'دليل التوجيه الأسري الرقمي', detail: `خطة التوجيهات والإرشادات المنزلية للنطق`, targetView: 'parent-guide' }
    ],
    4: [
      { title: 'تنويع استراتيجيات التدريب وعلاج عيوب النطق', detail: `استخدام التحليل الصوتي المباشر والتدريب التفاعلي`, targetView: 'letter-training' }
    ],
    5: [
      { title: 'مؤشرات قياس نتائج المتعلمين وتحسن النطق', detail: `متوسط إتقان الطلاب العام: ${averageSuccess}% في مختلف مخارج الحروف`, targetView: 'student-achievement-list' }
    ],
    6: [
      { title: 'سجل الخطط الأسبوعية المنفذة', detail: `تم إنجاز وتوثيق ${totalSessions} جلسة كاملة بالأهداف والمخارج`, targetView: 'weekly-plan' }
    ],
    7: [
      { title: 'توظيف تقنيات منصة (منارة النطق)', detail: `الألعاب التفاعلية والتعرف الصوتي المباشر`, targetView: 'games' }
    ],
    9: [
      { title: 'إدارة وتوثيق الجلسات الفردية التخاطبية', detail: `تنظيم الوقت، كشوفات الجلسات المنفذة وحساب نسب الإنجاز`, targetView: 'sessions-log' }
    ],
    10: [
      { title: 'تحليل نتائج قياس أداء المتعلمين والفاقد', detail: `ملفات الإنجاز الفردية ومتابعة تطور الحروف`, targetView: 'student-achievement-list' }
    ],
    11: [
      { title: 'ملفات الإنجاز الرقمية للطلاب (IEP)', detail: `ربط كل طالب بملف إنجاز رقمي تراكمي وتقييمات مستمرة`, targetView: 'iep-session' }
    ]
  };

  const summary = {
    totalStudents, totalSessions, averageSuccess,
    evaluatedSessionsCount: evaluatedSessions.length
  };

  const headerCard = document.createElement('div');
  headerCard.className = 'card';
  headerCard.style.background = 'linear-gradient(135deg, #E0F7FA, #B2EBF2)';
  headerCard.style.border = '2px solid var(--mint-deep)';
  
  headerCard.innerHTML = `
    <h3 style="margin:0;color:var(--mint-deep);text-align:center;">👨‍🏫 ${teacherName}</h3>
    ${schoolName ? `<p style="margin:3px 0;text-align:center;font-weight:bold;color:#0F766E;">🏫 ${schoolName}</p>` : ''}
    <p class="muted" style="text-align:center;margin-top:2px;">ملف إنجاز المعلم وشواهد الأداء المهني</p>
    
    <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center; margin-top:14px;">
      <button class="btn btn-soft btn-sm" id="printTeacherAchievementBtn" style="border-radius:50px;padding:9px 24px;">🖨️ طباعة / تصدير PDF</button>
    </div>
  `;
  app.appendChild(headerCard);

  const autoSummaryContainer = document.createElement('div');
  autoSummaryContainer.id = 'autoEvidenceSummaryArea';
  autoSummaryContainer.innerHTML = `
    <div class="card" style="border:2px solid #0D9488;background:#F0FDFA;margin-bottom:15px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;margin-bottom:10px;">
        <h3 style="color:#0F766E;margin:0;">⚡ تقرير الشواهد الرقمية المعتمدة (تلقائي)</h3>
        <span style="font-size:12px;color:#0F766E;background:#CCFBF1;padding:3px 10px;border-radius:12px;">محدث الآن</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;text-align:center;">
        <div style="background:white;padding:10px;border-radius:8px;border:1px solid #CCFBF1;">
          <strong style="color:#0F766E;font-size:20px;">${summary.totalStudents || 0}</strong>
          <div style="font-size:12px;color:#64748B;">الطلاب المسجلين</div>
        </div>
        <div style="background:white;padding:10px;border-radius:8px;border:1px solid #CCFBF1;">
          <strong style="color:#0F766E;font-size:20px;">${summary.totalSessions || 0}</strong>
          <div style="font-size:12px;color:#64748B;">الجلسات المنفذة</div>
        </div>
        <div style="background:white;padding:10px;border-radius:8px;border:1px solid #CCFBF1;">
          <strong style="color:#0F766E;font-size:20px;">${summary.averageSuccess || 0}%</strong>
          <div style="font-size:12px;color:#64748B;">متوسط الإتقان</div>
        </div>
        <div style="background:white;padding:10px;border-radius:8px;border:1px solid #CCFBF1;">
          <strong style="color:#0F766E;font-size:20px;">${summary.evaluatedSessionsCount || 0}</strong>
          <div style="font-size:12px;color:#64748B;">جلسات مقيمة</div>
        </div>
      </div>
    </div>
  `;
  app.appendChild(autoSummaryContainer);

  const printBtn = headerCard.querySelector('#printTeacherAchievementBtn');
  if (printBtn) printBtn.onclick = () => printTeacherAchievement(teacherName, existingFiles, autoEvidences, summary, { schoolName, principalName });  TEACHER_STANDARDS.forEach(standard => {
    const card = document.createElement('div');
    card.className = 'card';
    card.id = `standardCard_${standard.id}`;
    card.style.marginBottom = '14px';
    
    const autos = autoEvidences[standard.id] || [];
    
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <h4 style="margin:0;color:var(--mint-deep);font-size:16px;">${standard.id}. ${standard.title}</h4>
        <span class="badge" style="background:#F1F5F9;color:#475569;font-size:11px;">معيار مهني</span>
      </div>
      <p class="muted" style="margin:6px 0 10px 0;font-size:13px;">📋 الشواهد المطلوبة: ${standard.evidences}</p>
      
      <div id="autoEvidenceBox_${standard.id}" style="display:block;background:#F0FDFA;border:1.5px dashed #0D9488;border-radius:10px;padding:12px;margin-bottom:12px;">
        ${autos.length > 0 ? `
          <div style="font-weight:bold;color:#0F766E;font-size:13px;margin-bottom:8px;">⚡ الشواهد التلقائية المعتمدة من النظام:</div>
          ${autos.map(item => `
            <div style="background:white;border:1px solid #99F6E4;padding:10px 12px;border-radius:8px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
              <div>
                <div style="font-weight:bold;font-size:13px;color:#134E4A;">${item.title}</div>
                <div style="font-size:12px;color:#475569;margin-top:2px;">${item.detail}</div>
              </div>
              <button class="btn btn-sm view-evidence-btn" data-view="${item.targetView}" data-teacher-id="${targetTeacherId}" style="background:#0F766E;color:white;border-radius:20px;padding:5px 14px;font-size:12px;font-weight:bold;border:none;cursor:pointer;">
                عرض وتوثيق الشاهد 👁️
              </button>
            </div>
          `).join('')}
        ` : `<span style="font-size:12px;color:#64748B;">يعتمد هذا المعيار على الوثائق والمرفقات اليدوية أدناه.</span>`}
      </div>

      ${!isViewingOther && state.role !== 'admin' ? `
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:8px;">
        <input type="url" id="driveLinkInput_${standard.id}" placeholder="ضع رابط ملف Google Drive هنا..." style="margin:0; flex-grow:1; min-width:220px; padding:6px 10px; border:1px solid #CBD5E1; border-radius:6px; font-size:12px;">
        <button class="btn btn-soft btn-sm" id="saveDriveBtn_${standard.id}">🔗 إرفاق رابط جوجل درايف</button>
        <span id="fileStatus_${standard.id}" style="font-size:12px;color:#6B7A99;"></span>
      </div>
      ` : ''}
      
      <div id="filesList_${standard.id}" style="margin-top:10px;">
        ${(existingFiles[standard.id] || []).map(file => {
          const rawUrl = file.url || file.fileUrl || '';
          const fileUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl.replace(/"/g, '%22') : '';
          const fileName = String(file.name || 'شاهد مرفق').replace(/</g, '&lt;');
          const fType = String(file.type || '');
          const isImage = fType.startsWith('image/') || /\.(jpeg|jpg|gif|png|webp)(\?|$)/i.test(fileUrl);
          const isVideo = fType.startsWith('video/') || /\.(mp4|webm|mov)(\?|$)/i.test(fileUrl);
          const isAudio = fType.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)(\?|$)/i.test(fileUrl);
          const preview = !fileUrl ? '<span style="font-size:12px;color:#94A3B8;">رابط الشاهد غير متاح</span>'
            : isImage ? `<a href="${fileUrl}" target="_blank" rel="noopener noreferrer"><img src="${fileUrl}" alt="${fileName}" loading="lazy" style="max-width:220px;max-height:160px;object-fit:cover;border-radius:8px;border:1px solid #CBD5E1;display:block;" /></a>`
            : isVideo ? `<video src="${fileUrl}" controls preload="metadata" style="max-width:320px;width:100%;border-radius:8px;display:block;"></video>`
            : isAudio ? `<audio src="${fileUrl}" controls preload="metadata" style="max-width:320px;width:100%;display:block;"></audio>`
            : '';
          return `
            <div style="margin-bottom:8px; background:#F8FAFC; padding:8px 12px; border-radius:8px;">
              <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                <span style="font-size:13px;">📄 ${fileName}</span>
                ${fileUrl ? `<a href="${fileUrl}" target="_blank" rel="noopener noreferrer" style="font-size:12px;color:#2563EB;font-weight:bold;margin-right:auto;">فتح الشاهد 🔗</a>` : ''}
                ${!isViewingOther && state.role !== 'admin' ? `<button class="btn btn-danger btn-sm delete-link-btn" data-id="${file.id}" style="padding:2px 8px; font-size:11px; border:none; border-radius:4px; cursor:pointer;">حذف</button>` : ''}
              </div>
              ${preview ? `<div style="margin-top:8px;">${preview}</div>` : ''}
            </div>
          `;
        }).join('')}
      </div>
    `;
    app.appendChild(card);

    if (!isViewingOther && state.role !== 'admin') {
      const driveInput = card.querySelector(`#driveLinkInput_${standard.id}`);
      const saveDriveBtn = card.querySelector(`#saveDriveBtn_${standard.id}`);
      const fileStatus = card.querySelector(`#fileStatus_${standard.id}`);

      if (saveDriveBtn && driveInput) {
        saveDriveBtn.onclick = async () => {
          const linkUrl = driveInput.value.trim();
          if (!linkUrl) return showToast('❌ يرجى إدخال الرابط أولاً');
          if (!linkUrl.startsWith('http://') && !linkUrl.startsWith('https://')) return showToast('❌ يرجى إدخال رابط صحيح');
          fileStatus.textContent = '⏳ جاري الحفظ...';
          saveDriveBtn.disabled = true;
          try {
            await addDoc(collection(db, "teacher_files"), {
              teacherId: targetTeacherId,
              standardId: standard.id,
              name: 'رابط ملف Google Drive',
              url: linkUrl,
              type: 'google_drive_link',
              uploadedAt: new Date().toISOString()
            });
            showToast('✅ تم حفظ الرابط بنجاح');
            renderTeacherAchievement(app);
          } catch (err) {
            showToast('❌ تعذر الحفظ: ' + err.message);
            saveDriveBtn.disabled = false;
            fileStatus.textContent = '';
          }
        };
      }

      card.querySelectorAll('.delete-link-btn').forEach(btn => {
        btn.onclick = async () => {
          if (!confirm('⚠️ هل أنت متأكد من حذف هذا المرفق؟')) return;
          try {
            await deleteDoc(doc(db, "teacher_files", btn.dataset.id));
            showToast('🗑️ تم حذف المرفق بنجاح');
            renderTeacherAchievement(app);
          } catch (err) { showToast('❌ تعذر الحذف: ' + err.message); }
        };
      });
    }
  });  app.querySelectorAll('.view-evidence-btn').forEach(btn => {
    btn.onclick = () => {
      let targetView = btn.dataset.view;
      const teacherId = btn.dataset.teacherId;
      if (targetView) {
        if (teacherId) state.targetTeacherId = teacherId;
        if (isSchoolManagerOnly()) {
          // شواهد النشاط التفاعلي تُعرض للمدير بسجل جلسات المعلم الموثق،
          // وبقية الشواهد تفتح صفحات اطلاع فقط من داخل لوحة المدرسة.
          if (['weekly-plan', 'letter-training', 'games'].includes(targetView)) targetView = 'sessions-log';
          state.schoolOversight = true;
        }
        state.view = targetView;
        render();
      }
    };
  });
}

function printTeacherAchievement(teacherName, existingFiles, autoEvidences, summary, extraData = {}) {
  let printArea = document.getElementById('iep-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'iep-print-area';
    document.body.appendChild(printArea);
  }

  const schoolName = extraData.schoolName || '—';
  const principalName = extraData.principalName || '';

  printArea.innerHTML = `
    <div style="font-family:'Tajawal',sans-serif;direction:rtl;padding:30px;background:white;color:#1E2A47;box-sizing:border-box;">
      <div style="border-bottom:2.5px solid #0D9488;padding-bottom:14px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <h1 style="font-size:22px;color:#0F766E;margin:0 0 4px 0;font-weight:900;">${schoolName}</h1>
          <div style="font-size:14px;color:#475569;font-weight:bold;">ملف إنجاز وشواهد الأداء الوظيفي والمهني</div>
        </div>
        <div style="text-align:left;font-size:12px;color:#64748B;line-height:1.6;">
          <div><strong>المعلم:</strong> ${teacherName}</div>
          <div><strong>التاريخ:</strong> ${new Date().toLocaleDateString('ar-SA')}</div>
        </div>
      </div>

      ${summary ? `
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px;text-align:center;">
          <div style="background:#F0FDFA;border:1px solid #99F6E4;border-radius:8px;padding:8px;">
            <div style="font-size:18px;font-weight:bold;color:#0F766E;">${summary.totalStudents || 0}</div>
            <div style="font-size:11px;color:#64748B;">الطلاب المسجلين</div>
          </div>
          <div style="background:#F0FDFA;border:1px solid #99F6E4;border-radius:8px;padding:8px;">
            <div style="font-size:18px;font-weight:bold;color:#0F766E;">${summary.totalSessions || 0}</div>
            <div style="font-size:11px;color:#64748B;">الجلسات المنفذة</div>
          </div>
          <div style="background:#F0FDFA;border:1px solid #99F6E4;border-radius:8px;padding:8px;">
            <div style="font-size:18px;font-weight:bold;color:#0F766E;">${summary.averageSuccess || 0}%</div>
            <div style="font-size:11px;color:#64748B;">متوسط الإتقان</div>
          </div>
          <div style="background:#F0FDFA;border:1px solid #99F6E4;border-radius:8px;padding:8px;">
            <div style="font-size:18px;font-weight:bold;color:#0F766E;">${summary.evaluatedSessionsCount || 0}</div>
            <div style="font-size:11px;color:#64748B;">جلسات مقيمة</div>
          </div>
        </div>
      ` : ''}

      <div style="margin-top:10px;">
        ${TEACHER_STANDARDS.map(standard => {
          const files = existingFiles[standard.id] || [];
          const autos = autoEvidences[standard.id] || [];
          return `
            <div style="margin-bottom:14px;border:1px solid #E2E8F0;border-radius:8px;padding:12px;page-break-inside:avoid;background:#FFFFFF;">
              <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #F1F5F9;padding-bottom:6px;margin-bottom:8px;">
                <strong style="color:#0F766E;font-size:14px;">${standard.id}.${standard.title}</strong>
                <span style="font-size:11px;color:#64748B;">معيار مهني معتمد</span>
              </div>
              <div style="font-size:11px;color:#64748B;margin-bottom:8px;">📋 الشواهد المستهدفة: ${standard.evidences}</div>
              
              ${autos.length > 0 ? `
                <div style="background:#F8FAFC;border-right:3px solid #0D9488;padding:6px 10px;border-radius:4px;margin-bottom:8px;">
                  <div style="font-size:12px;font-weight:bold;color:#134E4A;margin-bottom:4px;">⚡ الشواهد الرقمية المحققة:</div>
                  ${autos.map(a => `
                    <div style="font-size:11.5px;color:#334155;margin-bottom:3px;">
                      • <strong>${a.title}:</strong>${a.detail}
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              ${files.length > 0 ? `
                <div style="margin-top:6px;padding-top:6px;border-top:1px dashed #E2E8F0;">
                  <div style="font-size:11.5px;font-weight:bold;color:#475569;margin-bottom:4px;">📎 الوثائق والمستندات المرفقة:</div>
                  <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start;">
                    ${files.map(file => {
                      const fileUrl = file.url || file.fileUrl || '';
                      const isImage = (file.type && file.type.startsWith('image/')) || (fileUrl.match(/\.(jpeg|jpg|gif|png|webp)/i));
                      return `
                        <div style="font-size:11px;color:#334155;background:#F1F5F9;padding:6px 10px;border-radius:6px;display:flex;flex-direction:column;gap:4px;">
                          <span>📄 ${file.name || 'مستند مرفق'}</span>
                          ${isImage && fileUrl ? `
                            <img src="${fileUrl}" alt="مرفق" style="max-width:140px;max-height:90px;object-fit:cover;border-radius:4px;border:1px solid #CBD5E1;" />
                          ` : ''}
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              ` : (autos.length === 0 ? '<div style="font-size:11px;color:#94A3B8;">لا توجد وثائق مرفقة يدوياً</div>' : '')}
            </div>
          `;
        }).join('')}
      </div>

      <div style="margin-top:35px;padding-top:20px;border-top:2px solid #E2E8F0;display:flex;justify-content:space-between;page-break-inside:avoid;">
        <div style="text-align:right;width:220px;">
          <div style="font-size:13px;font-weight:bold;color:#1E2A47;">معلم تدريبات النطق:</div>
          <div style="font-size:13px;color:#0F766E;margin:4px 0 25px 0;">أ / ${teacherName}</div>
          <div style="font-size:12px;color:#64748B;">التوقيع: ...................................</div>
        </div>

        <div style="text-align:left;width:220px;">
          <div style="font-size:13px;font-weight:bold;color:#1E2A47;">مدير المدرسة:</div>
          <div style="font-size:13px;color:#0F766E;margin:4px 0 25px 0;">${principalName ? 'أ / ' + principalName : '...................................'}</div>
          <div style="font-size:12px;color:#64748B;">التوقيع والختم: ...................................</div>
        </div>
      </div>

      <div style="margin-top:20px;font-size:10px;color:#94A3B8;text-align:center;">
        تم استخراج هذا التقرير بتاريخ: ${new Date().toLocaleDateString('ar-SA')}
      </div>
    </div>
  `;

  window.print();
  setTimeout(() => { if (printArea) printArea.remove(); }, 1000);
}
/* ─── [END SEC-54] ─── */       

/* ─── [SEC-55] توليد وحفظ وتحديث الشواهد (v2: يدعم قواعد الأمان) ─── */
async function generateEvidenceReport(teacherName) {
  showToast('⏳ جاري جلب الشواهد وربط الأدلة...');
  try {
    const teacherId = state.user.uid;

    // ✅ إصلاح: إضافة فلترة teacherId في الجلسات
    const [allSessionsSnap, teacherFilesSnap] = await Promise.all([
      getDocs(query(collection(db, "sessions"), where("teacherId", "==", teacherId))),
      getDocs(query(collection(db, "teacher_files"), where("teacherId", "==", teacherId)))
    ]);

    const allSessions = [];
    allSessionsSnap.forEach(d => allSessions.push({ id: d.id, ...d.data() }));
    const teacherSessions = allSessions.filter(s => s.teacherId === teacherId);

    const totalSessions = teacherSessions.length;
    const evaluatedSessions = teacherSessions.filter(s => s.evaluation && s.evaluation !== 'none');
    const averageSuccess = evaluatedSessions.length > 0
      ? Math.round(evaluatedSessions.reduce((sum, s) => sum + (s.successRate || 0), 0) / evaluatedSessions.length)
      : 0;
    const totalStudents = state.myStudents.length;

    const autoEvidences = {
      1: [
        { title: 'سجل الحصص والخطط المعتمدة', detail: `إجمالي الخطط الفردية المسجلة: ${totalStudents} خطة معتمدة`, targetView: 'iep-session' },
        { title: 'سجل تنفيذ الجلسات اليومية', detail: `توثيق شامل للجلسات المنفذة عبر النظام`, targetView: 'sessions-log' }
      ],
      3: [
        { title: 'تقارير المتابعة والتواصل مع أولياء الأمور', detail: `جلسات مرسلة وموثقة بالتاريخ والتقييمات`, targetView: 'sessions-log' },
        { title: 'دليل التوجيه الأسري الرقمي', detail: `خطة التوجيهات والإرشادات المنزلية للنطق`, targetView: 'parent-guide' }
      ],
      4: [
        { title: 'تنويع استراتيجيات التدريب وعلاج عيوب النطق', detail: `استخدام التحليل الصوتي المباشر والتدريب التفاعلي`, targetView: 'letter-training' }
      ],
      5: [
        { title: 'مؤشرات قياس نتائج المتعلمين وتحسن النطق', detail: `متوسط إتقان الطلاب العام: ${averageSuccess}% في مختلف مخارج الحروف`, targetView: 'student-achievement-list' }
      ],
      6: [
        { title: 'سجل الخطط الأسبوعية المنفذة', detail: `تم إنجاز وتوثيق ${totalSessions} جلسة كاملة بالأهداف والمخارج`, targetView: 'weekly-plan' }
      ],
      7: [
        { title: 'توظيف تقنيات منصة (منارة النطق)', detail: `الألعاب التفاعلية والتعرف الصوتي المباشر`, targetView: 'games' }
      ],
      9: [
        { title: 'إدارة وتوثيق الجلسات الفردية التخاطبية', detail: `تنظيم الوقت، كشوفات الجلسات المنفذة وحساب نسب الإنجاز`, targetView: 'sessions-log' }
      ],
      10: [
        { title: 'تحليل نتائج قياس أداء المتعلمين والفاقد', detail: `ملفات الإنجاز الفردية ومتابعة تطور الحروف`, targetView: 'student-achievement-list' }
      ],
      11: [
        { title: 'ملفات الإنجاز الرقمية للطلاب (IEP)', detail: `ربط كل طالب بملف إنجاز رقمي تراكمي وتقييمات مستمرة`, targetView: 'iep-session' }
      ]
    };

    const storagePayload = {
      savedAt: new Date().toLocaleDateString('ar-SA') + ' ' + new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      summary: {
        totalStudents,
        totalSessions,
        averageSuccess,
        evaluatedSessionsCount: evaluatedSessions.length
      },
      evidences: autoEvidences
    };
    localStorage.setItem(`teacher_evidences_${teacherId}`, JSON.stringify(storagePayload));

    restoreSavedEvidences(teacherId);

    showToast('✅ تم استخراج الشواهد وحفظها في الصفحة بنجاح!');
  } catch (e) {
    console.error('خطأ في استخراج الشواهد:', e);
    showToast('❌ تعذر إكمال الشواهد: ' + e.message);
  }
}
/* ─── [END SEC-55] ─── */

   

         

/* ─── [SEC-57] ملف الإنجاز الرقمي للطالب — Student Achievement (v3: دعم الإدارة) ─── */
async function renderAchievement(app) {
  if (isSchoolManagerOnly() && state.currentStudent && state.currentStudent.teacherId === state.user.uid) {
    showToast('حسابك مكلّف بإدارة المدرسة، فتظهر لك لوحة المدرسة وملفك الشخصي فقط.');
    state.view = 'school-dashboard';
    return render();
  }
  if (!state.currentStudent) {
    showToast('⚠️ اختر طالباً أولاً أو تأكد من صحة الرابط');
    state.view = state.role === 'admin' ? 'admin-dashboard' : (isSchoolManagerOnly() ? 'school-dashboard' : (state.role === 'teacher' ? 'teacher-dashboard' : 'home'));
    return render();
  }

  const backTarget = (state.role === 'admin' || state.managedSchool) 
    ? (state.role === 'admin' ? 'admin-dashboard' : 'school-dashboard') 
    : (state.role === 'teacher' ? 'student-achievement-list' : 'student-menu');

  renderTopbar(app, '🏆 ملف الإنجاز', `${state.currentStudent.fullName || 'طالب'}`, () => {
    state.view = backTarget;
    render();
  });

  try {
    const studentRef = doc(db, "users", state.currentStudent.id);
    const studentDoc = await getDoc(studentRef);
    const studentData = studentDoc.exists() ? studentDoc.data() : {};
    const diag = studentData.diagnostic || {};

    const passedLetters = ALL_LETTERS.filter(l => diag[l] && diag[l].status === 'passed');
    const needLetters = ALL_LETTERS.filter(l => diag[l] && (diag[l].status === 'need' || diag[l].status === 'unclear'));
    const trainedLetters = ALL_LETTERS.filter(l => diag[l] && diag[l].status === 'trained');

    // ✅ دعم الإدارة: جلب كل الجلسات للطالب (بدون فلترة المعلم)
    let sessionsQuery;
    if (isSchoolManagerOnly()) {
      // قيد المعلم لازم لإثبات الإذن في القواعد لمدير المدرسة
      sessionsQuery = query(collection(db, "sessions"), where("studentId", "==", state.currentStudent.id), where("teacherId", "==", state.currentStudent.teacherId || 'none'));
    } else {
      // أرشيف الطالب كاملًا لمعلمه الحالي، بما فيه جلسات معلميه السابقين
      sessionsQuery = query(collection(db, "sessions"), where("studentId", "==", state.currentStudent.id));
    }
    
    const sessionsSnap = await getDocs(sessionsQuery);
    const sessions = [];
    sessionsSnap.forEach(d => sessions.push({ id: d.id, ...d.data() }));
    sessions.sort((a, b) => (a.sessionNumber || 0) - (b.sessionNumber || 0));

    const totalSessions = sessions.length;
    const evaluatedSessions = sessions.filter(s => s.evaluation && s.evaluation !== 'none');
    const averageSuccess = evaluatedSessions.length > 0
      ? Math.round(evaluatedSessions.reduce((sum, s) => sum + (s.successRate || 0), 0) / evaluatedSessions.length)
      : 0;

    const masteryPercentage = Math.round((passedLetters.length / ALL_LETTERS.length) * 100);
    const points = calculateStudentPoints(studentData);

    let achievementLevel = '';
    let achievementIcon = '';
    if (masteryPercentage >= 80) { achievementLevel = 'ممتاز'; achievementIcon = '🌟'; }
    else if (masteryPercentage >= 50) { achievementLevel = 'جيد جداً'; achievementIcon = '⭐'; }
    else if (masteryPercentage >= 30) { achievementLevel = 'جيد'; achievementIcon = '👍'; }
    else { achievementLevel = 'يحتاج متابعة'; achievementIcon = '💪'; }

    const weeklyStats = getWeeklyStats(sessions);

    const card = document.createElement('div');
    card.className = 'card';
    card.style.background = 'linear-gradient(135deg, #E0F7FA, #B2EBF2)';
    card.style.border = '2px solid var(--mint-deep)';
    card.innerHTML = `
      <div style="text-align:center; margin-bottom:20px;">
        <div style="font-size:60px;">${achievementIcon}</div>
        <h2 style="margin:10px 0;color:var(--mint-deep);">${state.currentStudent.fullName || 'طالب'}</h2>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:20px;">
        <div style="background:white;padding:15px;border-radius:12px;text-align:center;">
          <div style="font-size:32px;font-weight:bold;color:var(--mint-deep);">${passedLetters.length}</div>
          <div style="font-size:13px;color:#6B7A99;">حروف متقنة</div>
        </div>
        <div style="background:white;padding:15px;border-radius:12px;text-align:center;">
          <div style="font-size:32px;font-weight:bold;color:#F57F17;">${needLetters.length}</div>
          <div style="font-size:13px;color:#6B7A99;">تحتاج تدريب</div>
        </div>
        <div style="background:white;padding:15px;border-radius:12px;text-align:center;">
          <div style="font-size:32px;font-weight:bold;color:var(--mint-deep);">${totalSessions}</div>
          <div style="font-size:13px;color:#6B7A99;">جلسة منفذة</div>
        </div>
        <div style="background:white;padding:15px;border-radius:12px;text-align:center;">
          <div style="font-size:32px;font-weight:bold;color:var(--mint-deep);">${averageSuccess}%</div>
          <div style="font-size:13px;color:#6B7A99;">متوسط النجاح</div>
        </div>
        <div style="background:white;padding:15px;border-radius:12px;text-align:center;">
          <div style="font-size:32px;font-weight:bold;color:var(--mint-deep);">${masteryPercentage}%</div>
          <div style="font-size:13px;color:#6B7A99;">نسبة الإتقان</div>
        </div>
        <div style="background:white;padding:15px;border-radius:12px;text-align:center;">
          <div style="font-size:32px;font-weight:bold;color:var(--mint-deep);">${points}</div>
          <div style="font-size:13px;color:#6B7A99;">نقطة تحفيزية</div>
        </div>
      </div>
      <div style="background:white;padding:15px;border-radius:12px;margin-bottom:12px;">
        <strong>نسبة الإتقان:</strong>
        <div class="progress-bar-container"><div class="progress-bar-fill" style="width:${masteryPercentage}%;">${masteryPercentage}%</div></div>
      </div>
      <div style="background:white;padding:15px;border-radius:12px;margin-bottom:12px;">
        <strong>📅 ملخص هذا الأسبوع:</strong><br>
        الجلسات هذا الأسبوع: ${weeklyStats.totalThisWeek}<br>
        متوسط النجاح هذا الأسبوع: ${weeklyStats.avgSuccess}%<br>
        الحروف المتدرب عليها: ${Object.keys(weeklyStats.lettersTrained).length ? Object.keys(weeklyStats.lettersTrained).join(' - ') : 'لا يوجد'}
      </div>
      <div style="background:white;padding:15px;border-radius:12px;margin-bottom:12px;">
        <strong>الحروف المتقنة:</strong> ${passedLetters.length ? passedLetters.join(' - ') : 'لا يوجد'}
      </div>
      <div style="background:white;padding:15px;border-radius:12px;margin-bottom:12px;">
        <strong>الحروف التي تحتاج تدريب:</strong> ${needLetters.length ? needLetters.join(' - ') : 'لا يوجد'}
      </div>
      <div style="background:white;padding:15px;border-radius:12px;margin-bottom:12px;">
        <strong>الحروف التي أتقنها بعد تدريب:</strong> ${trainedLetters.length ? trainedLetters.join(' - ') : 'لا يوجد'}
      </div>
      <div style="background:white;padding:15px;border-radius:12px;margin-bottom:12px;">
        <strong>مقارنة قبل / بعد:</strong> قبل التدريب: 0 حرف متقن، بعد التدريب: ${passedLetters.length} حرف متقن (تحسن ${passedLetters.length} حرف)
      </div>
      <div style="text-align:center; margin-top:20px;">
        <button class="btn btn-primary" id="printAchievementBtn" style="border-radius:50px;padding:10px 30px;">🖨️ طباعة / حفظ PDF</button>
      </div>
    `;
    app.appendChild(card);

    const printBtn = card.querySelector('#printAchievementBtn');
    if (printBtn) {
      printBtn.onclick = () => {
        printAchievement(state.currentStudent, {
          passedLetters, needLetters, trainedLetters, totalSessions, averageSuccess,
          masteryPercentage, achievementLevel, achievementIcon, points, weeklyStats
        });
      };
    }
  } catch (e) {
    const errorCard = document.createElement('div');
    errorCard.className = 'card';
    console.error('خطأ في تحميل ملف الإنجاز:', e);
    errorCard.innerHTML = `<p class="muted">⚠️ تعذر تحميل ملف الإنجاز. تحقق من الاتصال وحاول مرة أخرى.</p>`;
    app.appendChild(errorCard);
  }
}

function printAchievement(student, data) {
  let printArea = document.getElementById('iep-print-area');
  if (!printArea) {
    printArea = document.createElement('div');
    printArea.id = 'iep-print-area';
    document.body.appendChild(printArea);
  }
  printArea.innerHTML = `
    <div style="font-family:'Tajawal',sans-serif;direction:rtl;padding:20px;background:white;color:#1E2A47;">
      <div style="text-align:center;margin-bottom:20px;">
        <h1 style="font-size:24px;color:#357E74;margin:0;">منارة النطق</h1>
        <p style="margin:5px 0 0;font-size:14px;color:#555;">ملف إنجاز الطالب</p>
        <hr style="border:1px solid #ddd;margin:10px 0;">
      </div>
      <div style="margin-bottom:15px;text-align:center;"><strong>اسم الطالب:</strong> ${student.fullName || 'طالب'}<br><strong>المستوى:</strong> ${data.achievementLevel} ${data.achievementIcon}</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:15px;">
        <div><strong>الحروف المتقنة:</strong> ${data.passedLetters.length}</div>
        <div><strong>الحروف التي تحتاج تدريب:</strong> ${data.needLetters.length}</div>
        <div><strong>عدد الجلسات:</strong> ${data.totalSessions}</div>
        <div><strong>متوسط النجاح:</strong> ${data.averageSuccess}%</div>
        <div><strong>نسبة الإتقان:</strong> ${data.masteryPercentage}%</div>
        <div><strong>النقاط:</strong> ${data.points}</div>
      </div>
      <div style="margin-bottom:10px;"><strong>ملخص هذا الأسبوع:</strong><br>الجلسات: ${data.weeklyStats.totalThisWeek} | متوسط النجاح: ${data.weeklyStats.avgSuccess}%</div>
      <div style="margin-bottom:10px;"><strong>الحروف المتقنة:</strong> ${data.passedLetters.length ? data.passedLetters.join('، ') : 'لا يوجد'}</div>
      <div style="margin-bottom:10px;"><strong>الحروف التي تحتاج تدريب:</strong> ${data.needLetters.length ? data.needLetters.join('، ') : 'لا يوجد'}</div>
      <div style="margin-bottom:10px;"><strong>الحروف التي أتقنها بعد تدريب:</strong> ${data.trainedLetters.length ? data.trainedLetters.join('، ') : 'لا يوجد'}</div>
      <div style="margin-bottom:10px;"><strong>مقارنة قبل / بعد:</strong> قبل التدريب: 0 حرف متقن، بعد التدريب: ${data.passedLetters.length} حرف متقن</div>
      <div style="margin-top:20px;font-size:12px;color:#999;text-align:center;">تم إنشاء هذا الملف بتاريخ: ${new Date().toLocaleDateString('ar-SA')}</div>
    </div>
  `;
  window.print();
  setTimeout(() => { if (printArea) printArea.remove(); }, 1000);
}
/* ─── [END SEC-57] ─── */
     

/* ─── [SEC-58] التهيئة النهائية — Final Init (v5: رسم مرة واحدة) ─── */
function initApp() {
  initAccessibility();

  const currentUrl = new URL(window.location);
  const requestedView = currentUrl.searchParams.get('view');
  const requestedStudentId = currentUrl.searchParams.get('studentId');
  const requestedSessionId = currentUrl.searchParams.get('sessionId');

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      state.user = user;
      state.isGuest = false;
      
      await fetchUserData(user.uid);
      
      if (requestedView === 'approve-teacher') {
        state.view = 'approve-teacher';
      } else if (requestedView === 'admin-dashboard') {
        state.view = 'admin-dashboard'; // ✅ إضافة توجيه لوحة المدير
      } else if (requestedView && requestedView !== 'home' && requestedView !== 'auth') {
        try {
          if (requestedStudentId) {
            const sDoc = await getDoc(doc(db, "users", requestedStudentId));
            if (sDoc.exists()) state.currentStudent = { id: sDoc.id, ...sDoc.data() };
          }
          if (requestedSessionId) {
            const sessDoc = await getDoc(doc(db, "sessions", requestedSessionId));
            if (sessDoc.exists()) state.currentSession = { id: sessDoc.id, ...sessDoc.data() };
          }
        } catch (e) {}
        state.view = requestedView;
      }
      
      render(); // ✅ رسم واحد فقط في النهاية
      
    } else {
      state.user = null;
      state.role = null;
      state.isGuest = false;

      if (requestedView === 'approve-teacher') {
        state.view = 'auth';
        setTimeout(() => showToast('⚠️ يرجى تسجيل الدخول بصفتك مديراً لاعتماد الطلب.'), 500);
      } else {
        const publicViews = ['home', 'auth', 'register', 'reset-password'];
        state.view = (requestedView && publicViews.includes(requestedView)) ? requestedView : 'home';
      }
      render();
    }
  });
}
/* ─── [END SEC-58] ─── */

/* ─── [SEC-59] تصدير Firebase للذكاء الاصطناعي — Export Firebase ─── */
window.db = db;
window.auth = auth;
window.storage = storage;
window.doc = doc;
window.getDoc = getDoc;
window.setDoc = setDoc;
window.updateDoc = updateDoc;
window.addDoc = addDoc;
window.getDocs = getDocs;
window.deleteDoc = deleteDoc;
window.collection = collection;
window.query = query;
window.where = where;
window.getCurrentStudent = function() { return state.currentStudent; };
window.state = state;   // ✅ تصدير الحالة لـ ai-features.js
/* ─── [END SEC-59] ─── */


/* ─── [SEC-61] لوحة تحكم المدير العام — Super Admin Dashboard (v11: إعادة تبويب المدارس) ─── */
async function renderAdminDashboard(app) {
  if (!state.user || state.user.email !== 'manarat.alnutq@gmail.com') {
    showToast('⚠️ غير مصرح لك بالدخول');
    state.view = 'home'; return render();
  }

  if (!state.adminTab) state.adminTab = 'all';
  if (!state.adminSearch) state.adminSearch = '';

  renderTopbar(app, '👑 لوحة المدير العام', 'إدارة شاملة للمنصة', null);

  let allUsers = [], allSessions = [];
  try {
    const [usersSnap, sessionsSnap] = await Promise.all([getDocs(collection(db, "users")), getDocs(collection(db, "sessions"))]);
    usersSnap.forEach(d => allUsers.push({ id: d.id, ...d.data() }));
    sessionsSnap.forEach(d => allSessions.push({ id: d.id, ...d.data() }));
  } catch (e) { 
    app.innerHTML = `<div class="card"><p style="color:red;">⚠️ خطأ في جلب البيانات: ${e.message}</p></div>`; 
    return; 
  }

  const teacherSessionsCount = {}, studentSessionsCount = {};
  allSessions.forEach(s => {
    if (s.teacherId) teacherSessionsCount[s.teacherId] = (teacherSessionsCount[s.teacherId] || 0) + 1;
    if (s.studentId) studentSessionsCount[s.studentId] = (studentSessionsCount[s.studentId] || 0) + 1;
  });

  const teachers = allUsers.filter(u => u.role === 'teacher');
  const admins = allUsers.filter(u => u.role === 'admin');
  const students = allUsers.filter(u => u.role === 'student');
  const pending = teachers.filter(t => t.isApproved === false || t.status === 'pending');

  const summary = document.createElement('div');
  summary.className = 'summary-dashboard';
  summary.innerHTML = `
    <div class="summary-item"><div class="number">${allUsers.length}</div><div class="label">إجمالي الحسابات</div></div>
    <div class="summary-item"><div class="number">${teachers.length}</div><div class="label">المعلمون</div></div>
    <div class="summary-item"><div class="number">${students.length}</div><div class="label">الطلاب</div></div>
    <div class="summary-item"><div class="number" style="color:#EA580C;">${pending.length}</div><div class="label">بانتظار الاعتماد</div></div>
  `;
  app.appendChild(summary);

  // مؤشر استهلاك تخزين R2 التقديري — لمدير الموقع فقط (هذه اللوحة مقفلة ببريده أصلًا،
  // والبطاقة والخادم يتحققان مرة أخرى)؛ فشله لا يوقف بقية اللوحة
  const r2UsageCard = document.createElement('div');
  r2UsageCard.className = 'card';
  r2UsageCard.id = 'r2UsageCard';
  app.appendChild(r2UsageCard);
  if (typeof window.renderR2UsageCard === 'function') window.renderR2UsageCard(r2UsageCard);
  else r2UsageCard.remove();

  const controlsCard = document.createElement('div');
  controlsCard.className = 'card';
  controlsCard.innerHTML = `
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:15px;">
      <button class="admin-tab ${state.adminTab === 'all' ? 'active' : ''}" data-tab="all" style="padding:8px 20px; border-radius:50px; border:1px solid #CBD5E1; background:${state.adminTab === 'all' ? '#0891B2' : 'white'}; color:${state.adminTab === 'all' ? 'white' : '#334155'}; cursor:pointer; font-weight:bold;">الكل (${allUsers.length})</button>
      <button class="admin-tab ${state.adminTab === 'teachers' ? 'active' : ''}" data-tab="teachers" style="padding:8px 20px; border-radius:50px; border:1px solid #CBD5E1; background:${state.adminTab === 'teachers' ? '#0891B2' : 'white'}; color:${state.adminTab === 'teachers' ? 'white' : '#334155'}; cursor:pointer; font-weight:bold;">المعلمون (${teachers.length})</button>
      <button class="admin-tab ${state.adminTab === 'students' ? 'active' : ''}" data-tab="students" style="padding:8px 20px; border-radius:50px; border:1px solid #CBD5E1; background:${state.adminTab === 'students' ? '#0891B2' : 'white'}; color:${state.adminTab === 'students' ? 'white' : '#334155'}; cursor:pointer; font-weight:bold;">الطلاب (${students.length})</button>
      <button class="admin-tab ${state.adminTab === 'schools' ? 'active' : ''}" data-tab="schools" style="padding:8px 20px; border-radius:50px; border:1px solid #CBD5E1; background:${state.adminTab === 'schools' ? '#0891B2' : 'white'}; color:${state.adminTab === 'schools' ? 'white' : '#334155'}; cursor:pointer; font-weight:bold;">🏫 المدارس</button>
    </div>
    <input type="text" id="adminSearchInput" placeholder="🔍 ابحث بالاسم أو البريد..." value="${state.adminSearch}" style="width:100%; padding:10px 15px; border-radius:50px; border:1px solid #CBD5E1; font-family:'Tajawal'; margin-bottom:15px; display:${state.adminTab === 'schools' ? 'none' : 'block'};">
    <div id="adminListContainer"></div>
  `;
  app.appendChild(controlsCard);

  controlsCard.querySelectorAll('.admin-tab').forEach(tab => {
    tab.onclick = () => { state.adminTab = tab.dataset.tab; render(); };
  });

  const searchInput = controlsCard.querySelector('#adminSearchInput');
  let searchTimer;
  searchInput.oninput = (e) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { state.adminSearch = e.target.value; render(); }, 400); };

  const listContainer = controlsCard.querySelector('#adminListContainer');

  // ✅ تبويب المدارس
  if (state.adminTab === 'schools') {
    const schoolsMap = {};
    teachers.forEach(t => {
      if (t.schoolName && t.schoolName.trim() !== '') {
        if (!schoolsMap[t.schoolName]) schoolsMap[t.schoolName] = [];
        schoolsMap[t.schoolName].push(t);
      }
    });

    const schoolNames = Object.keys(schoolsMap);
    if (schoolNames.length === 0) {
      listContainer.innerHTML = '<p class="muted" style="text-align:center; padding:20px;">لا توجد مدارس مسجلة حالياً (يجب أن يضيف المعلمون أسماء مدارسهم في ملفاتهم الشخصية).</p>';
    } else {
      listContainer.innerHTML = '';
      schoolNames.forEach(schoolName => {
        const schoolTeachers = schoolsMap[schoolName];
        const manager = schoolTeachers.find(t => t.managedSchool === schoolName);
        const managerName = manager ? manager.fullName : 'لم يعين مدير';

        const row = document.createElement('div');
        row.style.cssText = 'padding:15px; border:1px solid #E2E8F0; border-radius:12px; margin-bottom:10px; background:#F8FAFC; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;';
        row.innerHTML = `
          <div>
            <strong style="font-size:16px; color:#0F766E;">🏫 ${schoolName}</strong>
            <div style="font-size:13px; color:#64748B; margin-top:4px;">عدد المعلمين: ${schoolTeachers.length} | المدير: ${managerName}</div>
          </div>
          <button class="btn btn-danger btn-sm delete-school-btn" data-school="${schoolName}" style="border-radius:50px;">🗑️ حذف المدرسة (إلغاء ربط المعلمين)</button>
        `;
        listContainer.appendChild(row);
      });

      listContainer.querySelectorAll('.delete-school-btn').forEach(btn => {
        btn.onclick = async () => {
          const schoolName = btn.dataset.school;
          if (!confirm(`⚠️ هل أنت متأكد من حذف مدرسة "${schoolName}"؟\n\nسيتم إزالة اسم المدرسة من جميع المعلمين المرتبطين بها (لن يتم حذف حساباتهم).`)) return;
          btn.disabled = true;
          btn.textContent = '⏳ جاري الحذف...';
          try {
            const schoolTeachers = schoolsMap[schoolName];
            for (const t of schoolTeachers) {
              await updateDoc(doc(db, "users", t.id), { schoolName: '', schoolNameNormalized: '', managedSchool: null, managedSchoolNormalized: null });
            }
            showToast('✅ تم حذف المدرسة وإلغاء ربط المعلمين');
            render();
          } catch (e) {
            showToast('❌ فشل الحذف: ' + e.message);
            btn.disabled = false;
            btn.textContent = '🗑️ حذف المدرسة';
          }
        };
      });
    }
    return;
  }

  // تبويبات المستخدمين
  let filtered = allUsers;
  if (state.adminTab === 'teachers') filtered = teachers;
  else if (state.adminTab === 'students') filtered = students;
  else if (state.adminTab === 'admins') filtered = admins;

  if (state.adminSearch) {
    const q = state.adminSearch.toLowerCase();
    filtered = filtered.filter(u => (u.fullName || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q));
  }

  if (filtered.length === 0) { listContainer.innerHTML = '<p class="muted" style="text-align:center; padding:20px;">لا توجد نتائج.</p>'; return; }

  filtered.forEach(u => {
    const isPending = u.role === 'teacher' && (u.isApproved === false || u.status === 'pending');
    const roleBadge = u.role === 'admin' ? '<span class="badge" style="background:#FEF3C7; color:#92400E;">👑 مدير عام</span>' : u.role === 'teacher' ? '<span class="badge" style="background:#DBEAFE; color:#1E40AF;">👨‍🏫 معلم</span>' : '<span class="badge" style="background:#D1FAE5; color:#065F46;">🧒 طالب</span>';
    
    const isSelf = u.id === state.user.uid;
    const isMainAdmin = u.id === state.user.uid && state.user.email === 'manarat.alnutq@gmail.com';
    
    let hasData = false, protectedBadge = '';
    
    if (u.role === 'teacher') {
      if (teacherSessionsCount[u.id] > 0) { hasData = true; protectedBadge = `<span class="badge" style="background:#F59E0B; color:white;">🛡️ محمي (${teacherSessionsCount[u.id]} جلسة)</span>`; }
    } else if (u.role === 'student') {
      if (studentSessionsCount[u.id] > 0 || (u.diagnostic && Object.keys(u.diagnostic).length > 0)) { hasData = true; protectedBadge = `<span class="badge" style="background:#10B981; color:white;">🛡️ طالب نشط</span>`; }
    }

    const canDelete = !isMainAdmin && !isSelf && !hasData;

    const row = document.createElement('div');
    row.style.cssText = `padding:12px; border:${hasData || isSelf ? '2px solid #10B981' : '1px solid #E2E8F0'}; border-radius:12px; margin-bottom:10px; background:${hasData || isSelf ? '#F0FDF4' : 'white'}; display:flex; flex-direction:column; gap:8px;`;
    
    let actionButtons = '';
    if (u.role === 'teacher') {
      const schoolAdminBtn = u.managedSchool 
        ? `<span class="badge" style="background:#0891B2; color:white;">🏫 يدير: ${u.managedSchool}</span>
           <button class="btn btn-sm btn-danger remove-school-admin" data-id="${u.id}" style="border-radius:50px; padding:4px 12px;">إلغاء الإدارة</button>`
        : `<button class="btn btn-sm btn-warning appoint-school-admin" data-id="${u.id}" data-name="${u.fullName}" style="border-radius:50px; padding:4px 12px; color:#333;">👑 تعيين كمدير مدرسة</button>`;

      actionButtons = `
        ${schoolAdminBtn}
        <button class="btn btn-sm btn-primary view-teacher-sessions" data-id="${u.id}" style="border-radius:50px; padding:4px 12px;">📅 جلساته</button>
        <button class="btn btn-sm btn-success view-teacher-achv" data-id="${u.id}" style="border-radius:50px; padding:4px 12px;">🏆 إنجازه</button>
      `;
    } else if (u.role === 'student') {
      actionButtons = `
        <button class="btn btn-sm btn-primary view-sess-btn" data-id="${u.id}" style="border-radius:50px; padding:4px 12px;">📅 جلساته</button>
        <button class="btn btn-sm btn-success view-achv-btn" data-id="${u.id}" style="border-radius:50px; padding:4px 12px;">🏆 إنجازه</button>
      `;
    }

    row.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; width:100%; flex-wrap:wrap; gap:10px;">
        <div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <strong style="font-size:16px;">${u.fullName || 'بدون اسم'}</strong>
            ${roleBadge} ${protectedBadge}
          </div>
          <div style="font-size:12px; color:#64748B; margin-top:4px;">📧 ${u.email || 'بريد خاص (يظهر في صفحة الاعتماد)'}</div>
          ${u.schoolName ? `<div style="font-size:12px; color:#0F766E;">🏫 ${u.schoolName}</div>` : ''}
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          ${isPending ? `<button class="btn btn-success btn-sm approve-btn" data-id="${u.id}" style="border-radius:50px;">✅ اعتماد</button>` : ''}
          ${actionButtons}
          ${canDelete ? `<button class="btn btn-danger btn-sm delete-btn" data-id="${u.id}" data-role="${u.role}" data-name="${u.fullName || u.email}" style="border-radius:50px;">🗑️ حذف</button>` : ''}
        </div>
      </div>
    `;
    listContainer.appendChild(row);
  });

  // ربط الأزرار
  listContainer.querySelectorAll('.approve-btn').forEach(btn => {
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = '⏳';
      try { await updateDoc(doc(db, "users", btn.dataset.id), { isApproved: true, status: 'approved' }); showToast('✅ تم الاعتماد'); render(); } catch (e) { showToast('❌ ' + e.message); btn.disabled = false; btn.textContent = '✅ اعتماد'; }
    };
  });

  listContainer.querySelectorAll('.appoint-school-admin').forEach(btn => {
    btn.onclick = async () => {
      const school = prompt(`أدخل اسم المدرسة التي سيديرها المعلم (${btn.dataset.name}):\n(مثال: مدرسة النور الابتدائية)`);
      if (!school || school.trim() === '') return;
      btn.disabled = true; btn.textContent = '⏳';
      try {
        await updateDoc(doc(db, "users", btn.dataset.id), { managedSchool: school.trim(), managedSchoolNormalized: normalizeSchoolName(school), schoolName: school.trim(), schoolNameNormalized: normalizeSchoolName(school) });
        showToast(`✅ تم تعيينه مديراً لـ: ${school.trim()}`);
        render();
      } catch (e) { showToast('❌ ' + e.message); btn.disabled = false; btn.textContent = '👑 تعيين كمدير مدرسة'; }
    };
  });

  listContainer.querySelectorAll('.remove-school-admin').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('هل أنت متأكد من إلغاء صلاحية إدارة المدرسة لهذا المعلم؟')) return;
      btn.disabled = true; btn.textContent = '⏳';
      try {
        await updateDoc(doc(db, "users", btn.dataset.id), { managedSchool: null, managedSchoolNormalized: null });
        showToast('✅ تم إلغاء صلاحية الإدارة');
        render();
      } catch (e) { showToast('❌ ' + e.message); btn.disabled = false; btn.textContent = 'إلغاء الإدارة'; }
    };
  });

  listContainer.querySelectorAll('.view-teacher-sessions').forEach(btn => { btn.onclick = () => { state.view = 'sessions-log'; state.targetTeacherId = btn.dataset.id; state.targetTeacherAliasIds = []; render(); }; });
  listContainer.querySelectorAll('.view-teacher-achv').forEach(btn => { btn.onclick = () => { state.view = 'teacher-achievement'; state.targetTeacherId = btn.dataset.id; state.targetTeacherAliasIds = []; render(); }; });
  listContainer.querySelectorAll('.view-sess-btn').forEach(btn => { btn.onclick = () => { state.currentStudent = allUsers.find(u => u.id === btn.dataset.id); state.view = 'speech-sessions'; render(); }; });
  listContainer.querySelectorAll('.view-achv-btn').forEach(btn => { btn.onclick = () => { state.currentStudent = allUsers.find(u => u.id === btn.dataset.id); state.view = 'achievement'; render(); }; });

  listContainer.querySelectorAll('.delete-btn').forEach(btn => {
    btn.onclick = async () => {
      const userId = btn.dataset.id;
      const role = btn.dataset.role;
      const name = btn.dataset.name;
      
      if (!confirm(`⚠️ تحذير: هل أنت متأكد من حذف "${name}"؟\n\n❌ لا يمكن التراجع!`)) return;
      
      btn.disabled = true; btn.textContent = '⏳ جاري الحذف...';
      
      try {
        if (role === 'student') {
          const sessionsQuery = query(collection(db, "sessions"), where("studentId", "==", userId));
          const sessionsSnap = await getDocs(sessionsQuery);
          for (const sessionDoc of sessionsSnap.docs) { await deleteDoc(doc(db, "sessions", sessionDoc.id)); }
          const iepRef = doc(db, "iep", userId);
          const iepSnap = await getDoc(iepRef);
          if (iepSnap.exists()) await deleteDoc(iepRef);

        } else if (role === 'teacher' || role === 'admin') {
          const studentsQuery = query(collection(db, "users"), where("teacherId", "==", userId));
          const studentsSnap = await getDocs(studentsQuery);
          for (const studentDoc of studentsSnap.docs) { await updateDoc(doc(db, "users", studentDoc.id), { teacherId: null }); }
          
          const sessionsQuery = query(collection(db, "sessions"), where("teacherId", "==", userId));
          const sessionsSnap = await getDocs(sessionsQuery);
          for (const sessionDoc of sessionsSnap.docs) { await deleteDoc(doc(db, "sessions", sessionDoc.id)); }
          
          const filesQuery = query(collection(db, "teacher_files"), where("teacherId", "==", userId));
          const filesSnap = await getDocs(filesQuery);
          for (const fileDoc of filesSnap.docs) { await deleteDoc(doc(db, "teacher_files", fileDoc.id)); }
        }

        await deleteDoc(doc(db, "users", userId));
        showToast(`✅ تم الحذف بنجاح`);
        render();
      } catch (e) {
        console.error('فشل الحذف:', e);
        showToast('❌ فشل الحذف: ' + e.message);
        btn.disabled = false;
        btn.textContent = '🗑️ حذف';
      }
    };
  });
}
/* ─── [END SEC-61] ─── */


/* ─── [SEC-62] لوحة تحكم مدير المدرسة — School Admin Dashboard (v10: إخفاء الأدمن) ─── */
async function renderSchoolDashboard(app) {
  if (!state.managedSchool) { 
    showToast('⚠️ غير مصرح لك بدخول لوحة المدرسة'); 
    state.view = 'home'; 
    return render(); 
  }

  renderTopbar(app, `🏫 إدارة ${state.managedSchool}`, 'لوحة مدير المدرسة', null);

  // جلب مقيد بمدرسة المدير فقط، توافقًا مع قواعد Firestore المنشورة:
  // لا جلب لكل المستخدمين؛ معلمو المدرسة باستعلام الصيغة الموحدة
  // schoolNameNormalized، فاختلاف كتابة اسم المدرسة (همزة/تاء مربوطة)
  // لا يُخفي المعلم، ثم طلابهم بمعلمهم وطلاب المدرسة المسجلون باسمها.
  let schoolTeachers = [];
  let schoolStudents = [];
  try {
    const byId = new Map();
    const addUser = d => { if (!byId.has(d.id)) byId.set(d.id, { id: d.id, ...d.data() }); };

    const managedNorm = normalizeSchoolName(state.managedSchool);
    // كل استعلام معزول: القواعد الحيّة المنشورة لا تعرف
    // schoolNameNormalized بعد، فاستعلام الصيغة الموحدة قد يُرفض
    // كله؛ لا يجوز أن يُسقط رفضه استعلام الاسم التام المطابق.
    const safeDocs = async q => {
      try { return await getDocs(q); }
      catch (e) { console.warn('school dashboard query skipped:', e && e.message); return null; }
    };
    // الاسم التام أولًا: يطابق القواعد المنشورة والمعلمين القدامى
    // بلا مدينة أو صيغة موحدة، ما دام الاسم مطابقًا.
    const teachersExactSnap = await safeDocs(query(collection(db, "users"),
      where("role", "==", "teacher"), where("schoolName", "==", state.managedSchool)));
    if (teachersExactSnap) teachersExactSnap.forEach(addUser);
    const teachersSnap = await safeDocs(query(collection(db, "users"),
      where("role", "==", "teacher"), where("schoolNameNormalized", "==", managedNorm)));
    if (teachersSnap) teachersSnap.forEach(addUser);

    // حساب المدير نفسه دائمًا ظاهر ولو اختلف اسم مدرسته في ملفه
    const selfDoc = await getDoc(doc(db, "users", state.user.uid));
    if (selfDoc.exists()) addUser(selfDoc);

    // مدير المدرسة يرى مدرسته بمدينتها: يُستبعد معلم بنفس اسم المدرسة
    // في مدينة أخرى إن عُرفت مدينته ومدينة المدير، دون تغيير الاستعلام
    // ولا قواعد Firestore. غياب المدينة عند طرف قديم لا يُقصي صاحبه.
    const managerCity = (byId.get(state.user.uid) || {}).schoolCity || state.schoolCity || '';
    const rawSchoolTeachers = [...byId.values()].filter(u =>
      (u.role === 'teacher' || u.id === state.user.uid) &&
      (u.id === state.user.uid || sameSchool(u.schoolName, u.schoolCity, state.managedSchool, managerCity)));
    // بريد المعلم يظهر لمدير مدرسته (قرار ابومعاذ): يُقرأ من المستند
    // الخاص للمعلم وحده قبل دمج المكرر، لأن البريد لم يعد في المستند
    // العام بعد إغلاق الخصوصية، والدمج يعتمد عليه. بريد الطالب/ولي
    // الأمر يبقى محميًا لا يُقرأ هنا.
    for (const u of rawSchoolTeachers) {
      if (!u.email) {
        try {
          const cSnap = await getDoc(doc(db, "users", u.id, "private", "contact"));
          if (cSnap.exists()) u.email = cSnap.data().email || '';
        } catch (e) { /* القواعد قد ترفض؛ يبقى الاسم ظاهرًا دون دمج */ }
      }
    }
    // مستندات مكررة لنفس الإيميل بمعرفات مختلفة تظهر معلمًا واحدًا،
    // مع تفضيل حساب المدير الحالي نفسه، وحفظ بقية المعرفات لجلب
    // طلابها وجلساتها وإنجازها دون حذف أي بيانات.
    const teacherByEmail = new Map();
    for (const u of rawSchoolTeachers) {
      const emailKey = typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
      const key = emailKey ? 'email:' + emailKey : 'id:' + u.id;
      const existing = teacherByEmail.get(key);
      if (!existing) {
        teacherByEmail.set(key, { ...u, aliasIds: [u.id] });
      } else {
        existing.aliasIds.push(u.id);
        if (u.id === state.user.uid && existing.id !== state.user.uid) {
          const aliasIds = existing.aliasIds;
          Object.assign(existing, u, { aliasIds });
        }
      }
    }
    schoolTeachers = [...teacherByEmail.values()];

    const studentById = new Map();
    const addStudent = d => { if (!studentById.has(d.id)) studentById.set(d.id, { id: d.id, ...d.data() }); };

    const bySchoolExactSnap = await safeDocs(query(collection(db, "users"),
      where("role", "==", "student"), where("schoolName", "==", state.managedSchool)));
    if (bySchoolExactSnap) bySchoolExactSnap.forEach(addStudent);
    const bySchoolSnap = await safeDocs(query(collection(db, "users"),
      where("role", "==", "student"), where("schoolNameNormalized", "==", managedNorm)));
    if (bySchoolSnap) bySchoolSnap.forEach(addStudent);

    // طلاب كل معلم بمعلمه: الطالب القديم بلا مدرسة على حسابه يظهر
    // ما دام مرتبطًا بمعلم من مدرسة المدير.
    for (const t of schoolTeachers) {
      for (const tid of (t.aliasIds || [t.id])) {
        const stuSnap = await safeDocs(query(collection(db, "users"),
          where("role", "==", "student"), where("teacherId", "==", tid)));
        if (stuSnap) stuSnap.forEach(addStudent);
      }
    }
    schoolStudents = [...studentById.values()].filter(st =>
      schoolTeachers.some(t => (t.aliasIds || [t.id]).includes(st.teacherId)) ||
      sameSchool(st.schoolName, st.schoolCity, state.managedSchool, managerCity));
  } catch (e) {
    app.innerHTML = `<div class="card"><p style="color:red;">⚠️ خطأ في جلب البيانات: ${e.message}</p></div>`;
    return;
  }

  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `
    <h3>👨‍🏫 معلمو المدرسة (${schoolTeachers.length})</h3>
    <div style="margin-top:10px;" id="schoolTeachersList">
      ${schoolTeachers.length === 0 ? '<p class="muted">لا يوجد معلمون مسجلون في هذه المدرسة حالياً.</p>' : ''}
      ${schoolTeachers.map(t => `
        <div style="padding:10px; border:1px solid #E2E8F0; border-radius:10px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; background:#F8FAFC;">
          <div>
            <strong>${t.fullName || 'بدون اسم'} ${t.id === state.user.uid ? '(أنت)' : ''}</strong>
            <div style="font-size:11px; color:#0F766E;">🏫 ${t.schoolName ? t.schoolName + (t.schoolCity ? ' — ' + t.schoolCity : '') : 'لم يسجل مدرسة'}</div>
            ${t.email ? `<div style="font-size:12px; color:#64748B;" dir="ltr">📧 ${t.email}</div>` : ''}
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${(t.id === state.user.uid && !(t.aliasIds || []).some(id => id !== state.user.uid)) ? '' : `<button class="btn btn-sm btn-primary view-teacher-sessions" data-id="${t.id}" data-alias-ids="${(t.aliasIds || [t.id]).join(',')}" data-name="${t.fullName}" style="border-radius:50px; padding:4px 12px;">📅 جلساته</button>
            <button class="btn btn-sm btn-success view-teacher-achv" data-id="${t.id}" data-alias-ids="${(t.aliasIds || [t.id]).join(',')}" data-name="${t.fullName}" style="border-radius:50px; padding:4px 12px;">🏆 إنجازه</button>`}
            <span class="badge" style="background:${t.id === state.user.uid ? '#10B981' : '#DBEAFE'}; color:${t.id === state.user.uid ? 'white' : '#1E40AF'}; display:flex; align-items:center;">
              ${t.id === state.user.uid ? '👑 مدير المدرسة' : '👨‍🏫 معلم'}
            </span>
          </div>
        </div>
      `).join('')}
    </div>
  `;
  app.appendChild(card);

  const stuCard = document.createElement('div');
  stuCard.className = 'card';
  stuCard.innerHTML = `
    <h3>🧒 طلاب المدرسة (${schoolStudents.length})</h3>
    <div style="margin-top:10px;" id="schoolStudentsList">
      ${schoolStudents.length === 0 ? '<p class="muted">لا يوجد طلاب مسجلون تحت إشراف معلمي هذه المدرسة.</p>' : ''}
      ${schoolStudents.map(s => {
        const teacher = schoolTeachers.find(t => (t.aliasIds || [t.id]).includes(s.teacherId));
        const teacherName = teacher ? teacher.fullName : 'غير معروف';
        
        return `
        <div style="padding:10px; border:1px solid #E2E8F0; border-radius:10px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; background:#F8FAFC;">
          <div>
            <strong>${s.fullName || 'بدون اسم'}</strong>
            <div style="font-size:12px; color:#64748B;">المعلم المشرف: ${teacherName}</div>
            ${s.schoolName ? `<div style="font-size:11px; color:#0F766E;">🏫 ${s.schoolName}${s.schoolCity ? ' — ' + s.schoolCity : ''}</div>` : ''}
          </div>
          <div style="display:flex; gap:6px;">
            ${s.teacherId === state.user.uid ? '' : `<button class="btn btn-sm btn-primary view-schol-stu-sess" data-id="${s.id}" style="border-radius:50px; padding:4px 12px;">📅 جلساته</button>
            <button class="btn btn-sm btn-success view-schol-stu-achv" data-id="${s.id}" style="border-radius:50px; padding:4px 12px;">🏆 إنجازه</button>`}
          </div>
        </div>
      `}).join('')}
    </div>
  `;
  app.appendChild(stuCard);

  // ربط أزرار المعلمين
  card.querySelectorAll('.view-teacher-sessions').forEach(btn => {
    btn.onclick = () => {
      state.targetTeacherId = btn.dataset.id;
      state.targetTeacherAliasIds = (btn.dataset.aliasIds || btn.dataset.id).split(',').filter(Boolean);
      state.targetTeacherName = btn.dataset.name;
      state.schoolOversight = true;
      state.view = 'sessions-log';
      render();
    };
  });
  
  card.querySelectorAll('.view-teacher-achv').forEach(btn => {
    btn.onclick = () => {
      state.targetTeacherId = btn.dataset.id;
      state.targetTeacherAliasIds = (btn.dataset.aliasIds || btn.dataset.id).split(',').filter(Boolean);
      state.targetTeacherName = btn.dataset.name;
      state.schoolOversight = true;
      state.view = 'teacher-achievement';
      render();
    };
  });

  // ربط أزرار الطلاب
  stuCard.querySelectorAll('.view-schol-stu-sess').forEach(btn => { 
    btn.onclick = () => { 
      state.currentStudent = schoolStudents.find(u => u.id === btn.dataset.id); 
      state.schoolOversight = true;
      state.view = 'speech-sessions'; 
      render(); 
    }; 
  });
  
  stuCard.querySelectorAll('.view-schol-stu-achv').forEach(btn => { 
    btn.onclick = () => { 
      state.currentStudent = schoolStudents.find(u => u.id === btn.dataset.id); 
      state.schoolOversight = true;
      state.view = 'achievement'; 
      render(); 
    }; 
  });
}
window.evaluateWord = async function(word, status) {
  const sess = state.currentSession;
  if (!sess || !sess.id) return;
  try {
    const currentEval = sess.wordsEvaluation || {};
    currentEval[word] = status;
    
    await updateDoc(doc(db, "sessions", sess.id), {
      wordsEvaluation: currentEval
    });
    
    state.currentSession.wordsEvaluation = currentEval;
    render();
    showToast(status === 'correct' ? '✅ تم تسجيل الإجابة الصحيحة' : '❌ تم تسجيل الإجابة الخاطئة');
  } catch (e) {
    console.error(e);
    showToast('❌ خطأ في الحفظ');
  }
};
/* ─── [END SEC-62] ─── */

/* ─── [SEC-60] تشغيل التطبيق — Start App ─── */
initApp();
/* ─── [END SEC-60] ─── */


/* ═══════════════════════════════════════════════════════════
   نهاية الجزء 6/6 — نهاية app.js v2.0
   ═══════════════════════════════════════════════════════════ */
