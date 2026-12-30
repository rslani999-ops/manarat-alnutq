/* أدوات مطابقة أسماء المدارس والمدن — منارة النطق
   اسم المدرسة كتابة حرة، والمدينة بجانبه حتى لا تلتبس
   المدارس المتشابهة الاسم في مدن مختلفة.
   المطابقة موحّدة للعرض والتصفية في الواجهة فقط؛
   قواعد Firestore المنشورة تطابق اسم المدرسة نصيًا تمامًا،
   لذا يُحفظ الاسمان المعروضان كما كُتبا دون تغيير. */

export function cleanSchoolName(name) {
  return String(name || '').trim().replace(/\s+/g, ' ');
}

export const cleanCityName = cleanSchoolName;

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

export const normalizeCityName = normalizeSchoolName;

export function sameSchoolName(a, b) {
  const na = normalizeSchoolName(a);
  const nb = normalizeSchoolName(b);
  return na !== '' && na === nb;
}

/* مطابقة مدرسة ومدينة معًا بالمطابقة الموحدة:
   - اسم المدرسة يجب أن يتطابق دائمًا.
   - إن وُجدت المدينة عند الطرفين وجب تطابقها، فلا تختلط
     مدرستان بنفس الاسم في مدينتين مختلفتين.
   - حساب قديم بلا مدينة (قبل إضافة الحقل) يُطابَق بالاسم فقط
     حتى لا ينكسر ولا يختفي طلابه؛ هذا تساهل انتقالي موثق،
     ويزول أثره متى مُلئت المدينة في الملف الشخصي فتصبح
     المطابقة صارمة بالمدرسة والمدينة معًا. */
export function sameSchool(aName, aCity, bName, bCity) {
  if (!sameSchoolName(aName, bName)) return false;
  const ca = normalizeCityName(aCity);
  const cb = normalizeCityName(bCity);
  if (ca && cb) return ca === cb;
  return true;
}

/* قائمة مدارس موحدة بلا تكرار من بيانات معلمين،
   مع إبقاء أول صيغة معروضة لكل مدرسة ومدينة. */
export function uniqueSchoolNames(users) {
  const seen = new Map();
  (users || []).forEach(u => {
    const display = cleanSchoolName(u && u.schoolName);
    if (!display) return;
    const city = cleanCityName(u && u.schoolCity);
    const key = normalizeSchoolName(display) + '|' + normalizeCityName(city);
    if (!seen.has(key)) seen.set(key, city ? `${display} — ${city}` : display);
  });
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'ar'));
}

/* الطلاب المتاحون للإضافة لمعلم:
   - مدير المنصة يرى الكل.
   - المعلم يرى فقط من تطابق مدرستهم ومدينتهم مدرسته ومدينته
     بالمطابقة الموحدة، فطلاب مدرسة بنفس الاسم في مدينة أخرى
     لا يظهرون له.
   - معلم قديم بلا مدرسة يرى فقط الطلاب القدامى بلا مدرسة،
     حتى لا تظهر له طلاب مدارس أخرى.
   - غياب المدينة عند طرف قديم يُطابَق بالاسم فقط (انظر sameSchool).
   الطلاب المرتبطون بمعلم أصلًا لا يمرون هنا ولا يتأثر ارتباطهم. */
export function filterFreeStudentsForTeacher(students, teacherSchoolName, isAdmin, teacherSchoolCity) {
  const list = students || [];
  if (isAdmin) return list.slice();
  const teacherKey = normalizeSchoolName(teacherSchoolName);
  if (!teacherKey) {
    return list.filter(st => normalizeSchoolName(st && st.schoolName) === '');
  }
  return list.filter(st => sameSchool(st && st.schoolName, st && st.schoolCity, teacherSchoolName, teacherSchoolCity));
}
