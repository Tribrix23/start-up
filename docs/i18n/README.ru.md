<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Ваши базы данных. Единая плоскость управления.</strong></p>
<p align="center">Подключайте базы данных, которыми уже пользуетесь. Разрабатывайте с PollyDB. Объедините данные и операции в одном рабочем пространстве.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Открыть Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Документация</a> ·
  <a href="../../CONTRIBUTING.md">Участвовать</a>
</p>

<p align="center"><sub>В разработке · Apache 2.0</sub></p>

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
  <strong>Русский</strong> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — Исследуйте](../assets/data-workspace.png)

## Много источников. Одно рабочее пространство.

Pollybase подключает базы PostgreSQL и MongoDB и предоставляет встроенное хранилище для приложения. Просматривайте таблицы, управляйте записями и предоставляйте приложению доступ с ограниченными правами через API кластеров.

- **Подключайте.** Добавляйте совместимые базы данных на RDS, Neon, Supabase и MongoDB Atlas.
- **Создавайте.** Создавайте разделы PollyDB для записей JSON и типизированных таблиц PostgreSQL.
- **Исследуйте.** Просматривайте данные, сравнивайте схемы, редактируйте поддерживаемые записи и импортируйте CSV.
- **Упорядочивайте.** Настраивайте политики шардинга и репликации PostgreSQL из рабочего пространства.

## Как устроен Pollybase

```mermaid
flowchart TB
    workspace["Рабочее пространство"] --> web["Приложение Next.js"]
    app["Сервер приложения"] -->|"Cluster API"| web
    web --> engine["Служба Go"]
    web --> control["PostgreSQL плоскости управления"]
    engine --> control
    engine --> postgres["Подключённый PostgreSQL"]
    engine --> mongodb["Подключённый MongoDB"]
    engine --> storage["Хранилище PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Рабочее пространство.** Интерфейс Next.js объединяет просмотр данных, настройку кластеров и доступ к учётной записи.
- **Служба данных.** Служба Go объединяет адаптеры баз данных, доступ к API кластеров и процессы применения политик.
- **Хранилище.** PostgreSQL хранит данные плоскости управления и PollyDB; подключённые базы остаются у своих провайдеров.

## Будьте в курсе происходящего

Следите за задержкой соединений, активностью транзакций и состоянием баз данных в одном представлении.

![Pollybase — Будьте в курсе происходящего](../assets/monitoring.png)

<details>
<summary><strong>Посмотреть журналы и оповещения</strong></summary>

Ищите активность API и фильтруйте события по источнику, времени и важности.

![Pollybase — Посмотреть журналы и оповещения](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Посмотреть хранилище и инфраструктуру</strong></summary>

Отслеживайте квоты хранилища, управляйте разделами PollyDB и настраивайте ограничения пула соединений шлюза.

![Pollybase — Посмотреть хранилище и инфраструктуру](../assets/infrastructure.png)

</details>

### Используемые технологии

**Next.js · React · TypeScript · Go · PostgreSQL**

### Читайте на своём языке

Эти переводы относятся к этому README. Снимки экрана сохраняют исходный язык интерфейса.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Откройте своё рабочее пространство ↗</strong></a></p>

[Участвовать](../../CONTRIBUTING.md) · [Кодекс поведения](../../CODE_OF_CONDUCT.md) · [Безопасность](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
