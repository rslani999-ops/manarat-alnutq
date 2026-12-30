/* أدوات مطابقة أسماء المدارس — منارة النطق
   المطابقة موحّدة للعرض والتصفية في الواجهة فقط؛
   قواعد Firestore المنشورة تطابق الاسم نصيًا تمامًا،
   لذا يُحفظ الاسم المعروض كما كُتب/اختير دون تغيير. */

export function cleanSchoolName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

export function normalizeSchoolName(name) {
  return cleanSchoolName(name)
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .toLowerCase();
}

export function sameSchoolName(a, b) {
  const na = normalizeSchoolName(a);
  const nb = normalizeSchoolName(b);
  return na !== '' && na === nb;
}

/* قائمة مدارس موحدة بلا تكرار من بيانات معلمين،
   مع إبقاء أول صيغة معروضة لكل مدرسة. */
export function uniqueSchoolNames(users) {
  const seen = new Map();
  (users || []).forEach(u => {
    const display = cleanSchoolName(u && u.schoolName);
    if (!display) return;
    const key = normalizeSchoolName(display);
    if (!seen.has(key)) seen.set(key, display);
  });
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'ar'));
}

/* الطلاب المتاحون للإضافة لمعلم:
   - مدير المنصة يرى الكل.
   - المعلم يرى فقط من تطابق مدرستهم مدرسته بالمطابقة الموحدة.
   - معلم قديم بلا مدرسة يرى فقط الطلاب القدامى بلا مدرسة،
     حتى لا تظهر له طلاب مدارس أخرى.
   الطلاب المرتبطون بمعلم أصلًا لا يمرون هنا ولا يتأثر ارتباطهم. */
export function filterFreeStudentsForTeacher(students, teacherSchoolName, isAdmin) {
  const list = students || [];
  if (isAdmin) return list.slice();
  const teacherKey = normalizeSchoolName(teacherSchoolName);
  return list.filter(st => normalizeSchoolName(st && st.schoolName) === teacherKey);
}
