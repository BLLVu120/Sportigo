# Sportigo

Nền tảng web quản lý hội viên, lớp học và thanh toán cho trung tâm thể thao.

Sportigo phục vụ bốn vai trò trong cùng một ứng dụng: hội viên đăng ký lớp và thanh toán trực tuyến, huấn luyện viên dạy buổi tập và điểm danh, lễ tân lo check-in và quầy tiếp đón, còn quản lý điều hành vận hành, nhân sự và tài chính.

## Tính năng

| Vai trò | Có thể làm gì |
| --- | --- |
| **Hội viên** | Xem lớp nhóm và gói tập, đăng ký lớp hoặc vào danh sách chờ, đặt khóa tập 1-1 với HLV, theo dõi giáo án, nạp ví và thanh toán bằng ví hoặc VNPay |
| **Huấn luyện viên** | Lịch dạy và điểm danh, học viên, khóa 1-1, giáo án và đánh giá tiến độ, đăng ký lịch rảnh, xin nghỉ |
| **Lễ tân** | Check-in hội viên, tạo hội viên mới, thu ngân, ca làm và phiếu lương |
| **Quản lý** | Tổng quan và báo cáo, môn thể thao, phòng tập, lớp, khóa và gói tập, lịch nhân viên và HLV, dạy thay, bảng lương, tài chính, nội dung website, khiếu nại |

Dùng chung: đăng nhập bằng email hoặc số điện thoại, xác minh email bằng OTP, đặt lại mật khẩu, thông báo.

## Công nghệ

- **Front-end:** React 19, TypeScript, Vite 6, React Router 7, TanStack Query 5
- **Back-end:** Node.js, Express 5, TypeScript, Prisma 6, PostgreSQL, Zod, JWT (access token và refresh token)
- **Tích hợp:** VNPay (thanh toán trực tuyến), Cloudinary (tải ảnh), OTP qua email
- **Kiểm thử:** Vitest, Supertest, Testing Library, Playwright
- **Công cụ:** ESLint, Prettier, Docker Compose, GitHub Actions, Swagger UI

## Cấu trúc dự án

```
BE/    REST API: Express + Prisma, chia theo module chức năng (bookings, payroll, finance, ...)
FE/    Ứng dụng web: React + Vite, trang chia theo vai trò (member, coach, staff, manager)
```

## Cài đặt và chạy

Yêu cầu: Node.js 22 và PostgreSQL (cài sẵn trên máy hoặc chạy bằng Docker Desktop).

### 1. Back-end

```bash
cd BE
cp .env.example .env          # rồi điền các giá trị
docker compose up -d          # PostgreSQL ở cổng 5432 (bỏ qua nếu đã cài sẵn PostgreSQL)
npm install
npm run db:generate           # sinh Prisma Client
npx prisma migrate deploy     # tạo bảng từ prisma/migrations
npm run db:seed:full          # xóa sạch và nạp dữ liệu mẫu cho mọi vai trò
npm run dev                   # http://localhost:3000
```

Tài liệu API (Swagger UI): http://localhost:3000/api-docs

`db:seed:full` xóa toàn bộ dữ liệu trước khi nạp lại, nên chỉ chạy được với cơ sở dữ liệu trên `localhost` (đặt `SEED_ALLOW_RESET=1` nếu thật sự muốn chạy ở nơi khác).

### 2. Front-end

```bash
cd FE
cp .env.example .env          # VITE_API_URL=http://localhost:3000/api
npm install
npm run dev                   # http://localhost:5173
```

### Tài khoản demo (chỉ có sau khi seed local)

| Vai trò | Email |
| --- | --- |
| Quản lý | `centermanager1@gmail.com` |
| Lễ tân | `letan1@gmail.com`, `letan2@gmail.com` |
| Huấn luyện viên | `coach1@gmail.com` … `coach8@gmail.com` |
| Hội viên | `member1@gmail.com` … `member16@gmail.com` |

Mật khẩu của mọi tài khoản: `12345678`.

## Kiểm thử

```bash
cd BE && npm test             # unit test và API test (Vitest + Supertest)
cd FE && npm test             # test component (Vitest + Testing Library)
cd FE && npm run test:e2e     # test end-to-end (Playwright)
```

GitHub Actions chạy kiểm tra kiểu, test và build production cho cả hai ứng dụng (kèm lint cho back-end) mỗi khi push hoặc mở pull request vào `main`.
