<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Ang iyong mga database. Iisang control plane.</strong></p>
<p align="center">Ikonekta ang mga database na ginagamit mo na. Bumuo gamit ang PollyDB. Pagsamahin ang data at mga operasyon sa iisang workspace.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Tuklasin ang Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Dokumentasyon</a> ·
  <a href="../../CONTRIBUTING.md">Mag-ambag</a>
</p>

<p align="center"><sub>Kasalukuyang ginagawa · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <strong>Filipino</strong> ·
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
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — Suriin](../assets/data-workspace.png)

## Maraming pinagmumulan. Iisang workspace.

Pinag-uugnay ng Pollybase ang mga PostgreSQL at MongoDB database at may kasama itong storage para sa iyong application. Tingnan ang mga table, pamahalaan ang mga record, at bigyan ang application ng limitadong access sa pamamagitan ng mga cluster API.

- **Kumonekta.** Ikonekta ang mga katugmang database mula sa RDS, Neon, Supabase, at MongoDB Atlas.
- **Bumuo.** Gumawa ng mga PollyDB partition para sa JSON record at mga PostgreSQL table na may itinakdang uri ng data.
- **Suriin.** Tingnan ang data, paghambingin ang mga schema, i-edit ang mga sinusuportahang record, at mag-import ng CSV.
- **Ayusin.** I-configure ang mga patakaran ng PostgreSQL sharding at replication mula sa workspace.

## Paano magkakaugnay ang Pollybase

```mermaid
flowchart TB
    workspace["Workspace"] --> web["Next.js application"]
    app["Application server"] -->|"Cluster API"| web
    web --> engine["Go service"]
    web --> control["Control-plane PostgreSQL"]
    engine --> control
    engine --> postgres["Konektadong PostgreSQL"]
    engine --> mongodb["Konektadong MongoDB"]
    engine --> storage["PollyDB storage"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Workspace.** Pinagsasama ng Next.js interface ang pagtingin sa data, pag-configure ng cluster, at access sa account.
- **Data service.** Pinag-uugnay ng Go service ang mga database adapter, access sa cluster API, at mga proseso ng patakaran.
- **Storage.** Nasa PostgreSQL ang control-plane data at PollyDB storage; nananatili sa kani-kanilang provider ang mga konektadong database.

## Alamin ang nangyayari

Subaybayan ang connection latency, aktibidad ng transaksyon, at kalagayan ng database sa iisang view.

![Pollybase — Alamin ang nangyayari](../assets/monitoring.png)

<details>
<summary><strong>Tingnan ang mga log at alerto</strong></summary>

Hanapin ang aktibidad ng API at salain ang mga event ayon sa pinagmulan, oras, at antas ng kalubhaan.

![Pollybase — Tingnan ang mga log at alerto](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Tingnan ang storage at imprastraktura</strong></summary>

Subaybayan ang storage allowance, pamahalaan ang mga PollyDB partition, at itakda ang mga limitasyon ng gateway connection pool.

![Pollybase — Tingnan ang storage at imprastraktura](../assets/infrastructure.png)

</details>

### Ginawa gamit ang

**Next.js · React · TypeScript · Go · PostgreSQL**

### Basahin sa iyong wika

Para sa README na ito ang mga salin. Nananatili sa orihinal na wika ang interface sa mga screenshot.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Tuklasin ang iyong workspace ↗</strong></a></p>

[Mag-ambag](../../CONTRIBUTING.md) · [Alituntunin ng Pag-uugali](../../CODE_OF_CONDUCT.md) · [Seguridad](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
