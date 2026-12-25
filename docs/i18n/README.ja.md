<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../assets/pollybase-banner.png" alt="Pollybase — your databases, one control plane" width="100%" /></a>
</p>
<p align="center"><strong>データベースを、ひとつのコントロールプレーンに。</strong></p>
<p align="center">既存のデータベースを接続し、PollyDBで開発。データと運用をひとつのワークスペースにまとめます。</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Pollybaseを見る ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">ドキュメント</a> ·
  <a href="../../CONTRIBUTING.md">貢献する</a>
</p>

<p align="center"><sub>開発中 · Apache 2.0</sub></p>

<p align="center">
  <a href="../../README.md">English</a> ·
  <a href="README.fil.md">Filipino</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.pt-BR.md">Português brasileiro</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <strong>日本語</strong> ·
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

![Pollybase — 探索](../assets/data-workspace.png)

## 複数のデータソースを、ひとつの場所で。

PollybaseはPostgreSQLとMongoDBに接続し、アプリケーション向けのストレージも提供します。テーブルの閲覧やレコードの管理に加え、クラスターAPIを通じてアプリケーションにスコープ付きのアクセスを付与できます。

- **接続.** RDS、Neon、Supabase、MongoDB Atlas上の互換性のあるデータベースを接続。
- **開発.** JSONレコードと型付きPostgreSQLテーブル用のPollyDBパーティションを作成。
- **探索.** データの閲覧、スキーマの比較、対応レコードの編集、CSVのインポート。
- **構成.** ワークスペースからPostgreSQLのシャーディングとレプリケーションのポリシーを設定。

## Pollybaseの構成

![Pollybase — Pollybaseの構成](../assets/pollybase-architecture.png)

- **Pollybase Console.** ひとつのワークスペースでデータを探索し、クラスターを設定してアカウントへのアクセスを管理します。
- **Pollybase Data Engine.** データベースアダプターを接続し、クラスターAPIのリクエストを処理してトポロジーポリシーを適用します。
- **ストレージ.** PostgreSQLが管理データとPollyDBのデータを保持します。接続先のデータベースは各プロバイダーに残ります。

## 稼働状況をひと目で把握

接続レイテンシー、トランザクションの動き、データベースの状態をひとつの画面で確認できます。

![Pollybase — 稼働状況をひと目で把握](../assets/monitoring.png)

<details>
<summary><strong>ログとアラートを見る</strong></summary>

APIの動作を検索し、発生元、時刻、重要度でイベントを絞り込めます。

![Pollybase — ログとアラートを見る](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>ストレージとインフラを見る</strong></summary>

ストレージ枠の確認、PollyDBパーティションの管理、ゲートウェイの接続プール上限の設定ができます。

![Pollybase — ストレージとインフラを見る](../assets/infrastructure.png)

</details>

### 言語を選ぶ

翻訳の対象はこのREADMEです。スクリーンショットのUIは元の言語のままです。

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>ワークスペースを見る ↗</strong></a></p>

[貢献する](../../CONTRIBUTING.md) · [行動規範](../../CODE_OF_CONDUCT.md) · [セキュリティ](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
