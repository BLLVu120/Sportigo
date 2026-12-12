-- Lưu lý do, người và thời điểm hủy buổi học lớp nhóm
ALTER TABLE "ClassSession" ADD COLUMN "cancelReason" VARCHAR(500),
ADD COLUMN "cancelledAt" TIMESTAMP(3),
ADD COLUMN "cancelledById" INTEGER;

ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
