<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Vos bases de données. Un seul plan de contrôle.</strong></p>
<p align="center">Connectez les bases que vous utilisez déjà. Créez avec PollyDB. Réunissez vos données et vos opérations dans un même espace de travail.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Découvrir Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Documentation</a> ·
  <a href="../../CONTRIBUTING.md">Contribuer</a>
</p>

<p align="center"><sub>En développement · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.pt-BR.md">Português brasileiro</a> ·
  <strong>Français</strong> ·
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

![Pollybase — Explorer](../assets/data-workspace.png)

## Plusieurs sources. Un seul espace de travail.

Pollybase connecte les bases PostgreSQL et MongoDB et propose un stockage intégré pour votre application. Explorez les tables, gérez les enregistrements et accordez des accès limités à votre application via les API de cluster.

- **Connecter.** Intégrez des bases compatibles hébergées sur RDS, Neon, Supabase et MongoDB Atlas.
- **Créer.** Créez des partitions PollyDB pour les documents JSON et les tables PostgreSQL typées.
- **Explorer.** Consultez les données, comparez les schémas, modifiez les enregistrements pris en charge et importez des fichiers CSV.
- **Organiser.** Configurez les politiques de partitionnement et de réplication PostgreSQL depuis votre espace de travail.

## Comment Pollybase s'articule

```mermaid
flowchart TB
    workspace["Espace de travail"] --> web["Application Next.js"]
    app["Serveur applicatif"] -->|"Cluster API"| web
    web --> engine["Service Go"]
    web --> control["PostgreSQL du plan de contrôle"]
    engine --> control
    engine --> postgres["PostgreSQL connecté"]
    engine --> mongodb["MongoDB connecté"]
    engine --> storage["Stockage PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Espace de travail.** L’interface Next.js réunit l’exploration des données, la configuration des clusters et l’accès au compte.
- **Service de données.** Le service Go relie les adaptateurs de bases de données, les accès aux API de cluster et les processus de gestion des politiques.
- **Stockage.** PostgreSQL héberge les données du plan de contrôle et le stockage PollyDB ; les bases connectées restent chez leurs fournisseurs.

## Comprenez ce qui se passe

Suivez la latence des connexions, l’activité des transactions et l’état des bases dans une seule vue.

![Pollybase — Comprenez ce qui se passe](../assets/monitoring.png)

<details>
<summary><strong>Voir les journaux et les alertes</strong></summary>

Recherchez l’activité des API et filtrez les événements par source, heure et gravité.

![Pollybase — Voir les journaux et les alertes](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Voir le stockage et l’infrastructure</strong></summary>

Suivez les quotas de stockage, gérez les partitions PollyDB et configurez les limites du pool de connexions de la passerelle.

![Pollybase — Voir le stockage et l’infrastructure](../assets/infrastructure.png)

</details>

### Développé avec

**Next.js · React · TypeScript · Go · PostgreSQL**

### Lire dans votre langue

Ces traductions concernent ce README. Les captures conservent la langue d’origine de l’interface.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Découvrez votre espace de travail ↗</strong></a></p>

[Contribuer](../../CONTRIBUTING.md) · [Code de conduite](../../CODE_OF_CONDUCT.md) · [Sécurité](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
