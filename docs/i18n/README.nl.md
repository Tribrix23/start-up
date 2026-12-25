<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Je databases. Eén beheerlaag.</strong></p>
<p align="center">Verbind de databases die je al gebruikt. Bouw met PollyDB. Breng je gegevens en beheer samen in één werkruimte.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Ontdek Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Documentatie</a> ·
  <a href="../../CONTRIBUTING.md">Bijdragen</a>
</p>

<p align="center"><sub>In ontwikkeling · Apache 2.0</sub></p>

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
  <strong>Nederlands</strong> ·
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

![Pollybase — Verkennen](../assets/data-workspace.png)

## Veel bronnen. Eén werkruimte.

Pollybase verbindt PostgreSQL- en MongoDB-databases en biedt ingebouwde opslag voor je applicatie. Bekijk tabellen, beheer records en geef je applicatie afgebakende toegang via cluster-API’s.

- **Verbinden.** Koppel compatibele databases op RDS, Neon, Supabase en MongoDB Atlas.
- **Bouwen.** Maak PollyDB-partities voor JSON-records en getypeerde PostgreSQL-tabellen.
- **Verkennen.** Bekijk gegevens, vergelijk schema’s, bewerk ondersteunde records en importeer CSV-bestanden.
- **Organiseren.** Configureer PostgreSQL-sharding en replicatiebeleid vanuit je werkruimte.

## Hoe Pollybase samenwerkt

```mermaid
flowchart TB
    workspace["Werkruimte"] --> web["Next.js-applicatie"]
    app["Applicatieserver"] -->|"Cluster API"| web
    web --> engine["Go-service"]
    web --> control["PostgreSQL voor de beheerlaag"]
    engine --> control
    engine --> postgres["Verbonden PostgreSQL"]
    engine --> mongodb["Verbonden MongoDB"]
    engine --> storage["PollyDB-opslag"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Werkruimte.** De Next.js-interface brengt gegevensverkenning, clusterconfiguratie en accounttoegang samen.
- **Gegevensservice.** De Go-service verbindt databaseadapters, toegang tot cluster-API’s en beleidswerkstromen.
- **Opslag.** PostgreSQL bewaart de gegevens van de beheerlaag en de PollyDB-opslag; verbonden databases blijven bij hun eigen aanbieders.

## Zie wat er gebeurt

Volg verbindingslatentie, transactieactiviteit en databasestatus in één overzicht.

![Pollybase — Zie wat er gebeurt](../assets/monitoring.png)

<details>
<summary><strong>Bekijk logboeken en meldingen</strong></summary>

Doorzoek API-activiteit en filter gebeurtenissen op bron, tijd en ernst.

![Pollybase — Bekijk logboeken en meldingen](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Bekijk opslag en infrastructuur</strong></summary>

Volg opslagquota, beheer PollyDB-partities en stel limieten in voor de verbindingspool van de gateway.

![Pollybase — Bekijk opslag en infrastructuur](../assets/infrastructure.png)

</details>

### Gebouwd met

**Next.js · React · TypeScript · Go · PostgreSQL**

### Lees in je eigen taal

Deze vertalingen gelden voor dit README-bestand. Schermafbeeldingen behouden de oorspronkelijke interfacetaal.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Ontdek je werkruimte ↗</strong></a></p>

[Bijdragen](../../CONTRIBUTING.md) · [Gedragscode](../../CODE_OF_CONDUCT.md) · [Beveiliging](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
