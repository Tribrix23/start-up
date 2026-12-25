<p align="center">
  <a href="https://pollybase.vercel.app"><img src="public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Your databases. One control plane.</strong></p>
<p align="center">Connect the databases you already run. Build with PollyDB. Bring your data and operations into one workspace.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Explore Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Documentation</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center"><sub>In development · Apache 2.0</sub></p>

<p align="center">
  <strong>English</strong> ·
  <a href="docs/i18n/README.fil.md">Filipino</a> ·
  <a href="docs/i18n/README.es.md">Español</a> ·
  <a href="docs/i18n/README.pt-BR.md">Português brasileiro</a> ·
  <a href="docs/i18n/README.fr.md">Français</a> ·
  <a href="docs/i18n/README.de.md">Deutsch</a> ·
  <a href="docs/i18n/README.ja.md">日本語</a> ·
  <a href="docs/i18n/README.zh-CN.md">简体中文</a> ·
  <a href="docs/i18n/README.ar.md">العربية</a> ·
  <a href="docs/i18n/README.it.md">Italiano</a> ·
  <a href="docs/i18n/README.nl.md">Nederlands</a> ·
  <a href="docs/i18n/README.tr.md">Türkçe</a> ·
  <a href="docs/i18n/README.pl.md">Polski</a> ·
  <a href="docs/i18n/README.uk.md">Українська</a> ·
  <a href="docs/i18n/README.ru.md">Русский</a> ·
  <a href="docs/i18n/README.id.md">Bahasa Indonesia</a> ·
  <a href="docs/i18n/README.vi.md">Tiếng Việt</a> ·
  <a href="docs/i18n/README.ko.md">한국어</a> ·
  <a href="docs/i18n/README.hi.md">हिन्दी</a> ·
  <a href="docs/i18n/README.bn.md">বাংলা</a> ·
  <a href="docs/i18n/README.th.md">ไทย</a>
</p>

![Pollybase — Explore](docs/assets/data-workspace.png)

## Many sources. One place to work.

Pollybase connects PostgreSQL and MongoDB databases with built-in storage for your application. Explore tables, work with records, and give your application scoped access through cluster APIs.

- **Connect.** Bring compatible databases from RDS, Neon, Supabase, and MongoDB Atlas.
- **Build.** Create PollyDB partitions for JSON records and typed PostgreSQL tables.
- **Explore.** Browse data, compare schemas, edit supported records, and import CSV rows.
- **Organize.** Configure PostgreSQL sharding and replication policies from your workspace.

## How Pollybase fits together

```mermaid
flowchart TB
    workspace["Workspace"] --> web["Next.js application"]
    app["Application server"] -->|"Cluster API"| web
    web --> engine["Go service"]
    web --> control["Control-plane PostgreSQL"]
    engine --> control
    engine --> postgres["Connected PostgreSQL"]
    engine --> mongodb["Connected MongoDB"]
    engine --> storage["PollyDB storage"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Workspace.** The Next.js interface brings data exploration, cluster configuration, and account access together.
- **Data service.** The Go service connects database adapters, cluster API access, and policy workflows.
- **Storage.** PostgreSQL holds control-plane data and PollyDB storage; connected databases remain with their providers.

## Know what is happening

Follow connection latency, transaction activity, and database health in one view.

![Pollybase — Know what is happening](docs/assets/monitoring.png)

<details>
<summary><strong>Explore logs and alerts</strong></summary>

Search API activity and filter events by source, time, and severity.

![Pollybase — Explore logs and alerts](docs/assets/logs-alerts.png)

</details>

<details>
<summary><strong>Explore storage and infrastructure</strong></summary>

Track storage allowances, manage PollyDB partitions, and configure gateway connection pool limits.

![Pollybase — Explore storage and infrastructure](docs/assets/infrastructure.png)

</details>

### Built with

**Next.js · React · TypeScript · Go · PostgreSQL**

### Read in your language

These translations cover this README. Product screenshots retain their original interface language.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Explore your workspace ↗</strong></a></p>

[Contribute](CONTRIBUTING.md) · [Code of Conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Apache 2.0](LICENSE)
