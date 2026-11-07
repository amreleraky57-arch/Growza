# تشغيل GROWZA على Vercel

إعدادات المستودع: Root Directory هو جذر المشروع، Node 24، Framework Other. ملف vercel.json يحدد أمر البناء ومجلد public ومسارات API تلقائيًا. لا تغيّر الجذر إلى dist.

## Supabase
1. افتح SQL Editor في مشروعك وشغّل migrations/001-growza.sql مرة واحدة ثم migrations/002-payments.sql. يستخدم مخطط growza_private منفصلًا عن متجري، ولا يحذف بيانات قائمة.
2. افتح Connect واختر Transaction pooler ثم انسخ اتصال PostgreSQL مع كلمة مرور الدور growza_app المخصص للخادم؛ راجع docs/PAYLINK.md لإنشائه وعزل الصلاحيات. أضف sslmode=verify-full إلى خيارات الرابط. لا تستخدم المفتاح العام بدل اتصال PostgreSQL.
3. في Vercel > growza > Settings > Environment Variables أضف DATABASE_URL كقيمة Sensitive لبيئة Production فقط.
4. أنشئ مفتاحًا عشوائيًا قويًا لا يقل عن 32 حرفًا واحفظه في مدير كلمات المرور. ضعه كمتغير Sensitive باسم GROWZA_ADMIN_TOKEN. يستخدم للدخول في /admin؛ لا تضعه في الكود أو المحادثة.
5. أضف GROWZA_ALLOWED_HOSTS بالقيمة www.growza.digital,growza.digital,growza-sigma.vercel.app . أضف فقط أسماء نطاقات تتحكم فيها.
6. إذا احتاج اتصال Supabase شهادة CA، انسخ شهادة الجذر من Connect إلى GROWZA_DATABASE_CA؛ التحقق من TLS يبقى مفعلًا.
7. Redeploy ثم افحص /api/v1/health، وأرسل طلب اختبار من النموذج، وافتح /admin بالمفتاح وتأكد من وجوده. لا تستخدم بيانات شخصية في الاختبار.

بدون هذه الإعدادات تعرض الواجهة بشكل طبيعي، لكن API يرد 503 ولا يدّعي حفظ الطلب. الدفع معطّل افتراضيًا ويحتاج إعداد docs/PAYLINK.md؛ لا يوجد ربط ERP مفعل. لا تُشارك قاعدة Production مع Preview؛ جهّز إعدادات وقاعدة مستقلة له. فعّل نسخ Supabase الاحتياطية وراجع الاحتفاظ بالبيانات وسياسات الشركة قبل استقبال العملاء.

تغيير main يبدأ نشر Vercel المرتبط تلقائيًا. لا تضع الأسرار أو بيانات SQLite المحلية في Git. الاختبارات تستعمل بيانات اصطناعية ومحرك PostgreSQL محلي، ولا تثبت اتصال Supabase الحقيقي.
