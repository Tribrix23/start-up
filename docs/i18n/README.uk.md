<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Ваші бази даних. Єдина площина керування.</strong></p>
<p align="center">Підключайте бази даних, якими вже користуєтеся. Розробляйте з PollyDB. Об’єднайте дані й операції в одному робочому просторі.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Відкрити Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Документація</a> ·
  <a href="../../CONTRIBUTING.md">Долучитися</a>
</p>

<p align="center"><sub>У розробці · Apache 2.0</sub></p>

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
  <strong>Українська</strong> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — Досліджуйте](../assets/data-workspace.png)

## Багато джерел. Один робочий простір.

Pollybase підключає бази PostgreSQL і MongoDB та надає вбудоване сховище для вашого застосунку. Переглядайте таблиці, керуйте записами й надавайте застосунку доступ з обмеженими правами через API кластерів.

- **Підключайте.** Додавайте сумісні бази даних на RDS, Neon, Supabase та MongoDB Atlas.
- **Створюйте.** Створюйте розділи PollyDB для записів JSON і типізованих таблиць PostgreSQL.
- **Досліджуйте.** Переглядайте дані, порівнюйте схеми, редагуйте підтримувані записи та імпортуйте CSV.
- **Упорядковуйте.** Налаштовуйте політики шардингу й реплікації PostgreSQL у робочому просторі.

## Як влаштовано Pollybase

```mermaid
flowchart TB
    workspace["Робочий простір"] --> web["Застосунок Next.js"]
    app["Сервер застосунку"] -->|"Cluster API"| web
    web --> engine["Служба Go"]
    web --> control["PostgreSQL площини керування"]
    engine --> control
    engine --> postgres["Підключений PostgreSQL"]
    engine --> mongodb["Підключений MongoDB"]
    engine --> storage["Сховище PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Робочий простір.** Інтерфейс Next.js об’єднує перегляд даних, налаштування кластерів і доступ до облікового запису.
- **Служба даних.** Служба Go поєднує адаптери баз даних, доступ до API кластерів і робочі процеси політик.
- **Сховище.** PostgreSQL зберігає дані площини керування та PollyDB; підключені бази залишаються у своїх постачальників.

## Знайте, що відбувається

Стежте за затримкою з’єднань, активністю транзакцій і станом баз даних в одному поданні.

![Pollybase — Знайте, що відбувається](../assets/monitoring.png)

<details>
<summary><strong>Переглянути журнали та сповіщення</strong></summary>

Шукайте активність API та фільтруйте події за джерелом, часом і важливістю.

![Pollybase — Переглянути журнали та сповіщення](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Переглянути сховище та інфраструктуру</strong></summary>

Контролюйте квоти сховища, керуйте розділами PollyDB та налаштовуйте обмеження пулу з’єднань шлюзу.

![Pollybase — Переглянути сховище та інфраструктуру](../assets/infrastructure.png)

</details>

### Використані технології

**Next.js · React · TypeScript · Go · PostgreSQL**

### Читайте своєю мовою

Ці переклади стосуються цього README. Знімки екрана зберігають оригінальну мову інтерфейсу.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Відкрийте свій робочий простір ↗</strong></a></p>

[Долучитися](../../CONTRIBUTING.md) · [Кодекс поведінки](../../CODE_OF_CONDUCT.md) · [Безпека](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
