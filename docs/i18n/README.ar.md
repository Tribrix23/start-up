<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>قواعد بياناتك. مستوى تحكم واحد.</strong></p>
<p align="center" dir="rtl">اربط قواعد البيانات التي تستخدمها بالفعل، وطوّر باستخدام PollyDB، واجمع بياناتك وعملياتك في مساحة عمل واحدة.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>استكشف Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">التوثيق</a> ·
  <a href="../../CONTRIBUTING.md">المساهمة</a>
</p>

<p align="center"><sub>قيد التطوير · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.pt-BR.md">Português brasileiro</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <strong>العربية</strong> ·
  <a href="README.it.md">Italiano</a> ·
  <a href="README.nl.md">Nederlands</a> ·
  <a href="README.tr.md">Türkçe</a> ·
  <a href="README.pl.md">Polski</a> ·
  <a href="README.uk.md">Українська</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — الاستكشاف](../assets/data-workspace.png)

## مصادر متعددة. مساحة عمل واحدة.

يربط Pollybase قواعد PostgreSQL وMongoDB ويوفر تخزينًا مدمجًا لتطبيقك. تصفح الجداول وأدر السجلات وامنح تطبيقك وصولًا محدد الصلاحيات عبر واجهات API للعناقيد.

- **الربط.** اربط قواعد البيانات المتوافقة على RDS وNeon وSupabase وMongoDB Atlas.
- **البناء.** أنشئ أقسام PollyDB لسجلات JSON وجداول PostgreSQL ذات أنواع البيانات المحددة.
- **الاستكشاف.** تصفح البيانات وقارن المخططات وعدّل السجلات المدعومة واستورد ملفات CSV.
- **التنظيم.** اضبط سياسات تجزئة PostgreSQL ونسخ البيانات من مساحة عملك.

## كيف تتكامل مكونات Pollybase

```mermaid
flowchart TB
    workspace["مساحة العمل"] --> web["تطبيق Next.js"]
    app["خادم التطبيق"] -->|"Cluster API"| web
    web --> engine["خدمة Go"]
    web --> control["PostgreSQL لمستوى التحكم"]
    engine --> control
    engine --> postgres["PostgreSQL متصل"]
    engine --> mongodb["MongoDB متصل"]
    engine --> storage["تخزين PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **مساحة العمل.** تجمع واجهة Next.js استكشاف البيانات وإعداد العناقيد والوصول إلى الحساب.
- **خدمة البيانات.** تربط خدمة Go موصلات قواعد البيانات والوصول إلى واجهات API للعناقيد ومسارات عمل السياسات.
- **التخزين.** يحتفظ PostgreSQL ببيانات مستوى التحكم وبيانات PollyDB، بينما تبقى قواعد البيانات المتصلة لدى مزوديها.

## تابع ما يحدث

راقب زمن استجابة الاتصال ونشاط المعاملات وحالة قواعد البيانات في عرض واحد.

![Pollybase — تابع ما يحدث](../assets/monitoring.png)

<details>
<summary><strong>استكشف السجلات والتنبيهات</strong></summary>

ابحث في نشاط API وصفِّ الأحداث حسب المصدر والوقت والخطورة.

![Pollybase — استكشف السجلات والتنبيهات](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>استكشف التخزين والبنية التحتية</strong></summary>

تابع حصص التخزين وأدر أقسام PollyDB واضبط حدود مجموعة اتصالات البوابة.

![Pollybase — استكشف التخزين والبنية التحتية](../assets/infrastructure.png)

</details>

### بُني باستخدام

**Next.js · React · TypeScript · Go · PostgreSQL**

### اقرأ بلغتك

تخص هذه الترجمات ملف README هذا. تحتفظ لقطات الشاشة بلغة الواجهة الأصلية.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>استكشف مساحة عملك ↗</strong></a></p>

[المساهمة](../../CONTRIBUTING.md) · [قواعد السلوك](../../CODE_OF_CONDUCT.md) · [الأمان](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
