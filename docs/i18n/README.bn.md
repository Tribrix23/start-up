<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>আপনার ডেটাবেস। একটি কন্ট্রোল প্লেন।</strong></p>
<p align="center">আগে থেকে ব্যবহার করা ডেটাবেস সংযুক্ত করুন। PollyDB দিয়ে তৈরি করুন। ডেটা ও পরিচালনার কাজ এক ওয়ার্কস্পেসে আনুন।</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Pollybase দেখুন ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">ডকুমেন্টেশন</a> ·
  <a href="../../CONTRIBUTING.md">অবদান রাখুন</a>
</p>

<p align="center"><sub>উন্নয়ন চলছে · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.pt-BR.md">Português brasileiro</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ar.md">العربية</a> ·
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
  <strong>বাংলা</strong> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — অন্বেষণ করুন](../assets/data-workspace.png)

## অনেক উৎস। কাজের এক জায়গা।

Pollybase, PostgreSQL ও MongoDB ডেটাবেস সংযুক্ত করে এবং আপনার অ্যাপ্লিকেশনের জন্য অন্তর্নির্মিত স্টোরেজ দেয়। টেবিল দেখুন, রেকর্ড পরিচালনা করুন এবং ক্লাস্টার API দিয়ে অ্যাপ্লিকেশনকে সীমিত পরিসরের অ্যাক্সেস দিন।

- **সংযুক্ত করুন.** RDS, Neon, Supabase ও MongoDB Atlas-এর সামঞ্জস্যপূর্ণ ডেটাবেস যুক্ত করুন।
- **তৈরি করুন.** JSON রেকর্ড ও নির্দিষ্ট ডেটা টাইপের PostgreSQL টেবিলের জন্য PollyDB পার্টিশন তৈরি করুন।
- **অন্বেষণ করুন.** ডেটা দেখুন, স্কিমা তুলনা করুন, সমর্থিত রেকর্ড সম্পাদনা করুন এবং CSV ফাইল আমদানি করুন।
- **সাজান.** ওয়ার্কস্পেস থেকে PostgreSQL শার্ডিং ও রেপ্লিকেশন নীতি কনফিগার করুন।

## Pollybase-এর অংশগুলো যেভাবে যুক্ত

```mermaid
flowchart TB
    workspace["ওয়ার্কস্পেস"] --> web["Next.js অ্যাপ্লিকেশন"]
    app["অ্যাপ্লিকেশন সার্ভার"] -->|"Cluster API"| web
    web --> engine["Go সেবা"]
    web --> control["কন্ট্রোল প্লেন PostgreSQL"]
    engine --> control
    engine --> postgres["সংযুক্ত PostgreSQL"]
    engine --> mongodb["সংযুক্ত MongoDB"]
    engine --> storage["PollyDB স্টোরেজ"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **ওয়ার্কস্পেস.** Next.js ইন্টারফেসে ডেটা দেখা, ক্লাস্টার কনফিগারেশন ও অ্যাকাউন্ট অ্যাক্সেস একসঙ্গে থাকে।
- **ডেটা সেবা.** Go সেবা ডেটাবেস অ্যাডাপ্টার, ক্লাস্টার API অ্যাক্সেস ও নীতির ওয়ার্কফ্লো যুক্ত করে।
- **স্টোরেজ.** PostgreSQL কন্ট্রোল প্লেনের ডেটা ও PollyDB স্টোরেজ ধরে রাখে; সংযুক্ত ডেটাবেস নিজ নিজ সেবাদাতার কাছেই থাকে।

## কী ঘটছে জানুন

সংযোগের বিলম্ব, ট্রানজ্যাকশনের কার্যকলাপ ও ডেটাবেসের অবস্থা এক ভিউতে দেখুন।

![Pollybase — কী ঘটছে জানুন](../assets/monitoring.png)

<details>
<summary><strong>লগ ও সতর্কতা দেখুন</strong></summary>

API কার্যকলাপ খুঁজুন এবং উৎস, সময় ও তীব্রতা অনুযায়ী ইভেন্ট ফিল্টার করুন।

![Pollybase — লগ ও সতর্কতা দেখুন](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>স্টোরেজ ও অবকাঠামো দেখুন</strong></summary>

স্টোরেজ কোটা দেখুন, PollyDB পার্টিশন পরিচালনা করুন এবং গেটওয়ে সংযোগ পুলের সীমা কনফিগার করুন।

![Pollybase — স্টোরেজ ও অবকাঠামো দেখুন](../assets/infrastructure.png)

</details>

### ব্যবহৃত প্রযুক্তি

**Next.js · React · TypeScript · Go · PostgreSQL**

### নিজের ভাষায় পড়ুন

এই অনুবাদগুলো এই README-এর জন্য। স্ক্রিনশটে ইন্টারফেসের মূল ভাষা অপরিবর্তিত থাকে।

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>আপনার ওয়ার্কস্পেস দেখুন ↗</strong></a></p>

[অবদান রাখুন](../../CONTRIBUTING.md) · [আচরণবিধি](../../CODE_OF_CONDUCT.md) · [নিরাপত্তা](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
