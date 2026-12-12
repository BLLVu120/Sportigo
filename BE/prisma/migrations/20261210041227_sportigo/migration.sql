-- DropForeignKey
ALTER TABLE "CoachAbsenceRequest" DROP CONSTRAINT "CoachAbsenceRequest_coachId_fkey";

-- DropForeignKey
ALTER TABLE "CoachAbsenceRequest" DROP CONSTRAINT "CoachAbsenceRequest_makeupSessionId_fkey";

-- DropForeignKey
ALTER TABLE "CoachAbsenceRequest" DROP CONSTRAINT "CoachAbsenceRequest_reviewedById_fkey";

-- DropForeignKey
ALTER TABLE "CoachAbsenceRequest" DROP CONSTRAINT "CoachAbsenceRequest_sessionId_fkey";

-- DropForeignKey
ALTER TABLE "PrivateCoachAbsenceRequest" DROP CONSTRAINT "PrivateCoachAbsenceRequest_coachId_fkey";

-- DropForeignKey
ALTER TABLE "PrivateCoachAbsenceRequest" DROP CONSTRAINT "PrivateCoachAbsenceRequest_reviewedById_fkey";

-- DropForeignKey
ALTER TABLE "PrivateCoachAbsenceRequest" DROP CONSTRAINT "PrivateCoachAbsenceRequest_scheduleId_fkey";

-- DropForeignKey
ALTER TABLE "PrivateCourseScheduleException" DROP CONSTRAINT "PrivateCourseScheduleException_newCoachId_fkey";

-- DropForeignKey
ALTER TABLE "PrivateCourseScheduleException" DROP CONSTRAINT "PrivateCourseScheduleException_newRoomId_fkey";

-- DropForeignKey
ALTER TABLE "RefundRequest" DROP CONSTRAINT "RefundRequest_paymentId_fkey";

-- AddForeignKey
ALTER TABLE "CoachAbsenceRequest" ADD CONSTRAINT "CoachAbsenceRequest_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "ClassSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAbsenceRequest" ADD CONSTRAINT "CoachAbsenceRequest_makeupSessionId_fkey" FOREIGN KEY ("makeupSessionId") REFERENCES "ClassSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAbsenceRequest" ADD CONSTRAINT "CoachAbsenceRequest_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAbsenceRequest" ADD CONSTRAINT "CoachAbsenceRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCoachAbsenceRequest" ADD CONSTRAINT "PrivateCoachAbsenceRequest_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "PrivateCourseSchedule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCoachAbsenceRequest" ADD CONSTRAINT "PrivateCoachAbsenceRequest_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCoachAbsenceRequest" ADD CONSTRAINT "PrivateCoachAbsenceRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseScheduleException" ADD CONSTRAINT "PrivateCourseScheduleException_newRoomId_fkey" FOREIGN KEY ("newRoomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseScheduleException" ADD CONSTRAINT "PrivateCourseScheduleException_newCoachId_fkey" FOREIGN KEY ("newCoachId") REFERENCES "Coach"("userId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "WorkoutPlanItemCompletion_privateCourseAttendanceId_workoutPlan" RENAME TO "WorkoutPlanItemCompletion_privateCourseAttendanceId_workout_key";
