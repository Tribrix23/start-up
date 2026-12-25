<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Database Anda. Satu bidang kendali.</strong></p>
<p align="center">Hubungkan database yang sudah Anda gunakan. Bangun dengan PollyDB. Satukan data dan operasional dalam satu ruang kerja.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Jelajahi Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Dokumentasi</a> ·
  <a href="../../CONTRIBUTING.md">Berkontribusi</a>
</p>

<p align="center"><sub>Dalam pengembangan · Apache 2.0</sub></p>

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
  <strong>Bahasa Indonesia</strong> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — Jelajahi](../assets/data-workspace.png)

## Banyak sumber. Satu ruang kerja.

Pollybase menghubungkan database PostgreSQL dan MongoDB serta menyediakan penyimpanan bawaan untuk aplikasi Anda. Jelajahi tabel, kelola rekaman, dan berikan akses dengan cakupan terbatas melalui API klaster.

- **Hubungkan.** Tambahkan database yang kompatibel dari RDS, Neon, Supabase, dan MongoDB Atlas.
- **Bangun.** Buat partisi PollyDB untuk rekaman JSON dan tabel PostgreSQL dengan tipe data yang ditentukan.
- **Jelajahi.** Telusuri data, bandingkan skema, edit rekaman yang didukung, dan impor berkas CSV.
- **Atur.** Konfigurasikan kebijakan sharding dan replikasi PostgreSQL dari ruang kerja Anda.

## Cara komponen Pollybase terhubung

```mermaid
flowchart TB
    workspace["Ruang kerja"] --> web["Aplikasi Next.js"]
    app["Server aplikasi"] -->|"Cluster API"| web
    web --> engine["Layanan Go"]
    web --> control["PostgreSQL bidang kendali"]
    engine --> control
    engine --> postgres["PostgreSQL terhubung"]
    engine --> mongodb["MongoDB terhubung"]
    engine --> storage["Penyimpanan PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Ruang kerja.** Antarmuka Next.js menyatukan penjelajahan data, konfigurasi klaster, dan akses akun.
- **Layanan data.** Layanan Go menghubungkan adaptor database, akses API klaster, dan alur kerja kebijakan.
- **Penyimpanan.** PostgreSQL menyimpan data bidang kendali dan penyimpanan PollyDB; database yang terhubung tetap berada di penyedia masing-masing.

## Ketahui apa yang terjadi

Pantau latensi koneksi, aktivitas transaksi, dan kesehatan database dalam satu tampilan.

![Pollybase — Ketahui apa yang terjadi](../assets/monitoring.png)

<details>
<summary><strong>Jelajahi log dan peringatan</strong></summary>

Cari aktivitas API dan saring peristiwa berdasarkan sumber, waktu, dan tingkat keparahan.

![Pollybase — Jelajahi log dan peringatan](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Jelajahi penyimpanan dan infrastruktur</strong></summary>

Pantau kuota penyimpanan, kelola partisi PollyDB, dan atur batas kumpulan koneksi gateway.

![Pollybase — Jelajahi penyimpanan dan infrastruktur](../assets/infrastructure.png)

</details>

### Dibangun dengan

**Next.js · React · TypeScript · Go · PostgreSQL**

### Baca dalam bahasa Anda

Terjemahan ini mencakup README ini. Tangkapan layar tetap menggunakan bahasa asli antarmuka.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Jelajahi ruang kerja Anda ↗</strong></a></p>

[Berkontribusi](../../CONTRIBUTING.md) · [Kode etik](../../CODE_OF_CONDUCT.md) · [Keamanan](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
