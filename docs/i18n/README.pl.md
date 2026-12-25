<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Twoje bazy danych. Jedna warstwa zarządzania.</strong></p>
<p align="center">Połącz bazy danych, których już używasz. Twórz z PollyDB. Zbierz dane i operacje w jednym obszarze roboczym.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Poznaj Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Dokumentacja</a> ·
  <a href="../../CONTRIBUTING.md">Współtwórz</a>
</p>

<p align="center"><sub>W trakcie rozwoju · Apache 2.0</sub></p>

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
  <strong>Polski</strong> ·
  <a href="README.uk.md">Українська</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — Przeglądaj](../assets/data-workspace.png)

## Wiele źródeł. Jeden obszar roboczy.

Pollybase łączy bazy PostgreSQL i MongoDB oraz oferuje wbudowaną przestrzeń na dane aplikacji. Przeglądaj tabele, zarządzaj rekordami i przyznawaj aplikacji dostęp o ograniczonym zakresie przez API klastrów.

- **Łącz.** Podłącz zgodne bazy danych w RDS, Neon, Supabase i MongoDB Atlas.
- **Twórz.** Utwórz partycje PollyDB dla rekordów JSON i tabel PostgreSQL z określonymi typami danych.
- **Przeglądaj.** Przeglądaj dane, porównuj schematy, edytuj obsługiwane rekordy i importuj pliki CSV.
- **Organizuj.** Konfiguruj zasady shardingu i replikacji PostgreSQL w swoim obszarze roboczym.

## Jak współpracują elementy Pollybase

```mermaid
flowchart TB
    workspace["Obszar roboczy"] --> web["Aplikacja Next.js"]
    app["Serwer aplikacji"] -->|"Cluster API"| web
    web --> engine["Usługa Go"]
    web --> control["PostgreSQL warstwy zarządzania"]
    engine --> control
    engine --> postgres["Połączony PostgreSQL"]
    engine --> mongodb["Połączony MongoDB"]
    engine --> storage["Pamięć PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Obszar roboczy.** Interfejs Next.js łączy przeglądanie danych, konfigurację klastrów i dostęp do konta.
- **Usługa danych.** Usługa Go łączy adaptery baz danych, dostęp do API klastrów i przepływy zasad.
- **Przechowywanie.** PostgreSQL przechowuje dane warstwy zarządzania i dane PollyDB; połączone bazy pozostają u swoich dostawców.

## Sprawdź, co się dzieje

Śledź opóźnienia połączeń, aktywność transakcji i stan baz danych w jednym widoku.

![Pollybase — Sprawdź, co się dzieje](../assets/monitoring.png)

<details>
<summary><strong>Przeglądaj dzienniki i alerty</strong></summary>

Wyszukuj aktywność API i filtruj zdarzenia według źródła, czasu i poziomu ważności.

![Pollybase — Przeglądaj dzienniki i alerty](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Przeglądaj pamięć i infrastrukturę</strong></summary>

Śledź limity przestrzeni, zarządzaj partycjami PollyDB i konfiguruj limity puli połączeń bramy.

![Pollybase — Przeglądaj pamięć i infrastrukturę](../assets/infrastructure.png)

</details>

### Zbudowano przy użyciu

**Next.js · React · TypeScript · Go · PostgreSQL**

### Czytaj w swoim języku

Te tłumaczenia dotyczą tego pliku README. Zrzuty ekranu zachowują oryginalny język interfejsu.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Odkryj swój obszar roboczy ↗</strong></a></p>

[Współtwórz](../../CONTRIBUTING.md) · [Kodeks postępowania](../../CODE_OF_CONDUCT.md) · [Bezpieczeństwo](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
