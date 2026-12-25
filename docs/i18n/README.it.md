<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>I tuoi database. Un solo piano di controllo.</strong></p>
<p align="center">Collega i database che usi già. Sviluppa con PollyDB. Riunisci dati e operazioni in un unico spazio di lavoro.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Scopri Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Documentazione</a> ·
  <a href="../../CONTRIBUTING.md">Contribuisci</a>
</p>

<p align="center"><sub>In sviluppo · Apache 2.0</sub></p>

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
  <strong>Italiano</strong> ·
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

![Pollybase — Esplora](../assets/data-workspace.png)

## Molte fonti. Un solo spazio di lavoro.

Pollybase collega database PostgreSQL e MongoDB e offre spazio di archiviazione integrato per la tua applicazione. Esplora tabelle, gestisci record e concedi alla tua applicazione accessi con ambito limitato tramite le API dei cluster.

- **Collega.** Integra database compatibili su RDS, Neon, Supabase e MongoDB Atlas.
- **Sviluppa.** Crea partizioni PollyDB per record JSON e tabelle PostgreSQL tipizzate.
- **Esplora.** Consulta i dati, confronta gli schemi, modifica i record supportati e importa file CSV.
- **Organizza.** Configura le politiche di sharding e replica di PostgreSQL dal tuo spazio di lavoro.

## Come si integra Pollybase

```mermaid
flowchart TB
    workspace["Spazio di lavoro"] --> web["Applicazione Next.js"]
    app["Server applicativo"] -->|"Cluster API"| web
    web --> engine["Servizio Go"]
    web --> control["PostgreSQL del piano di controllo"]
    engine --> control
    engine --> postgres["PostgreSQL collegato"]
    engine --> mongodb["MongoDB collegato"]
    engine --> storage["Archiviazione PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Spazio di lavoro.** L’interfaccia Next.js riunisce esplorazione dei dati, configurazione dei cluster e accesso all’account.
- **Servizio dati.** Il servizio Go collega gli adattatori dei database, l’accesso alle API dei cluster e i flussi delle politiche.
- **Archiviazione.** PostgreSQL conserva i dati del piano di controllo e quelli di PollyDB; i database collegati restano presso i rispettivi fornitori.

## Scopri cosa sta succedendo

Segui la latenza delle connessioni, l’attività delle transazioni e lo stato dei database in un’unica vista.

![Pollybase — Scopri cosa sta succedendo](../assets/monitoring.png)

<details>
<summary><strong>Esplora log e avvisi</strong></summary>

Cerca le attività delle API e filtra gli eventi per origine, ora e gravità.

![Pollybase — Esplora log e avvisi](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Esplora archiviazione e infrastruttura</strong></summary>

Controlla le quote di archiviazione, gestisci le partizioni PollyDB e configura i limiti del pool di connessioni del gateway.

![Pollybase — Esplora archiviazione e infrastruttura](../assets/infrastructure.png)

</details>

### Realizzato con

**Next.js · React · TypeScript · Go · PostgreSQL**

### Leggi nella tua lingua

Queste traduzioni riguardano questo README. Le schermate mantengono la lingua originale dell’interfaccia.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Esplora il tuo spazio di lavoro ↗</strong></a></p>

[Contribuisci](../../CONTRIBUTING.md) · [Codice di condotta](../../CODE_OF_CONDUCT.md) · [Sicurezza](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
