-- Bỏ hình thức check-in bằng QR: lễ tân chỉ nhập mã hội viên thủ công.
-- Postgres không xóa được giá trị khỏi enum, nên đổi tên enum cũ, tạo enum mới rồi chuyển cột sang.
UPDATE "GymCheckIn" SET "method" = 'MANUAL' WHERE "method" = 'QR';

ALTER TYPE "CheckInMethod" RENAME TO "CheckInMethod_old";
CREATE TYPE "CheckInMethod" AS ENUM ('MANUAL');
ALTER TABLE "GymCheckIn" ALTER COLUMN "method" TYPE "CheckInMethod" USING ("method"::text::"CheckInMethod");
DROP TYPE "CheckInMethod_old";

ALTER TABLE "GymCheckIn" ALTER COLUMN "method" SET DEFAULT 'MANUAL';
