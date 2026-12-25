<p align="center">
  <a href="https://pollybase.vercel.app"><img src="../../public/pollybase-symbol-transparent.png" alt="Pollybase" width="112" height="112" /></a>
</p>

<h1 align="center">Pollybase</h1>
<p align="center"><strong>Các cơ sở dữ liệu của bạn. Một mặt phẳng điều khiển.</strong></p>
<p align="center">Kết nối các cơ sở dữ liệu bạn đang dùng. Xây dựng với PollyDB. Tập hợp dữ liệu và hoạt động vận hành trong một không gian làm việc.</p>

<p align="center">
  <a href="https://pollybase.vercel.app"><strong>Khám phá Pollybase ↗</strong></a> ·
  <a href="https://pollybase.vercel.app/docs">Tài liệu</a> ·
  <a href="../../CONTRIBUTING.md">Đóng góp</a>
</p>

<p align="center"><sub>Đang phát triển · Apache 2.0</sub></p>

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
  <strong>Tiếng Việt</strong> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bn.md">বাংলা</a> ·
  <a href="README.th.md">ไทย</a>
</p>

![Pollybase — Khám phá](../assets/data-workspace.png)

## Nhiều nguồn dữ liệu. Một nơi làm việc.

Pollybase kết nối PostgreSQL và MongoDB, đồng thời cung cấp bộ nhớ lưu trữ tích hợp cho ứng dụng. Duyệt bảng, quản lý bản ghi và cấp cho ứng dụng quyền truy cập có phạm vi giới hạn qua API cụm.

- **Kết nối.** Thêm các cơ sở dữ liệu tương thích trên RDS, Neon, Supabase và MongoDB Atlas.
- **Xây dựng.** Tạo phân vùng PollyDB cho bản ghi JSON và bảng PostgreSQL có kiểu dữ liệu xác định.
- **Khám phá.** Duyệt dữ liệu, so sánh lược đồ, sửa các bản ghi được hỗ trợ và nhập tệp CSV.
- **Tổ chức.** Cấu hình chính sách phân mảnh và sao chép PostgreSQL từ không gian làm việc.

## Cách các thành phần Pollybase kết nối

```mermaid
flowchart TB
    workspace["Không gian làm việc"] --> web["Ứng dụng Next.js"]
    app["Máy chủ ứng dụng"] -->|"Cluster API"| web
    web --> engine["Dịch vụ Go"]
    web --> control["PostgreSQL mặt phẳng điều khiển"]
    engine --> control
    engine --> postgres["PostgreSQL đã kết nối"]
    engine --> mongodb["MongoDB đã kết nối"]
    engine --> storage["Lưu trữ PollyDB"]

    classDef entry fill:#f4f1ff,stroke:#b4a6f5,color:#302452
    classDef core fill:#5941d9,stroke:#5941d9,color:#ffffff
    classDef data fill:#f8f9fc,stroke:#cbd1e0,color:#24324a
    class workspace,app entry
    class web,engine core
    class control,postgres,mongodb,storage data
```

- **Không gian làm việc.** Giao diện Next.js kết hợp khám phá dữ liệu, cấu hình cụm và truy cập tài khoản.
- **Dịch vụ dữ liệu.** Dịch vụ Go kết nối các bộ điều hợp cơ sở dữ liệu, quyền truy cập API cụm và quy trình chính sách.
- **Lưu trữ.** PostgreSQL lưu dữ liệu mặt phẳng điều khiển và dữ liệu PollyDB; các cơ sở dữ liệu được kết nối vẫn nằm tại nhà cung cấp của chúng.

## Nắm rõ hoạt động đang diễn ra

Theo dõi độ trễ kết nối, hoạt động giao dịch và tình trạng cơ sở dữ liệu trong một chế độ xem.

![Pollybase — Nắm rõ hoạt động đang diễn ra](../assets/monitoring.png)

<details>
<summary><strong>Xem nhật ký và cảnh báo</strong></summary>

Tìm kiếm hoạt động API và lọc sự kiện theo nguồn, thời gian và mức độ nghiêm trọng.

![Pollybase — Xem nhật ký và cảnh báo](../assets/logs-alerts.png)

</details>

<details>
<summary><strong>Xem lưu trữ và hạ tầng</strong></summary>

Theo dõi hạn mức lưu trữ, quản lý phân vùng PollyDB và cấu hình giới hạn nhóm kết nối của cổng.

![Pollybase — Xem lưu trữ và hạ tầng](../assets/infrastructure.png)

</details>

### Được xây dựng bằng

**Next.js · React · TypeScript · Go · PostgreSQL**

### Đọc bằng ngôn ngữ của bạn

Các bản dịch này chỉ áp dụng cho README này. Ảnh chụp màn hình giữ nguyên ngôn ngữ giao diện gốc.

---

<p align="center"><a href="https://pollybase.vercel.app"><strong>Khám phá không gian làm việc ↗</strong></a></p>

[Đóng góp](../../CONTRIBUTING.md) · [Quy tắc ứng xử](../../CODE_OF_CONDUCT.md) · [Bảo mật](../../SECURITY.md) · [Apache 2.0](../../LICENSE)
