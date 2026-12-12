# Sportigo — Front-end

React 19 + Vite 6 + TypeScript, React Router 7, TanStack Query 5, lucide-react, Plus Jakarta Sans.

## Chạy

```bash
cp .env.example .env      # VITE_API_URL=http://localhost:3000/api
npm install
npm run dev               # http://localhost:5173 (BE phải cho phép CORS origin này)
npm run build             # tsc -b && vite build
npm run images            # sinh lại ảnh minh họa WebP vào src/assets/img
```

BE cần `APP_URL=http://localhost:5173` để VNPay trả về `/member/payments/result`.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `src/lib` | `api.ts` (fetch + refresh token cookie, chuẩn hóa `{success,data}`), `auth.tsx`, `hooks.ts`, `form.ts`, `format.ts`, `labels.ts`, `images.ts` |
| `src/components` | UI kit (`ui.tsx`), `BarChart`, `ImageUpload`, `OtpInput`, `Toast`, `Logo`, `ErrorBoundary` |
| `src/layouts` | `PublicLayout`, `AuthLayout` (split-screen), `AppShell` (sidebar theo vai trò, chặn route) |
| `src/pages/public` | Trang chủ (hero 4 cảnh, marquee cơ sở vật chất, lớp, gói, HLV), lớp nhóm, gói hội viên |
| `src/pages/auth` | Đăng nhập (email/SĐT), đăng ký, xác minh OTP, quên/đặt lại mật khẩu |
| `src/pages/member` | Tổng quan, lớp của tôi, khóa 1–1 (đặt ca), luyện tập, gói, ví, thanh toán VNPay/ví |
| `src/pages/coach` | Lịch dạy + điểm danh, học viên, khóa 1–1, giáo án, đánh giá, lịch rảnh, báo nghỉ |
| `src/pages/staff` | Check-in, hội viên, đăng ký hộ, thu ngân, ca làm, phiếu lương |
| `src/pages/manager` | Tổng quan, báo cáo, vận hành (môn/phòng/lớp/khóa/gói/chờ), nhân sự, lịch HLV, dạy thay, nghỉ dạy, ca lễ tân, lương, tài chính, nội dung website, cài đặt, khiếu nại |
| `src/styles` | `tokens.css` (màu, bo góc, bóng xanh), `base.css`, `components.css`, `layout.css`, `pages.css` |

## Tài khoản seed (BE)

`member1@gmail.com`, `coach1@gmail.com`, `letan1@gmail.com`, `centermanager1@gmail.com` — mật khẩu `12345678`.

## Ảnh

Ảnh trong `src/assets/img` là minh họa thể thao dạng pictogram sinh bằng `scripts/generate-images.mjs` (WebP ~500 KB tổng).
Thay bằng ảnh chụp thật chỉ cần giữ nguyên tên tệp. Ảnh do quản lý tải lên (môn, gói, nội dung trang chủ) luôn được ưu tiên hiển thị.

## Ghi chú

- `/ui-kit`: thư viện component (chỉ có ở `npm run dev`).
- Tài liệu rà soát giao diện: `docs/Sportigo-UI-Review.docx`.
