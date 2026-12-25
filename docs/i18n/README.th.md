<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>ฐานข้อมูลของคุณ บนระนาบควบคุมเดียว</strong></p>
<p align="center">เชื่อมต่อฐานข้อมูลที่ใช้อยู่ สร้างแอปด้วย PollyDB และรวมข้อมูลกับงานดูแลระบบไว้ในพื้นที่ทำงานเดียว</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>สำรวจ Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">เอกสาร</a> ·
  <a href="../../CONTRIBUTING.md">ร่วมพัฒนา</a>
</p>

<p align="center"><sub>อยู่ระหว่างการพัฒนา · Apache 2.0</sub></p>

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
  <a href="README.bn.md">বাংলা</a> ·
  <strong>ไทย</strong>
</p>

![Pollybase — สำรวจ](../assets/data-workspace.png)

## หลายแหล่งข้อมูล พื้นที่ทำงานเดียว

Pollybase เชื่อมต่อฐานข้อมูล PostgreSQL และ MongoDB พร้อมพื้นที่จัดเก็บในตัวสำหรับแอปพลิเคชันของคุณ เรียกดูตาราง จัดการระเบียน และให้แอปเข้าถึงข้อมูลตามขอบเขตสิทธิ์ที่กำหนดผ่าน API ของคลัสเตอร์

- **เชื่อมต่อ.** เพิ่มฐานข้อมูลที่เข้ากันได้บน RDS, Neon, Supabase และ MongoDB Atlas
- **สร้าง.** สร้างพาร์ติชัน PollyDB สำหรับระเบียน JSON และตาราง PostgreSQL ที่กำหนดชนิดข้อมูล
- **สำรวจ.** เรียกดูข้อมูล เปรียบเทียบสคีมา แก้ไขระเบียนที่รองรับ และนำเข้าไฟล์ CSV
- **จัดระเบียบ.** กำหนดนโยบายชาร์ดดิ้งและการจำลองข้อมูล PostgreSQL จากพื้นที่ทำงาน

## องค์ประกอบของ Pollybase ทำงานร่วมกันอย่างไร

```mermaid
flowchart TB
    workspace["พื้นที่ทำงาน"] --> web["แอปพลิเคชัน Next.js"]
    app["เซิร์ฟเวอร์แอปพลิเคชัน"] -->|"Cluster API"| web
    web --> engine["บริการ Go"]
    web --> control["PostgreSQL ระนาบควบคุม"]
    engine --> control
    engine --> postgres["PostgreSQL ที่เชื่อมต่อ"]
    engine --> mongodb["MongoDB ที่เชื่อมต่อ"]
    engine --> storage["พื้นที่จัดเก็บ PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **พื้นที่ทำงาน.** อินเทอร์เฟซ Next.js รวมการสำรวจข้อมูล การตั้งค่าคลัสเตอร์ และการเข้าถึงบัญชีไว้ด้วยกัน
- **บริการข้อมูล.** บริการ Go เชื่อมอะแดปเตอร์ฐานข้อมูล การเข้าถึง API ของคลัสเตอร์ และเวิร์กโฟลว์นโยบาย
- **พื้นที่จัดเก็บ.** PostgreSQL เก็บข้อมูลของระนาบควบคุมและข้อมูล PollyDB ส่วนฐานข้อมูลที่เชื่อมต่อยังอยู่กับผู้ให้บริการเดิม

## ติดตามสิ่งที่เกิดขึ้น

ดูความหน่วงของการเชื่อมต่อ กิจกรรมธุรกรรม และสถานะฐานข้อมูลได้ในมุมมองเดียว

![Pollybase — ติดตามสิ่งที่เกิดขึ้น](../assets/monitoring.png)

<details>
<summary><strong>ดูบันทึกและการแจ้งเตือน</strong></summary>

ค้นหากิจกรรม API และกรองเหตุการณ์ตามแหล่งที่มา เวลา และระดับความรุนแรง

![Pollybase — ดูบันทึกและการแจ้งเตือน](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>ดูพื้นที่จัดเก็บและโครงสร้างพื้นฐาน</strong></summary>

ติดตามโควตาพื้นที่จัดเก็บ จัดการพาร์ติชัน PollyDB และกำหนดขีดจำกัดพูลการเชื่อมต่อของเกตเวย์

![Pollybase — ดูพื้นที่จัดเก็บและโครงสร้างพื้นฐาน](../assets/infrastructure.png)

</details>

### พัฒนาด้วย

**Next.js · React · TypeScript · Go · PostgreSQL**

### อ่านในภาษาของคุณ

คำแปลเหล่านี้ใช้กับ README นี้ ภาพหน้าจอยังคงใช้ภาษาต้นฉบับของอินเทอร์เฟซ

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>สำรวจพื้นที่ทำงานของคุณ ↗</strong></a></p>

[ร่วมพัฒนา](../../CONTRIBUTING.md) · [จรรยาบรรณ](../../CODE_OF_CONDUCT.md) · [ความปลอดภัย](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
