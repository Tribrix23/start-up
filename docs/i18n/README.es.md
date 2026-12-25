<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Tus bases de datos. Un solo plano de control.</strong></p>
<p align="center">Conecta las bases de datos que ya utilizas. Crea con PollyDB. Reúne tus datos y operaciones en un solo espacio de trabajo.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Explorar Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Documentación</a> ·
  <a href="../../CONTRIBUTING.md">Contribuir</a>
</p>

<p align="center"><sub>En desarrollo · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <strong>Español</strong> ·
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

![Pollybase — Explora](../assets/data-workspace.png)

## Muchas fuentes. Un solo lugar para trabajar.

Pollybase conecta bases de datos PostgreSQL y MongoDB e incorpora almacenamiento para tu aplicación. Explora tablas, gestiona registros y da a tu aplicación acceso con permisos delimitados mediante las API de clúster.

- **Conecta.** Integra bases de datos compatibles de RDS, Neon, Supabase y MongoDB Atlas.
- **Crea.** Configura particiones de PollyDB para registros JSON y tablas PostgreSQL con tipos de datos definidos.
- **Explora.** Consulta datos, compara esquemas, edita registros compatibles e importa archivos CSV.
- **Organiza.** Configura políticas de fragmentación y replicación de PostgreSQL desde tu espacio de trabajo.

## Cómo encaja Pollybase

```mermaid
flowchart TB
    workspace["Espacio de trabajo"] --> web["Aplicación Next.js"]
    app["Servidor de aplicación"] -->|"Cluster API"| web
    web --> engine["Servicio Go"]
    web --> control["PostgreSQL del plano de control"]
    engine --> control
    engine --> postgres["PostgreSQL conectado"]
    engine --> mongodb["MongoDB conectado"]
    engine --> storage["Almacenamiento PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Espacio de trabajo.** La interfaz Next.js reúne la exploración de datos, la configuración de clústeres y el acceso a la cuenta.
- **Servicio de datos.** El servicio Go conecta los adaptadores de bases de datos, el acceso a las API de clúster y los flujos de políticas.
- **Almacenamiento.** PostgreSQL aloja los datos del plano de control y el almacenamiento PollyDB; las bases conectadas permanecen en sus proveedores.

## Entiende lo que está pasando

Supervisa la latencia de conexión, la actividad de las transacciones y el estado de las bases de datos en una sola vista.

![Pollybase — Entiende lo que está pasando](../assets/monitoring.png)

<details>
<summary><strong>Explorar registros y alertas</strong></summary>

Busca actividad de las API y filtra eventos por origen, hora y gravedad.

![Pollybase — Explorar registros y alertas](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Explorar almacenamiento e infraestructura</strong></summary>

Consulta las cuotas de almacenamiento, administra particiones PollyDB y configura los límites del pool de conexiones del gateway.

![Pollybase — Explorar almacenamiento e infraestructura](../assets/infrastructure.png)

</details>

### Desarrollado con

**Next.js · React · TypeScript · Go · PostgreSQL**

### Lee en tu idioma

Estas traducciones corresponden a este README. Las capturas conservan el idioma original de la interfaz.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Explora tu espacio de trabajo ↗</strong></a></p>

[Contribuir](../../CONTRIBUTING.md) · [Código de conducta](../../CODE_OF_CONDUCT.md) · [Seguridad](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
