<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Deine Datenbanken. Eine Steuerungsebene.</strong></p>
<p align="center">Verbinde die Datenbanken, die du bereits nutzt. Entwickle mit PollyDB. Verwalte Daten und Abläufe in einem gemeinsamen Arbeitsbereich.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Pollybase entdecken ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Dokumentation</a> ·
  <a href="../../CONTRIBUTING.md">Mitwirken</a>
</p>

<p align="center"><sub>In Entwicklung · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.pt-BR.md">Português brasileiro</a> ·
  <a href="README.fr.md">Français</a> ·
  <strong>Deutsch</strong> ·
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

![Pollybase — Erkunden](../assets/data-workspace.png)

## Viele Datenquellen. Ein Arbeitsbereich.

Pollybase verbindet PostgreSQL- und MongoDB-Datenbanken und bietet integrierten Speicher für deine Anwendung. Durchsuche Tabellen, verwalte Datensätze und erteile deiner Anwendung begrenzten Zugriff über Cluster-APIs.

- **Verbinden.** Binde kompatible Datenbanken auf RDS, Neon, Supabase und MongoDB Atlas ein.
- **Entwickeln.** Erstelle PollyDB-Partitionen für JSON-Datensätze und typisierte PostgreSQL-Tabellen.
- **Erkunden.** Durchsuche Daten, vergleiche Schemata, bearbeite unterstützte Datensätze und importiere CSV-Dateien.
- **Organisieren.** Konfiguriere PostgreSQL-Sharding und Replikationsrichtlinien in deinem Arbeitsbereich.

## So ist Pollybase aufgebaut

```mermaid
flowchart TB
    workspace["Arbeitsbereich"] --> web["Next.js-Anwendung"]
    app["Anwendungsserver"] -->|"Cluster API"| web
    web --> engine["Go-Dienst"]
    web --> control["PostgreSQL der Steuerungsebene"]
    engine --> control
    engine --> postgres["Verbundenes PostgreSQL"]
    engine --> mongodb["Verbundenes MongoDB"]
    engine --> storage["PollyDB-Speicher"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Arbeitsbereich.** Die Next.js-Oberfläche vereint Datenexploration, Cluster-Konfiguration und Kontozugriff.
- **Datendienst.** Der Go-Dienst verbindet Datenbankadapter, Cluster-API-Zugriff und Richtlinienabläufe.
- **Speicher.** PostgreSQL speichert die Daten der Steuerungsebene und PollyDB-Daten; verbundene Datenbanken verbleiben bei ihren Anbietern.

## Behalte den Überblick

Verfolge Verbindungslatenz, Transaktionsaktivität und Datenbankzustand in einer Ansicht.

![Pollybase — Behalte den Überblick](../assets/monitoring.png)

<details>
<summary><strong>Protokolle und Warnungen ansehen</strong></summary>

Durchsuche API-Aktivitäten und filtere Ereignisse nach Quelle, Zeit und Schweregrad.

![Pollybase — Protokolle und Warnungen ansehen](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Speicher und Infrastruktur ansehen</strong></summary>

Behalte Speicherkontingente im Blick, verwalte PollyDB-Partitionen und konfiguriere die Grenzen des Gateway-Verbindungspools.

![Pollybase — Speicher und Infrastruktur ansehen](../assets/infrastructure.png)

</details>

### Entwickelt mit

**Next.js · React · TypeScript · Go · PostgreSQL**

### In deiner Sprache lesen

Diese Übersetzungen beziehen sich auf diese README. Die Screenshots zeigen die ursprüngliche Sprache der Oberfläche.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Entdecke deinen Arbeitsbereich ↗</strong></a></p>

[Mitwirken](../../CONTRIBUTING.md) · [Verhaltenskodex](../../CODE_OF_CONDUCT.md) · [Sicherheit](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
