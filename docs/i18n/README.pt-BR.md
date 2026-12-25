<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Seus bancos de dados. Um só plano de controle.</strong></p>
<p align="center">Conecte os bancos de dados que você já usa. Desenvolva com PollyDB. Reúna dados e operações em um único espaço de trabalho.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Explorar Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Documentação</a> ·
  <a href="../../CONTRIBUTING.md">Contribuir</a>
</p>

<p align="center"><sub>Em desenvolvimento · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <strong>Português brasileiro</strong> ·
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

![Pollybase — Explore](../assets/data-workspace.png)

## Várias fontes. Um só lugar para trabalhar.

O Pollybase conecta bancos PostgreSQL e MongoDB e oferece armazenamento integrado para sua aplicação. Explore tabelas, gerencie registros e forneça acesso com escopo definido pelas APIs de cluster.

- **Conecte.** Integre bancos compatíveis do RDS, Neon, Supabase e MongoDB Atlas.
- **Desenvolva.** Crie partições PollyDB para registros JSON e tabelas PostgreSQL com tipos definidos.
- **Explore.** Consulte dados, compare esquemas, edite registros compatíveis e importe arquivos CSV.
- **Organize.** Configure políticas de sharding e replicação do PostgreSQL no seu espaço de trabalho.

## Como o Pollybase se conecta

```mermaid
flowchart TB
    workspace["Espaço de trabalho"] --> web["Aplicação Next.js"]
    app["Servidor da aplicação"] -->|"Cluster API"| web
    web --> engine["Serviço Go"]
    web --> control["PostgreSQL do plano de controle"]
    engine --> control
    engine --> postgres["PostgreSQL conectado"]
    engine --> mongodb["MongoDB conectado"]
    engine --> storage["Armazenamento PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Espaço de trabalho.** A interface Next.js reúne exploração de dados, configuração de clusters e acesso à conta.
- **Serviço de dados.** O serviço Go conecta adaptadores de bancos, acesso às APIs de cluster e fluxos de políticas.
- **Armazenamento.** O PostgreSQL mantém os dados do plano de controle e o armazenamento PollyDB; os bancos conectados continuam nos seus provedores.

## Saiba o que está acontecendo

Acompanhe latência de conexão, atividade de transações e integridade dos bancos em uma única visualização.

![Pollybase — Saiba o que está acontecendo](../assets/monitoring.png)

<details>
<summary><strong>Explorar logs e alertas</strong></summary>

Pesquise a atividade das APIs e filtre eventos por origem, horário e gravidade.

![Pollybase — Explorar logs e alertas](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Explorar armazenamento e infraestrutura</strong></summary>

Acompanhe as cotas de armazenamento, gerencie partições PollyDB e configure limites do pool de conexões do gateway.

![Pollybase — Explorar armazenamento e infraestrutura](../assets/infrastructure.png)

</details>

### Desenvolvido com

**Next.js · React · TypeScript · Go · PostgreSQL**

### Leia no seu idioma

Estas traduções abrangem este README. As capturas mantêm o idioma original da interface.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Explore seu espaço de trabalho ↗</strong></a></p>

[Contribuir](../../CONTRIBUTING.md) · [Código de conduta](../../CODE_OF_CONDUCT.md) · [Segurança](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
