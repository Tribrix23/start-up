<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Veritabanlarınız. Tek bir kontrol düzlemi.</strong></p>
<p align="center">Zaten kullandığınız veritabanlarını bağlayın. PollyDB ile geliştirin. Verilerinizi ve işlemlerinizi tek bir çalışma alanında bir araya getirin.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Pollybase’i keşfedin ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Belgeler</a> ·
  <a href="../../CONTRIBUTING.md">Katkıda bulunun</a>
</p>

<p align="center"><sub>Geliştirme aşamasında · Apache 2.0</sub></p>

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
  <strong>Türkçe</strong> ·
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

![Pollybase — İnceleyin](../assets/data-workspace.png)

## Birçok kaynak. Tek bir çalışma alanı.

Pollybase, PostgreSQL ve MongoDB veritabanlarını bağlar ve uygulamanız için yerleşik depolama sunar. Tabloları inceleyin, kayıtları yönetin ve küme API’leri üzerinden uygulamanıza kapsamı sınırlandırılmış erişim sağlayın.

- **Bağlayın.** RDS, Neon, Supabase ve MongoDB Atlas üzerindeki uyumlu veritabanlarını bağlayın.
- **Geliştirin.** JSON kayıtları ve tür tanımlı PostgreSQL tabloları için PollyDB bölümleri oluşturun.
- **İnceleyin.** Verilere göz atın, şemaları karşılaştırın, desteklenen kayıtları düzenleyin ve CSV dosyalarını içe aktarın.
- **Düzenleyin.** Çalışma alanınızdan PostgreSQL parçalama ve çoğaltma politikalarını yapılandırın.

## Pollybase bileşenleri nasıl çalışır?

```mermaid
flowchart TB
    workspace["Çalışma alanı"] --> web["Next.js uygulaması"]
    app["Uygulama sunucusu"] -->|"Cluster API"| web
    web --> engine["Go hizmeti"]
    web --> control["Kontrol düzlemi PostgreSQL"]
    engine --> control
    engine --> postgres["Bağlı PostgreSQL"]
    engine --> mongodb["Bağlı MongoDB"]
    engine --> storage["PollyDB depolaması"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Çalışma alanı.** Next.js arayüzü veri inceleme, küme yapılandırması ve hesap erişimini birleştirir.
- **Veri hizmeti.** Go hizmeti veritabanı bağdaştırıcılarını, küme API erişimini ve politika iş akışlarını birbirine bağlar.
- **Depolama.** PostgreSQL, kontrol düzlemi verilerini ve PollyDB depolamasını tutar; bağlı veritabanları kendi sağlayıcılarında kalır.

## Neler olduğunu görün

Bağlantı gecikmesini, işlem etkinliğini ve veritabanı durumunu tek görünümde izleyin.

![Pollybase — Neler olduğunu görün](../assets/monitoring.png)

<details>
<summary><strong>Günlükleri ve uyarıları inceleyin</strong></summary>

API etkinliğini arayın; olayları kaynağa, zamana ve önem derecesine göre filtreleyin.

![Pollybase — Günlükleri ve uyarıları inceleyin](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Depolama ve altyapıyı inceleyin</strong></summary>

Depolama kotalarını izleyin, PollyDB bölümlerini yönetin ve ağ geçidi bağlantı havuzu sınırlarını yapılandırın.

![Pollybase — Depolama ve altyapıyı inceleyin](../assets/infrastructure.png)

</details>

### Kullanılan teknolojiler

**Next.js · React · TypeScript · Go · PostgreSQL**

### Kendi dilinizde okuyun

Bu çeviriler bu README dosyasını kapsar. Ekran görüntüleri arayüzün özgün dilini korur.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Çalışma alanınızı keşfedin ↗</strong></a></p>

[Katkıda bulunun](../../CONTRIBUTING.md) · [Davranış kuralları](../../CODE_OF_CONDUCT.md) · [Güvenlik](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
