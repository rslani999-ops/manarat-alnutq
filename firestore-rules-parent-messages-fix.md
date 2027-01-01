# إصلاح قاعدة إنشاء رسائل أولياء الأمور (parent_messages)

## المشكلة
عند حفظ تقييم ولي الأمر (أو إرسال رسالة ولي أمر) بحساب الطالب يظهر «تعذر الحفظ»،
والكتابة إلى مجموعة `parent_messages` تُرفض بـ 403 PERMISSION_DENIED.

السبب: سطر `allow create` في القواعد المنشورة يفحص `resource.data`،
وهي بيانات المستند الموجود قبل الكتابة، ولا توجد عند الإنشاء،
فيفشل الشرط دائمًا. الصحيح فحص `request.resource.data` وهي بيانات المستند الجديد.

## التعديل المطلوب في قواعد Firestore (سطر واحد فقط)
في قسم `match /parent_messages/{messageId}` استبدل سطر الإنشاء الحالي:

```
allow create: if isSignedIn() && resource.data.studentId == request.auth.uid && resource.data.message is string && resource.data.message.size() <= 1000;
```

بهذا السطر:

```
allow create: if isSignedIn() && request.resource.data.studentId == request.auth.uid && request.resource.data.message is string && request.resource.data.message.size() <= 1000;
```

لا يتغير أي سطر آخر. بعد لصق القواعد المعدلة ونشرها من Firebase Console
يعمل حفظ تقييم التمارين المنزلية ورسائل أولياء الأمور بحساب الطالب،
ويظهر التقييم للمعلم في «رسائل أولياء الأمور».
