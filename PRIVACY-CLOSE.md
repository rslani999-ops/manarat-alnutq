# إغلاق ملف الخصوصية — خطة النشر والقواعد (معاينة، لا تُنشر إلا بإذن ابومعاذ)

التاريخ: 2027-01-01. الفرع: `privacy-close-preview` مبني على `hide-student-email-preview` (PR #37).

## ما أُغلق في هذه المعاينة

1. **بيانات التواصل خاصة**: التسجيل الجديد لا يكتب `email`/`parentEmail`/`parentPhone`
   في مستند `users` العام، بل في `users/{uid}/private/contact` الذي لا يقرأه
   إلا صاحب الحساب والمدير العام (قاعدة جديدة أدناه). ملف الطالب يقرأ/يعدّل
   بيانات ولي الأمر من المستند الخاص. عند دخول أي حساب قديم يرحّل التطبيق
   بياناته ذاتيًا: ينسخها للخاص أولًا ثم يحذفها من العام.
2. **إرسال البريد خادميًا**: `api/homework-email` و`api/notify-email` يقرآن
   البريد من المستند الخاص بحساب خدمة Firebase، ولا يقبلان عنوان بريد من
   الواجهة. بلا مفتاح الخدمة يعمل احتياط انتقالي بتوكن المعلم (للحسابات
   القديمة فقط) ويُحذف بعد تفعيل المفتاح والترحيل.
3. **studentEmail** أُزيل من حفظ الجلسات الجديدة ونسخها.
4. **حارس الرسائل**: رسالة ولي الأمر ورد المعلم ونص التقييم تُرفض في الواجهة
   إن حوت جوالًا أو بريدًا أو رابطًا، وعند المحاولة الثانية يُكتب تنبيه في
   `admin_alerts` للمدير العام. القواعد ترفضها أيضًا خادميًا (دفاع مزدوج).
5. **قفل الرسائل**: القواعد لا تسمح بتعديل رسالة بعد إرسالها إلا رد المعلم
   مرة واحدة (حقول `reply/status/repliedAt` فقط)، والحذف للمدير العام فقط.
6. **ميثاق السلوك**: في التسجيل (نص الموافقة) وعند أول رسالة ولي أمر
   (مربع موافقة إلزامي).
7. **مدير المدرسة** يرى بريد معلمي مدرسته (قرار ابومعاذ 2027-01-01:
   بريد المعلم للتواصل الرسمي، لا بيانات قاصر) من المستند الخاص للمعلم
   وحده بقاعدة مشروطة بدور المعلم ومدرسة المدير؛ بريد الطالب وولي الأمر
   يبقى محميًا لا يقرأه مدير ولا معلم. المدير العام يرى بريد المعلم في
   صفحة الاعتماد من المستند الخاص.
8. **رسائل أولياء الأمور** في لوحة المعلم إشعار مضغوط بعدد الرسائل
   الجديدة، يضغطه المعلم فيفتح الرسائل وخانات الرد؛ وبلا رسائل جديدة
   يظهر بهدوء.

## ما يحتاجه ابومعاذ بيده (خطوتان فقط)

1. **مفتاح حساب الخدمة**: Firebase Console ← إعدادات المشروع ← حسابات
   الخدمة ← إنشاء مفتاح خاص جديد (ملف JSON). ثم Vercel ← مشروع
   manarat-alnutq ← Settings ← Environment Variables: متغير
   `FIREBASE_SERVICE_ACCOUNT_JSON` قيمته محتوى الملف كاملًا، للإنتاج
   والمعاينة. لا يُرسل المفتاح في المحادثة أبدًا. مجاني ضمن حصة Spark.
2. **لصق القواعد** أدناه في Firebase Console ← Firestore ← Rules ونشرها،
   في الترتيب الآمن التالي.

## ترتيب النشر الآمن (حتى لا تنكسر ميزة)

1. لصق القواعد الجديدة أدناه ونشرها أولًا: تفتح المجموعة الفرعية الخاصة
   ولا تكسر الكود الحالي (سماح انتقالي بحقول التواصل في الإنشاء).
2. نشر كود المعاينة على الموقع الحي (دمج PR بإذن ابومعاذ).
3. وضع مفتاح حساب الخدمة في Vercel وإعادة النشر، ثم اختبار إرسال تمارين
   لطالب تجريبي.
4. ترحيل الحسابات القائمة: تلقائيًا عند دخول كل صاحب حساب، أو دفعة واحدة
   بسكربت `scripts/migrate-private-contact.mjs` (معاينة أولًا ثم `--apply`)
   بعد نسخة احتياطية JSON من لوحة الإدارة.
5. بعد اكتمال الترحيل: حذف الاحتياط الانتقالي بتوكن المعلم من
   `api/homework-email.js`، وإضافة منع حقول التواصل في قاعدة إنشاء
   `users` (ثلاثة أسطر `!('email' in request.resource.data)` وأختيها)
   ولصق القواعد مرة ثانية.

## ما بقي ولماذا (قرارات لابومعاذ)

- **حذف بيانات الطالب بعد سنة/سحب الموافقة**: لم يُنفذ؛ يحتاج قرار مدة
  الاحتفاظ وآلية طلب الحذف (خياران: حذف تلقائي بعد عام دراسي، أو عند طلب
  ولي الأمر فقط). التوصية: عند الطلب + أرشفة بعد عامين.
- **بريد وزاري للمعلمين**: مؤجل حتى تأكيد الوزارة كما هو مقرر.
- **تنبيه الإدارة**: يُكتب في `admin_alerts` لكن لا واجهة عرض له بعد في
  لوحة الإدارة؛ يُعرض لاحقًا أو يُفحص من Firebase Console.
- **studentEmail في الجلسات القديمة**: باقٍ في مستندات سابقة؛ حذفه دفعة
  واحدة بسكربت مشابه إن أراد ابومعاذ (لا حذف دون إذنه).

## قواعد Firestore الكاملة الجاهزة للصق

مبنية على القواعد الحية الحالية (بعد إصلاح `request.resource.data`).
التغييرات: قاعدة `private/contact`، منع حقول التواصل في `users` إنشاءً
وتعديلًا، حارس محتوى وقفل تعديل في `parent_messages`، مجموعة `admin_alerts`.

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() { return request.auth != null; }

    function isAdmin() {
      return isSignedIn() && request.auth.token.email == 'manarat.alnutq@gmail.com';
    }

    function getUser(uid) {
      return get(/databases/$(database)/documents/users/$(uid)).data;
    }

    function isTeacher() {
      return isSignedIn() && exists(/databases/$(database)/documents/users/$(request.auth.uid)) && getUser(request.auth.uid).role == 'teacher' && (!('status' in getUser(request.auth.uid)) || getUser(request.auth.uid).status == 'approved');
    }

    function normalizeSchool(name) {
      return name is string
        ? name.trim()
            .replace('\\s+', ' ')
            .replace('[أإآ]', 'ا')
            .replace('ة', 'ه')
            .replace('ى', 'ي')
            .replace('ؤ', 'و')
            .replace('ئ', 'ي')
            .replace('[ً-ْـ]', '')
            .lower()
        : '';
    }

    function myManagedSchool() {
      return getUser(request.auth.uid).get('managedSchool', '');
    }

    function myManagedSchoolNormalized() {
      let stored = getUser(request.auth.uid).get('managedSchoolNormalized', '');
      return stored is string && stored != '' ? stored : normalizeSchool(myManagedSchool());
    }

    function isSchoolManager() {
      return isSignedIn() && exists(/databases/$(database)/documents/users/$(request.auth.uid)) && myManagedSchool() is string && myManagedSchool() != '';
    }

    function managerOfTeacher(teacherUid) {
      return isSchoolManager() && teacherUid is string && teacherUid != ''
        && exists(/databases/$(database)/documents/users/$(teacherUid))
        && (
          getUser(teacherUid).get('schoolNameNormalized', '') == myManagedSchoolNormalized()
          || (
            getUser(teacherUid).get('schoolNameNormalized', '') == ''
            && getUser(teacherUid).get('schoolName', '') == myManagedSchool()
          )
        );
    }

    function managerCanReadUser() {
      return isSchoolManager() && (
        resource.data.get('schoolNameNormalized', '') == myManagedSchoolNormalized()
        || (
          resource.data.get('schoolNameNormalized', '') == ''
          && resource.data.get('schoolName', '') == myManagedSchool()
        )
        || managerOfTeacher(resource.data.get('teacherId', ''))
      );
    }

    function noContactInfo(text) {
      return !(text.matches('.*[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}.*')
        || text.matches('.*(https?://|www[.]).*')
        || text.matches('.*05[0-9]{8}.*')
        || text.matches('.*[0-9]{9,}.*'));
    }

    match /users/{userId} {
      allow read: if isSignedIn() && (
        request.auth.uid == userId ||
        isAdmin() ||
        managerCanReadUser() ||
        (isTeacher() && (resource.data.teacherId == request.auth.uid || resource.data.teacherId == null))
      );

      allow update: if isSignedIn() && (
        isAdmin() ||
        (request.auth.uid == userId
          && !('role' in request.resource.data.diff(resource.data).affectedKeys())
          && !('managedSchool' in request.resource.data.diff(resource.data).affectedKeys())
          && (!('managedSchoolNormalized' in request.resource.data.diff(resource.data).affectedKeys())
              || request.resource.data.get('managedSchoolNormalized', '') == normalizeSchool(resource.data.get('managedSchool', '')))
          && (!('schoolNameNormalized' in request.resource.data.diff(resource.data).affectedKeys())
              || request.resource.data.get('schoolNameNormalized', '') == normalizeSchool(request.resource.data.get('schoolName', '')))
        ) ||
        (isTeacher() && resource.data.teacherId == request.auth.uid && !('role' in request.resource.data.diff(resource.data).affectedKeys()) && !('email' in request.resource.data.diff(resource.data).affectedKeys())) ||
        (resource.data.teacherId == null && request.resource.data.teacherId == request.auth.uid)
      );

      allow create: if isSignedIn()
        && request.auth.uid == userId
        && request.resource.data.role in ['student', 'teacher']
        && request.resource.data.teacherId == null
        && !('managedSchool' in request.resource.data)
        && !('managedSchoolNormalized' in request.resource.data)
        && (!('schoolNameNormalized' in request.resource.data)
            || request.resource.data.schoolNameNormalized == normalizeSchool(request.resource.data.get('schoolName', '')))
        && (request.resource.data.role == 'student' || request.resource.data.status == 'pending');

      allow delete: if isAdmin();

      match /private/{docId} {
        allow write: if isSignedIn() && (request.auth.uid == userId || isAdmin());
        allow read: if isSignedIn() && (
          request.auth.uid == userId || isAdmin() ||
          // مدير المدرسة يقرأ بريد معلم مدرسته فقط (لا طالب/ولي أمر)
          (getUser(userId).get('role', '') == 'teacher' && managerOfTeacher(userId))
        );
      }
    }

    match /sessions/{sessionId} {
      allow read: if isSignedIn() && (
        isAdmin() ||
        managerOfTeacher(resource.data.teacherId) ||
        resource.data.teacherId == request.auth.uid ||
        resource.data.studentId == request.auth.uid ||
        (isTeacher() && exists(/databases/$(database)/documents/users/$(resource.data.studentId)) && getUser(resource.data.studentId).teacherId == request.auth.uid)
      );

      allow create: if isSignedIn() && (
        isAdmin() ||
        request.resource.data.teacherId == request.auth.uid
      );

      allow update, delete: if isSignedIn() && (
        isAdmin() ||
        resource.data.teacherId == request.auth.uid
      );
    }

    match /iep/{studentId} {
      allow read: if isSignedIn() && (
        isAdmin() ||
        managerOfTeacher(getUser(studentId).get('teacherId', '')) ||
        request.auth.uid == studentId ||
        (isTeacher() && getUser(studentId).teacherId == request.auth.uid)
      );
      allow write: if isSignedIn() && (
        isAdmin() ||
        (isTeacher() && getUser(studentId).teacherId == request.auth.uid)
      );
    }

    match /teacher_files/{fileId} {
      allow read: if isSignedIn() && (
        isAdmin() ||
        managerOfTeacher(resource.data.teacherId) ||
        resource.data.teacherId == request.auth.uid
      );
      allow create: if isSignedIn() && request.resource.data.teacherId == request.auth.uid;
      allow update, delete: if isSignedIn() && (
        isAdmin() ||
        resource.data.teacherId == request.auth.uid
      );
    }

    match /letters_data/{letter} {
      allow read: if true;
      allow write: if isAdmin() || (isTeacher() && request.resource.data.keys().hasOnly(['place', 'vowels', 'words', 'sentences']));
    }

    match /parent_messages/{messageId} {
      allow read: if isSignedIn() && (isAdmin() || resource.data.studentId == request.auth.uid || resource.data.teacherId == request.auth.uid);
      allow create: if isSignedIn() && request.resource.data.studentId == request.auth.uid && request.resource.data.message is string && request.resource.data.message.size() <= 1000 && noContactInfo(request.resource.data.message);
      allow update: if isSignedIn() && (isAdmin() || (resource.data.teacherId == request.auth.uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['reply', 'status', 'repliedAt'])
        && resource.data.get('reply', '') == ''
        && request.resource.data.reply is string && request.resource.data.reply.size() <= 1000
        && noContactInfo(request.resource.data.reply)));
      allow delete: if isAdmin();
    }

    match /admin_alerts/{alertId} {
      allow create: if isSignedIn() && request.resource.data.uid == request.auth.uid;
      allow read, update, delete: if isAdmin();
    }

    match /ai_usage/{usageId} {
      allow read, create, update: if isSignedIn() && usageId.matches(request.auth.uid + '_.*');
      allow delete: if isAdmin();
    }

    match /images_cache/{imageKey} {
      allow read: if true;
      allow create, update: if isSignedIn()
        && request.resource.data.keys().hasOnly(['word', 'imageUrl', 'createdAt'])
        && request.resource.data.word is string
        && request.resource.data.word.size() <= 50
        && request.resource.data.imageUrl is string
        && request.resource.data.imageUrl.size() < 2000
        && request.resource.data.imageUrl.matches('https://[^/]+[.]r2[.]dev/.*')
        && request.resource.data.createdAt is string;
      allow delete: if isAdmin();
    }
  }
}
```
