<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>连接你的数据库，统一管理。</strong></p>
<p align="center">连接已有数据库，使用PollyDB构建应用，在同一个工作区管理数据与运维。</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>探索Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">文档</a> ·
  <a href="../../CONTRIBUTING.md">参与贡献</a>
</p>

<p align="center"><sub>开发中 · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.pt-BR.md">Português brasileiro</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ja.md">日本語</a> ·
  <strong>简体中文</strong> ·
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

![Pollybase — 探索](../assets/data-workspace.png)

## 多个数据源，一个工作区。

Pollybase连接PostgreSQL和MongoDB数据库，并为应用提供内置存储。你可以浏览表、管理记录，并通过集群API为应用授予限定权限范围的访问。

- **连接.** 接入RDS、Neon、Supabase和MongoDB Atlas上的兼容数据库。
- **构建.** 创建PollyDB分区，用于存储JSON记录和具有明确数据类型的PostgreSQL表。
- **探索.** 浏览数据、比较表结构、编辑支持的记录并导入CSV文件。
- **组织.** 在工作区中配置PostgreSQL分片和复制策略。

## Pollybase如何连接各个部分

```mermaid
flowchart TB
    workspace["工作区"] --> web["Next.js应用"]
    app["应用服务器"] -->|"Cluster API"| web
    web --> engine["Go服务"]
    web --> control["控制平面PostgreSQL"]
    engine --> control
    engine --> postgres["外部PostgreSQL"]
    engine --> mongodb["外部MongoDB"]
    engine --> storage["PollyDB存储"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **工作区.** Next.js界面整合数据浏览、集群配置和账户访问。
- **数据服务.** Go服务连接数据库适配器、集群API访问和策略工作流。
- **存储.** PostgreSQL保存控制平面数据和PollyDB数据；已连接的数据库仍位于各自的服务商处。

## 了解数据库的运行情况

在一个视图中查看连接延迟、事务活动和数据库健康状况。

![Pollybase — 了解数据库的运行情况](../assets/monitoring.png)

<details>
<summary><strong>查看日志与告警</strong></summary>

搜索API活动，按来源、时间和严重程度筛选事件。

![Pollybase — 查看日志与告警](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>查看存储与基础设施</strong></summary>

跟踪存储配额、管理PollyDB分区并配置网关连接池上限。

![Pollybase — 查看存储与基础设施](../assets/infrastructure.png)

</details>

### 技术栈

**Next.js · React · TypeScript · Go · PostgreSQL**

### 选择语言

这些翻译仅适用于本README。截图保留界面原始语言。

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>探索你的工作区 ↗</strong></a></p>

[参与贡献](../../CONTRIBUTING.md) · [行为准则](../../CODE_OF_CONDUCT.md) · [安全](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
