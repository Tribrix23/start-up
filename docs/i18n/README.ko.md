<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>여러 데이터베이스를 하나의 제어 영역으로.</strong></p>
<p align="center">이미 사용 중인 데이터베이스를 연결하고 PollyDB로 개발하세요. 데이터와 운영을 하나의 워크스페이스에 모으세요.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Pollybase 살펴보기 ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">문서</a> ·
  <a href="../../CONTRIBUTING.md">기여하기</a>
</p>

<p align="center"><sub>개발 중 · Apache 2.0</sub></p>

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
  <a href="README.ru.md">Русский</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <strong>한국어</strong> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — 탐색](../assets/data-workspace.png)

## 다양한 데이터 소스, 하나의 작업 공간.

Pollybase는 PostgreSQL과 MongoDB 데이터베이스를 연결하고 애플리케이션용 내장 스토리지를 제공합니다. 테이블을 탐색하고 레코드를 관리하며 클러스터 API를 통해 애플리케이션에 범위가 제한된 접근 권한을 부여하세요.

- **연결.** RDS, Neon, Supabase, MongoDB Atlas의 호환 데이터베이스를 연결하세요.
- **개발.** JSON 레코드와 타입이 지정된 PostgreSQL 테이블을 위한 PollyDB 파티션을 만드세요.
- **탐색.** 데이터를 살펴보고 스키마를 비교하며 지원되는 레코드를 편집하고 CSV 파일을 가져오세요.
- **구성.** 워크스페이스에서 PostgreSQL 샤딩 및 복제 정책을 설정하세요.

## Pollybase 구성 요소

```mermaid
flowchart TB
    workspace["워크스페이스"] --> web["Next.js 애플리케이션"]
    app["애플리케이션 서버"] -->|"Cluster API"| web
    web --> engine["Go 서비스"]
    web --> control["제어 영역 PostgreSQL"]
    engine --> control
    engine --> postgres["연결된 PostgreSQL"]
    engine --> mongodb["연결된 MongoDB"]
    engine --> storage["PollyDB 스토리지"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **워크스페이스.** Next.js 인터페이스에서 데이터 탐색, 클러스터 구성, 계정 접근을 함께 관리합니다.
- **데이터 서비스.** Go 서비스가 데이터베이스 어댑터, 클러스터 API 접근, 정책 워크플로를 연결합니다.
- **스토리지.** PostgreSQL이 제어 영역 데이터와 PollyDB 데이터를 저장하며, 연결된 데이터베이스는 각 제공업체에 그대로 유지됩니다.

## 현재 상황을 한눈에 파악하세요

연결 지연 시간, 트랜잭션 활동, 데이터베이스 상태를 한 화면에서 확인하세요.

![Pollybase — 현재 상황을 한눈에 파악하세요](../assets/monitoring.png)

<details>
<summary><strong>로그와 알림 살펴보기</strong></summary>

API 활동을 검색하고 소스, 시간, 심각도별로 이벤트를 필터링하세요.

![Pollybase — 로그와 알림 살펴보기](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>스토리지와 인프라 살펴보기</strong></summary>

스토리지 할당량을 확인하고 PollyDB 파티션을 관리하며 게이트웨이 연결 풀 한도를 설정하세요.

![Pollybase — 스토리지와 인프라 살펴보기](../assets/infrastructure.png)

</details>

### 사용 기술

**Next.js · React · TypeScript · Go · PostgreSQL**

### 언어 선택

이 번역은 이 README에 적용됩니다. 스크린샷은 원래 인터페이스 언어를 유지합니다.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>워크스페이스 살펴보기 ↗</strong></a></p>

[기여하기](../../CONTRIBUTING.md) · [행동 강령](../../CODE_OF_CONDUCT.md) · [보안](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
