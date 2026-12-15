-- Cần cho ràng buộc EXCLUDE chống trùng ca làm (StaffShift_no_scheduled_overlap)
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- CreateEnum
CREATE TYPE "PayrollPeriodStatus" AS ENUM ('DRAFT', 'APPROVED');

-- CreateEnum
CREATE TYPE "PayrollItemKind" AS ENUM ('ALLOWANCE', 'DEDUCTION');

-- CreateEnum
CREATE TYPE "PrivateAttendanceStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'DISPUTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('PENDING_PAYMENT', 'ACTIVE', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "CheckInMethod" AS ENUM ('MANUAL');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'LOCKED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "CoachStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ON_LEAVE');

-- CreateEnum
CREATE TYPE "ClassStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED', 'CANCELLED', 'IN_PROGRESS', 'COMPLETED');

-- CreateEnum
CREATE TYPE "StaffShiftStatus" AS ENUM ('SCHEDULED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TimeClockAdjustmentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CoachAbsenceStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('AVAILABLE', 'MAINTENANCE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING', 'OFFERED', 'ACCEPTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WaitlistInvitationStatus" AS ENUM ('OFFERED', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'PAYMENT_FAILED', 'PAYMENT_EXPIRED', 'FULFILLED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AvailabilityStatus" AS ENUM ('AVAILABLE', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "AvailabilitySubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AvailabilityChangeStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('PENDING_PAYMENT', 'ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ScheduleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PrivateCourseOccurrenceAction" AS ENUM ('CANCELLED', 'RESCHEDULED');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('CART', 'PENDING_PAYMENT', 'PAID', 'EXPIRED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED');

-- CreateEnum
CREATE TYPE "OrderItemType" AS ENUM ('GROUP_CLASS', 'PRIVATE_COURSE', 'MEMBERSHIP', 'WALLET_TOP_UP');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');

-- CreateEnum
CREATE TYPE "PromoScope" AS ENUM ('ALL', 'GROUP_CLASS', 'PRIVATE_COURSE', 'MEMBERSHIP');

-- CreateEnum
CREATE TYPE "PromotionStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED');

-- CreateEnum
CREATE TYPE "PromotionReservationStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'RELEASED');

-- CreateEnum
CREATE TYPE "AssessmentMetricDirection" AS ENUM ('HIGHER_IS_BETTER', 'LOWER_IS_BETTER');

-- CreateEnum
CREATE TYPE "PaymentChannel" AS ENUM ('ONLINE', 'COUNTER', 'WALLET');

-- CreateEnum
CREATE TYPE "WalletTransactionType" AS ENUM ('TOP_UP_CREDIT', 'REFUND_CREDIT', 'ORDER_DEBIT', 'ORDER_DEBIT_REVERSAL');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AdjustmentType" AS ENUM ('REFUND', 'SURCHARGE', 'DISCOUNT', 'CORRECTION');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "PlanAssignmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Role" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20),
    "passwordHash" TEXT NOT NULL,
    "displayName" VARCHAR(100) NOT NULL,
    "avatarUrl" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "roleId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "emailVerifiedAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailVerificationToken" (
    "id" SERIAL NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailChangeRequest" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "newEmail" VARCHAR(255) NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" SERIAL NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" SERIAL NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Member" (
    "userId" INTEGER NOT NULL,
    "memberCode" VARCHAR(30) NOT NULL,
    "trainingGoal" VARCHAR(500),
    "dateOfBirth" DATE,
    "gender" VARCHAR(20),
    "emergencyContact" VARCHAR(100),
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Coach" (
    "userId" INTEGER NOT NULL,
    "coachCode" VARCHAR(30) NOT NULL,
    "bio" TEXT,
    "status" "CoachStatus" NOT NULL DEFAULT 'ACTIVE',
    "hiredAt" DATE,

    CONSTRAINT "Coach_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Receptionist" (
    "userId" INTEGER NOT NULL,
    "staffCode" VARCHAR(30) NOT NULL,
    "hiredAt" DATE,

    CONSTRAINT "Receptionist_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "CoachSport" (
    "coachId" INTEGER NOT NULL,
    "sportId" INTEGER NOT NULL,

    CONSTRAINT "CoachSport_pkey" PRIMARY KEY ("coachId","sportId")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "content" TEXT NOT NULL,
    "type" VARCHAR(40) NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "actorId" INTEGER,
    "action" VARCHAR(80) NOT NULL,
    "entityType" VARCHAR(80) NOT NULL,
    "entityId" VARCHAR(80) NOT NULL,
    "oldData" JSONB,
    "newData" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sport" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "passingScore" DECIMAL(5,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LandingFacility" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" VARCHAR(300),
    "imageUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LandingFacility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "hotline" VARCHAR(40) NOT NULL,
    "openingHours" VARCHAR(120) NOT NULL,
    "location" VARCHAR(160) NOT NULL,
    "brandDescription" TEXT NOT NULL,
    "authPromotionTitle" VARCHAR(200),
    "authPromotionDescription" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CenterSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "minimumShifts" INTEGER NOT NULL DEFAULT 20,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CenterSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupClass" (
    "id" SERIAL NOT NULL,
    "sportId" INTEGER NOT NULL,
    "coachId" INTEGER NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "capacity" INTEGER NOT NULL,
    "totalSessions" INTEGER,
    "sessionsPerWeek" INTEGER,
    "tuitionFee" DECIMAL(12,2) NOT NULL,
    "registrationOpenAt" TIMESTAMP(3) NOT NULL,
    "registrationCloseAt" TIMESTAMP(3) NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "ClassStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GroupClass_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "location" VARCHAR(160),
    "imageUrl" TEXT,
    "status" "RoomStatus" NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassSession" (
    "id" SERIAL NOT NULL,
    "classId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "status" "SessionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "coachId" INTEGER,
    "replacedCoachId" INTEGER,
    "coachChangeReason" VARCHAR(300),
    "coachChangedById" INTEGER,
    "coachChangedAt" TIMESTAMP(3),
    "coachAbsent" BOOLEAN NOT NULL DEFAULT false,
    "cancelReason" VARCHAR(500),
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" INTEGER,

    CONSTRAINT "ClassSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffShift" (
    "id" SERIAL NOT NULL,
    "staffId" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" "StaffShiftStatus" NOT NULL DEFAULT 'SCHEDULED',
    "note" VARCHAR(300),
    "cancelReason" VARCHAR(300),
    "clockInAt" TIMESTAMP(3),
    "clockOutAt" TIMESTAMP(3),
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollCompensation" (
    "id" SERIAL NOT NULL,
    "staffId" INTEGER NOT NULL,
    "baseSalary" DECIMAL(14,0) NOT NULL,
    "effectiveFromMonth" VARCHAR(7) NOT NULL,
    "effectiveToMonth" VARCHAR(7),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollCompensation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollRecurringItem" (
    "id" SERIAL NOT NULL,
    "staffId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "kind" "PayrollItemKind" NOT NULL,
    "amount" DECIMAL(14,0) NOT NULL,
    "effectiveFromMonth" VARCHAR(7) NOT NULL,
    "effectiveToMonth" VARCHAR(7),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollRecurringItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollPeriod" (
    "id" SERIAL NOT NULL,
    "month" VARCHAR(7) NOT NULL,
    "status" "PayrollPeriodStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" INTEGER NOT NULL,
    "approvedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3),

    CONSTRAINT "PayrollPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollEntry" (
    "id" SERIAL NOT NULL,
    "periodId" INTEGER NOT NULL,
    "staffId" INTEGER NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "staffName" VARCHAR(100) NOT NULL,
    "staffCode" VARCHAR(30),
    "baseSalary" DECIMAL(14,0) NOT NULL,
    "scheduledUnits" INTEGER NOT NULL,
    "absentUnits" INTEGER NOT NULL,
    "absenceDeduction" DECIMAL(14,0) NOT NULL,
    "makeupCredit" DECIMAL(14,0) NOT NULL,
    "allowanceTotal" DECIMAL(14,0) NOT NULL,
    "deductionTotal" DECIMAL(14,0) NOT NULL,
    "netAmount" DECIMAL(14,0) NOT NULL,
    "lineItems" JSONB NOT NULL,
    "workEvidence" JSONB NOT NULL,
    "reviewIssues" JSONB NOT NULL,

    CONSTRAINT "PayrollEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollMakeupCredit" (
    "id" SERIAL NOT NULL,
    "entryId" INTEGER NOT NULL,
    "staffId" INTEGER NOT NULL,
    "sourceKind" VARCHAR(20) NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "amount" DECIMAL(14,0) NOT NULL,

    CONSTRAINT "PayrollMakeupCredit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachAbsenceRequest" (
    "id" SERIAL NOT NULL,
    "sessionId" INTEGER NOT NULL,
    "coachId" INTEGER NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "status" "CoachAbsenceStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedById" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "reviewReason" VARCHAR(300),
    "makeupSessionId" INTEGER,
    "makeupCreatedAt" TIMESTAMP(3),

    CONSTRAINT "CoachAbsenceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateCoachAbsenceRequest" (
    "id" SERIAL NOT NULL,
    "scheduleId" INTEGER NOT NULL,
    "sessionDate" DATE NOT NULL,
    "coachId" INTEGER NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "status" "CoachAbsenceStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "originalStartsAt" TIMESTAMP(3) NOT NULL,
    "originalEndsAt" TIMESTAMP(3) NOT NULL,
    "reviewedById" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "reviewReason" VARCHAR(300),
    "makeupStartsAt" TIMESTAMP(3),
    "makeupEndsAt" TIMESTAMP(3),
    "makeupRoomId" INTEGER,
    "makeupCoachId" INTEGER,
    "makeupCreatedAt" TIMESTAMP(3),

    CONSTRAINT "PrivateCoachAbsenceRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeClockAdjustment" (
    "id" SERIAL NOT NULL,
    "shiftId" INTEGER NOT NULL,
    "requestedById" INTEGER NOT NULL,
    "clockInAt" TIMESTAMP(3),
    "clockOutAt" TIMESTAMP(3),
    "oldClockInAt" TIMESTAMP(3),
    "oldClockOutAt" TIMESTAMP(3),
    "reason" VARCHAR(300) NOT NULL,
    "status" "TimeClockAdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeClockAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduleChange" (
    "id" SERIAL NOT NULL,
    "classSessionId" INTEGER NOT NULL,
    "changedById" INTEGER NOT NULL,
    "oldStartsAt" TIMESTAMP(3) NOT NULL,
    "newStartsAt" TIMESTAMP(3) NOT NULL,
    "oldRoomId" INTEGER,
    "newRoomId" INTEGER,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScheduleChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassRegistration" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "classId" INTEGER NOT NULL,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "price" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "ClassRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassWaitlist" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "classId" INTEGER NOT NULL,
    "status" "WaitlistStatus" NOT NULL DEFAULT 'WAITING',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "offeredAt" TIMESTAMP(3),
    "offerExpiresAt" TIMESTAMP(3),

    CONSTRAINT "ClassWaitlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassWaitlistInvitation" (
    "id" SERIAL NOT NULL,
    "waitlistId" INTEGER NOT NULL,
    "status" "WaitlistInvitationStatus" NOT NULL DEFAULT 'OFFERED',
    "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "respondedAt" TIMESTAMP(3),
    "orderId" INTEGER,
    "failureReason" VARCHAR(40),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassWaitlistInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SessionAttendance" (
    "id" SERIAL NOT NULL,
    "registrationId" INTEGER NOT NULL,
    "classSessionId" INTEGER NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "markedById" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateCourse" (
    "id" SERIAL NOT NULL,
    "sportId" INTEGER NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "totalSessions" INTEGER NOT NULL,
    "sessionDurationMinutes" INTEGER NOT NULL,
    "validityDays" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "status" "CourseStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PrivateCourse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachPrivateCourse" (
    "coachId" INTEGER NOT NULL,
    "privateCourseId" INTEGER NOT NULL,
    "customPrice" DECIMAL(12,2),
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CoachPrivateCourse_pkey" PRIMARY KEY ("coachId","privateCourseId")
);

-- CreateTable
CREATE TABLE "CoachAvailability" (
    "id" SERIAL NOT NULL,
    "coachId" INTEGER NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TIME(6) NOT NULL,
    "endTime" TIME(6) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "status" "AvailabilityStatus" NOT NULL DEFAULT 'AVAILABLE',

    CONSTRAINT "CoachAvailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachAvailabilitySubmission" (
    "id" SERIAL NOT NULL,
    "coachId" INTEGER NOT NULL,
    "month" DATE NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" "AvailabilitySubmissionStatus" NOT NULL DEFAULT 'DRAFT',
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" INTEGER,
    "rejectionReason" VARCHAR(500),
    "copiedFromId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CoachAvailabilitySubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachAvailabilitySelection" (
    "id" SERIAL NOT NULL,
    "submissionId" INTEGER NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "shiftCode" VARCHAR(20) NOT NULL,
    "isAssigned" BOOLEAN NOT NULL DEFAULT false,
    "approvedAvailabilityId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoachAvailabilitySelection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachAvailabilityChangeRequest" (
    "id" SERIAL NOT NULL,
    "coachId" INTEGER NOT NULL,
    "submissionId" INTEGER NOT NULL,
    "oldDayOfWeek" INTEGER NOT NULL,
    "oldShiftCode" VARCHAR(20) NOT NULL,
    "newDayOfWeek" INTEGER NOT NULL,
    "newShiftCode" VARCHAR(20) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" "AvailabilityChangeStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" INTEGER,
    "rejectionReason" VARCHAR(500),
    "affectedSummary" JSONB,

    CONSTRAINT "CoachAvailabilityChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateCourseEnrollment" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "privateCourseId" INTEGER NOT NULL,
    "coachId" INTEGER NOT NULL,
    "purchasedSessions" INTEGER NOT NULL,
    "remainingSessions" INTEGER NOT NULL,
    "purchasedPrice" DECIMAL(12,2) NOT NULL,
    "startDate" DATE NOT NULL,
    "expiryDate" DATE NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateCourseEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateCourseSchedule" (
    "id" SERIAL NOT NULL,
    "enrollmentId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TIME(6) NOT NULL,
    "endTime" TIME(6) NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE NOT NULL,
    "status" "ScheduleStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "PrivateCourseSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateCourseScheduleException" (
    "id" SERIAL NOT NULL,
    "scheduleId" INTEGER NOT NULL,
    "sessionDate" DATE NOT NULL,
    "action" "PrivateCourseOccurrenceAction" NOT NULL,
    "rescheduledStartsAt" TIMESTAMP(3),
    "rescheduledEndsAt" TIMESTAMP(3),
    "newRoomId" INTEGER,
    "newCoachId" INTEGER,
    "reason" VARCHAR(500) NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateCourseScheduleException_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PrivateCourseAttendance" (
    "id" SERIAL NOT NULL,
    "scheduleId" INTEGER NOT NULL,
    "sessionDate" DATE NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "markedById" INTEGER NOT NULL,
    "status" "PrivateAttendanceStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "confirmedAt" TIMESTAMP(3),
    "disputeReason" VARCHAR(500),
    "resolvedById" INTEGER,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNote" VARCHAR(500),

    CONSTRAINT "PrivateCourseAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipPlan" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "durationMonths" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "status" "CourseStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembershipPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MemberSubscription" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "planId" INTEGER NOT NULL,
    "price" DECIMAL(12,2) NOT NULL,
    "startDate" DATE,
    "endDate" DATE,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
    "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MemberSubscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GymCheckIn" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "subscriptionId" INTEGER NOT NULL,
    "checkedInById" INTEGER NOT NULL,
    "method" "CheckInMethod" NOT NULL DEFAULT 'MANUAL',
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GymCheckIn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportRequest" (
    "id" SERIAL NOT NULL,
    "requesterId" INTEGER NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "status" "RequestStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SupportRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportMessage" (
    "id" SERIAL NOT NULL,
    "requestId" INTEGER NOT NULL,
    "senderId" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "attachmentUrl" TEXT,
    "isInternal" BOOLEAN NOT NULL DEFAULT false,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestAssignment" (
    "id" SERIAL NOT NULL,
    "requestId" INTEGER NOT NULL,
    "assignedToId" INTEGER NOT NULL,
    "assignedById" INTEGER NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassignedAt" TIMESTAMP(3),
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,

    CONSTRAINT "RequestAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceOrder" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "promotionId" INTEGER,
    "orderNumber" VARCHAR(40) NOT NULL,
    "originalAmount" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "finalAmount" DECIMAL(12,2) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'CART',
    "expiresAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "classRegistrationId" INTEGER,
    "privateEnrollmentId" INTEGER,
    "memberSubscriptionId" INTEGER,
    "itemType" "OrderItemType" NOT NULL,
    "itemNameSnapshot" VARCHAR(200) NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "finalAmount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Promotion" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "discountType" "DiscountType" NOT NULL,
    "discountValue" DECIMAL(12,2) NOT NULL,
    "maxDiscount" DECIMAL(12,2),
    "minOrderAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "applicableType" "PromoScope" NOT NULL DEFAULT 'ALL',
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "totalUsageLimit" INTEGER,
    "perMemberLimit" INTEGER,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "status" "PromotionStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Promotion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionReservation" (
    "id" SERIAL NOT NULL,
    "promotionId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "orderId" INTEGER NOT NULL,
    "status" "PromotionReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromotionReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PromotionUsage" (
    "id" SERIAL NOT NULL,
    "promotionId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "orderId" INTEGER NOT NULL,
    "usedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PromotionUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentMethod" (
    "id" SERIAL NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "isOnline" BOOLEAN NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "PaymentMethod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "paymentMethodId" INTEGER NOT NULL,
    "collectedById" INTEGER,
    "reference" VARCHAR(80) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "channel" "PaymentChannel" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OnlineTransaction" (
    "id" SERIAL NOT NULL,
    "paymentId" INTEGER NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "providerTransactionId" VARCHAR(120),
    "requestPayload" JSONB,
    "responsePayload" JSONB,
    "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "OnlineTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "invoiceNumber" VARCHAR(50) NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discountAmount" DECIMAL(12,2) NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wallet" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "balance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletTransaction" (
    "id" SERIAL NOT NULL,
    "walletId" INTEGER NOT NULL,
    "createdById" INTEGER,
    "type" "WalletTransactionType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "balanceBefore" DECIMAL(12,2) NOT NULL,
    "balanceAfter" DECIMAL(12,2) NOT NULL,
    "referenceType" VARCHAR(60) NOT NULL,
    "referenceId" VARCHAR(100) NOT NULL,
    "idempotencyKey" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAdjustment" (
    "id" SERIAL NOT NULL,
    "paymentId" INTEGER NOT NULL,
    "orderItemId" INTEGER,
    "refundRequestId" INTEGER,
    "createdById" INTEGER NOT NULL,
    "type" "AdjustmentType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefundRequest" (
    "id" SERIAL NOT NULL,
    "paymentId" INTEGER,
    "orderItemId" INTEGER NOT NULL,
    "memberId" INTEGER NOT NULL,
    "reviewedById" INTEGER,
    "requestedAmount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "completedAt" TIMESTAMP(3),
    "approvedAmount" DECIMAL(12,2),

    CONSTRAINT "RefundRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlan" (
    "id" SERIAL NOT NULL,
    "sportId" INTEGER NOT NULL,
    "createdById" INTEGER NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "level" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "durationWeeks" INTEGER,
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkoutPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlanItem" (
    "id" SERIAL NOT NULL,
    "workoutPlanId" INTEGER NOT NULL,
    "weekNumber" INTEGER NOT NULL,
    "sessionNumber" INTEGER NOT NULL,
    "itemOrder" INTEGER NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "content" TEXT NOT NULL,
    "durationMinutes" INTEGER,
    "sets" INTEGER,
    "repetitions" INTEGER,
    "intensity" VARCHAR(40),
    "note" TEXT,

    CONSTRAINT "WorkoutPlanItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanPrivateEnrollment" (
    "id" SERIAL NOT NULL,
    "enrollmentId" INTEGER NOT NULL,
    "workoutPlanId" INTEGER NOT NULL,
    "assignedById" INTEGER NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "PlanAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',

    CONSTRAINT "PlanPrivateEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlanItemCompletion" (
    "id" SERIAL NOT NULL,
    "planAssignmentId" INTEGER NOT NULL,
    "workoutPlanItemId" INTEGER NOT NULL,
    "privateCourseAttendanceId" INTEGER NOT NULL,
    "completedById" INTEGER NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" VARCHAR(500),

    CONSTRAINT "WorkoutPlanItemCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgressAssessment" (
    "id" SERIAL NOT NULL,
    "memberId" INTEGER NOT NULL,
    "coachId" INTEGER NOT NULL,
    "classRegistrationId" INTEGER,
    "privateEnrollmentId" INTEGER,
    "classSessionId" INTEGER,
    "privateCourseAttendanceId" INTEGER,
    "assessmentDate" DATE NOT NULL,
    "score" DECIMAL(5,2),
    "metrics" JSONB,
    "coachComment" TEXT NOT NULL,
    "recommendation" TEXT,
    "nextAssessmentDate" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProgressAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentMetricDefinition" (
    "id" SERIAL NOT NULL,
    "sportId" INTEGER NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "unit" VARCHAR(30) NOT NULL,
    "minValue" DECIMAL(10,2) NOT NULL,
    "maxValue" DECIMAL(10,2) NOT NULL,
    "direction" "AssessmentMetricDirection" NOT NULL DEFAULT 'HIGHER_IS_BETTER',
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssessmentMetricDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssessmentMetricValue" (
    "id" SERIAL NOT NULL,
    "assessmentId" INTEGER NOT NULL,
    "definitionId" INTEGER NOT NULL,
    "value" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "AssessmentMetricValue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE INDEX "User_roleId_status_idx" ON "User"("roleId", "status");

-- CreateIndex
CREATE INDEX "User_deletedAt_idx" ON "User"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailVerificationToken_tokenHash_key" ON "EmailVerificationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailVerificationToken_userId_expiresAt_idx" ON "EmailVerificationToken"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailChangeRequest_tokenHash_key" ON "EmailChangeRequest"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailChangeRequest_userId_expiresAt_idx" ON "EmailChangeRequest"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_expiresAt_idx" ON "PasswordResetToken"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_expiresAt_idx" ON "RefreshToken"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Member_memberCode_key" ON "Member"("memberCode");

-- CreateIndex
CREATE UNIQUE INDEX "Coach_coachCode_key" ON "Coach"("coachCode");

-- CreateIndex
CREATE UNIQUE INDEX "Receptionist_staffCode_key" ON "Receptionist"("staffCode");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Sport_name_key" ON "Sport"("name");

-- CreateIndex
CREATE INDEX "LandingFacility_isActive_sortOrder_idx" ON "LandingFacility"("isActive", "sortOrder");

-- CreateIndex
CREATE INDEX "GroupClass_sportId_coachId_status_idx" ON "GroupClass"("sportId", "coachId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Room_code_key" ON "Room"("code");

-- CreateIndex
CREATE INDEX "ClassSession_classId_startsAt_idx" ON "ClassSession"("classId", "startsAt");

-- CreateIndex
CREATE INDEX "ClassSession_roomId_startsAt_endsAt_idx" ON "ClassSession"("roomId", "startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "ClassSession_coachId_startsAt_idx" ON "ClassSession"("coachId", "startsAt");

-- CreateIndex
CREATE INDEX "StaffShift_staffId_startsAt_idx" ON "StaffShift"("staffId", "startsAt");

-- CreateIndex
CREATE INDEX "StaffShift_startsAt_idx" ON "StaffShift"("startsAt");

-- CreateIndex
CREATE INDEX "PayrollCompensation_staffId_effectiveToMonth_idx" ON "PayrollCompensation"("staffId", "effectiveToMonth");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollCompensation_staffId_effectiveFromMonth_key" ON "PayrollCompensation"("staffId", "effectiveFromMonth");

-- CreateIndex
CREATE INDEX "PayrollRecurringItem_staffId_effectiveFromMonth_effectiveTo_idx" ON "PayrollRecurringItem"("staffId", "effectiveFromMonth", "effectiveToMonth");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollPeriod_month_key" ON "PayrollPeriod"("month");

-- CreateIndex
CREATE INDEX "PayrollEntry_staffId_periodId_idx" ON "PayrollEntry"("staffId", "periodId");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollEntry_periodId_staffId_key" ON "PayrollEntry"("periodId", "staffId");

-- CreateIndex
CREATE INDEX "PayrollMakeupCredit_staffId_idx" ON "PayrollMakeupCredit"("staffId");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollMakeupCredit_sourceKind_sourceId_key" ON "PayrollMakeupCredit"("sourceKind", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "CoachAbsenceRequest_sessionId_key" ON "CoachAbsenceRequest"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "CoachAbsenceRequest_makeupSessionId_key" ON "CoachAbsenceRequest"("makeupSessionId");

-- CreateIndex
CREATE INDEX "CoachAbsenceRequest_status_requestedAt_idx" ON "CoachAbsenceRequest"("status", "requestedAt");

-- CreateIndex
CREATE INDEX "PrivateCoachAbsenceRequest_status_requestedAt_idx" ON "PrivateCoachAbsenceRequest"("status", "requestedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PrivateCoachAbsenceRequest_scheduleId_sessionDate_key" ON "PrivateCoachAbsenceRequest"("scheduleId", "sessionDate");

-- CreateIndex
CREATE INDEX "TimeClockAdjustment_status_createdAt_idx" ON "TimeClockAdjustment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "TimeClockAdjustment_shiftId_status_idx" ON "TimeClockAdjustment"("shiftId", "status");

-- CreateIndex
CREATE INDEX "ClassRegistration_classId_status_idx" ON "ClassRegistration"("classId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ClassRegistration_memberId_classId_key" ON "ClassRegistration"("memberId", "classId");

-- CreateIndex
CREATE INDEX "ClassWaitlist_classId_status_joinedAt_idx" ON "ClassWaitlist"("classId", "status", "joinedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ClassWaitlist_memberId_classId_key" ON "ClassWaitlist"("memberId", "classId");

-- CreateIndex
CREATE UNIQUE INDEX "ClassWaitlistInvitation_orderId_key" ON "ClassWaitlistInvitation"("orderId");

-- CreateIndex
CREATE INDEX "ClassWaitlistInvitation_waitlistId_createdAt_idx" ON "ClassWaitlistInvitation"("waitlistId", "createdAt");

-- CreateIndex
CREATE INDEX "ClassWaitlistInvitation_status_expiresAt_idx" ON "ClassWaitlistInvitation"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "SessionAttendance_classSessionId_idx" ON "SessionAttendance"("classSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "SessionAttendance_registrationId_classSessionId_key" ON "SessionAttendance"("registrationId", "classSessionId");

-- CreateIndex
CREATE INDEX "PrivateCourse_sportId_status_idx" ON "PrivateCourse"("sportId", "status");

-- CreateIndex
CREATE INDEX "CoachAvailability_coachId_dayOfWeek_effectiveFrom_idx" ON "CoachAvailability"("coachId", "dayOfWeek", "effectiveFrom");

-- CreateIndex
CREATE INDEX "CoachAvailabilitySubmission_month_status_submittedAt_idx" ON "CoachAvailabilitySubmission"("month", "status", "submittedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CoachAvailabilitySubmission_coachId_month_key" ON "CoachAvailabilitySubmission"("coachId", "month");

-- CreateIndex
CREATE INDEX "CoachAvailabilitySelection_approvedAvailabilityId_idx" ON "CoachAvailabilitySelection"("approvedAvailabilityId");

-- CreateIndex
CREATE UNIQUE INDEX "CoachAvailabilitySelection_submissionId_dayOfWeek_shiftCode_key" ON "CoachAvailabilitySelection"("submissionId", "dayOfWeek", "shiftCode");

-- CreateIndex
CREATE INDEX "CoachAvailabilityChangeRequest_coachId_status_submittedAt_idx" ON "CoachAvailabilityChangeRequest"("coachId", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "CoachAvailabilityChangeRequest_submissionId_idx" ON "CoachAvailabilityChangeRequest"("submissionId");

-- CreateIndex
CREATE INDEX "PrivateCourseEnrollment_memberId_status_expiryDate_idx" ON "PrivateCourseEnrollment"("memberId", "status", "expiryDate");

-- CreateIndex
CREATE INDEX "PrivateCourseEnrollment_coachId_status_idx" ON "PrivateCourseEnrollment"("coachId", "status");

-- CreateIndex
CREATE INDEX "PrivateCourseSchedule_roomId_dayOfWeek_startTime_endTime_idx" ON "PrivateCourseSchedule"("roomId", "dayOfWeek", "startTime", "endTime");

-- CreateIndex
CREATE UNIQUE INDEX "PrivateCourseSchedule_enrollmentId_dayOfWeek_startTime_key" ON "PrivateCourseSchedule"("enrollmentId", "dayOfWeek", "startTime");

-- CreateIndex
CREATE INDEX "PrivateCourseScheduleException_sessionDate_action_idx" ON "PrivateCourseScheduleException"("sessionDate", "action");

-- CreateIndex
CREATE UNIQUE INDEX "PrivateCourseScheduleException_scheduleId_sessionDate_key" ON "PrivateCourseScheduleException"("scheduleId", "sessionDate");

-- CreateIndex
CREATE INDEX "PrivateCourseAttendance_markedById_completedAt_idx" ON "PrivateCourseAttendance"("markedById", "completedAt");

-- CreateIndex
CREATE INDEX "PrivateCourseAttendance_status_completedAt_idx" ON "PrivateCourseAttendance"("status", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PrivateCourseAttendance_scheduleId_sessionDate_key" ON "PrivateCourseAttendance"("scheduleId", "sessionDate");

-- CreateIndex
CREATE INDEX "MembershipPlan_status_durationMonths_idx" ON "MembershipPlan"("status", "durationMonths");

-- CreateIndex
CREATE INDEX "MemberSubscription_memberId_status_endDate_idx" ON "MemberSubscription"("memberId", "status", "endDate");

-- CreateIndex
CREATE INDEX "GymCheckIn_memberId_checkedInAt_idx" ON "GymCheckIn"("memberId", "checkedInAt");

-- CreateIndex
CREATE INDEX "GymCheckIn_checkedInAt_idx" ON "GymCheckIn"("checkedInAt");

-- CreateIndex
CREATE INDEX "SupportRequest_requesterId_status_idx" ON "SupportRequest"("requesterId", "status");

-- CreateIndex
CREATE INDEX "SupportMessage_requestId_sentAt_idx" ON "SupportMessage"("requestId", "sentAt");

-- CreateIndex
CREATE INDEX "RequestAssignment_requestId_status_idx" ON "RequestAssignment"("requestId", "status");

-- CreateIndex
CREATE INDEX "RequestAssignment_assignedToId_status_idx" ON "RequestAssignment"("assignedToId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceOrder_orderNumber_key" ON "ServiceOrder"("orderNumber");

-- CreateIndex
CREATE INDEX "ServiceOrder_memberId_status_createdAt_idx" ON "ServiceOrder"("memberId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_privateEnrollmentId_key" ON "OrderItem"("privateEnrollmentId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_memberSubscriptionId_key" ON "OrderItem"("memberSubscriptionId");

-- CreateIndex
CREATE INDEX "OrderItem_orderId_idx" ON "OrderItem"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Promotion_code_key" ON "Promotion"("code");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionReservation_orderId_key" ON "PromotionReservation"("orderId");

-- CreateIndex
CREATE INDEX "PromotionReservation_promotionId_status_expiresAt_idx" ON "PromotionReservation"("promotionId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "PromotionReservation_promotionId_memberId_status_expiresAt_idx" ON "PromotionReservation"("promotionId", "memberId", "status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PromotionUsage_orderId_key" ON "PromotionUsage"("orderId");

-- CreateIndex
CREATE INDEX "PromotionUsage_promotionId_memberId_idx" ON "PromotionUsage"("promotionId", "memberId");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentMethod_code_key" ON "PaymentMethod"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reference_key" ON "Payment"("reference");

-- CreateIndex
CREATE INDEX "Payment_orderId_status_idx" ON "Payment"("orderId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineTransaction_paymentId_key" ON "OnlineTransaction"("paymentId");

-- CreateIndex
CREATE UNIQUE INDEX "OnlineTransaction_providerTransactionId_key" ON "OnlineTransaction"("providerTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_orderId_key" ON "Invoice"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_invoiceNumber_key" ON "Invoice"("invoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_memberId_key" ON "Wallet"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "WalletTransaction_idempotencyKey_key" ON "WalletTransaction"("idempotencyKey");

-- CreateIndex
CREATE INDEX "WalletTransaction_walletId_createdAt_idx" ON "WalletTransaction"("walletId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentAdjustment_paymentId_createdAt_idx" ON "PaymentAdjustment"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentAdjustment_orderItemId_createdAt_idx" ON "PaymentAdjustment"("orderItemId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentAdjustment_refundRequestId_idx" ON "PaymentAdjustment"("refundRequestId");

-- CreateIndex
CREATE INDEX "RefundRequest_paymentId_status_idx" ON "RefundRequest"("paymentId", "status");

-- CreateIndex
CREATE INDEX "RefundRequest_orderItemId_status_idx" ON "RefundRequest"("orderItemId", "status");

-- CreateIndex
CREATE INDEX "RefundRequest_memberId_status_idx" ON "RefundRequest"("memberId", "status");

-- CreateIndex
CREATE INDEX "WorkoutPlan_sportId_status_idx" ON "WorkoutPlan"("sportId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutPlanItem_workoutPlanId_weekNumber_sessionNumber_item_key" ON "WorkoutPlanItem"("workoutPlanId", "weekNumber", "sessionNumber", "itemOrder");

-- CreateIndex
CREATE INDEX "PlanPrivateEnrollment_workoutPlanId_idx" ON "PlanPrivateEnrollment"("workoutPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanPrivateEnrollment_enrollmentId_workoutPlanId_key" ON "PlanPrivateEnrollment"("enrollmentId", "workoutPlanId");

-- CreateIndex
CREATE INDEX "WorkoutPlanItemCompletion_planAssignmentId_completedAt_idx" ON "WorkoutPlanItemCompletion"("planAssignmentId", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutPlanItemCompletion_privateCourseAttendanceId_workout_key" ON "WorkoutPlanItemCompletion"("privateCourseAttendanceId", "workoutPlanItemId");

-- CreateIndex
CREATE INDEX "ProgressAssessment_memberId_assessmentDate_idx" ON "ProgressAssessment"("memberId", "assessmentDate");

-- CreateIndex
CREATE INDEX "ProgressAssessment_coachId_assessmentDate_idx" ON "ProgressAssessment"("coachId", "assessmentDate");

-- CreateIndex
CREATE UNIQUE INDEX "ProgressAssessment_classSessionId_memberId_key" ON "ProgressAssessment"("classSessionId", "memberId");

-- CreateIndex
CREATE UNIQUE INDEX "ProgressAssessment_privateCourseAttendanceId_memberId_key" ON "ProgressAssessment"("privateCourseAttendanceId", "memberId");

-- CreateIndex
CREATE INDEX "AssessmentMetricDefinition_sportId_isActive_displayOrder_idx" ON "AssessmentMetricDefinition"("sportId", "isActive", "displayOrder");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentMetricDefinition_sportId_code_key" ON "AssessmentMetricDefinition"("sportId", "code");

-- CreateIndex
CREATE INDEX "AssessmentMetricValue_definitionId_idx" ON "AssessmentMetricValue"("definitionId");

-- CreateIndex
CREATE UNIQUE INDEX "AssessmentMetricValue_assessmentId_definitionId_key" ON "AssessmentMetricValue"("assessmentId", "definitionId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailChangeRequest" ADD CONSTRAINT "EmailChangeRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Member" ADD CONSTRAINT "Member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Coach" ADD CONSTRAINT "Coach_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receptionist" ADD CONSTRAINT "Receptionist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachSport" ADD CONSTRAINT "CoachSport_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachSport" ADD CONSTRAINT "CoachSport_sportId_fkey" FOREIGN KEY ("sportId") REFERENCES "Sport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_sportId_fkey" FOREIGN KEY ("sportId") REFERENCES "Sport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_classId_fkey" FOREIGN KEY ("classId") REFERENCES "GroupClass"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_replacedCoachId_fkey" FOREIGN KEY ("replacedCoachId") REFERENCES "Coach"("userId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_coachChangedById_fkey" FOREIGN KEY ("coachChangedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollCompensation" ADD CONSTRAINT "PayrollCompensation_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollRecurringItem" ADD CONSTRAINT "PayrollRecurringItem_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "PayrollPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollEntry" ADD CONSTRAINT "PayrollEntry_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollMakeupCredit" ADD CONSTRAINT "PayrollMakeupCredit_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "PayrollEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollMakeupCredit" ADD CONSTRAINT "PayrollMakeupCredit_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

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
ALTER TABLE "TimeClockAdjustment" ADD CONSTRAINT "TimeClockAdjustment_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "StaffShift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeClockAdjustment" ADD CONSTRAINT "TimeClockAdjustment_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeClockAdjustment" ADD CONSTRAINT "TimeClockAdjustment_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleChange" ADD CONSTRAINT "ScheduleChange_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleChange" ADD CONSTRAINT "ScheduleChange_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "ClassSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleChange" ADD CONSTRAINT "ScheduleChange_newRoomId_fkey" FOREIGN KEY ("newRoomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleChange" ADD CONSTRAINT "ScheduleChange_oldRoomId_fkey" FOREIGN KEY ("oldRoomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassRegistration" ADD CONSTRAINT "ClassRegistration_classId_fkey" FOREIGN KEY ("classId") REFERENCES "GroupClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassRegistration" ADD CONSTRAINT "ClassRegistration_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassWaitlist" ADD CONSTRAINT "ClassWaitlist_classId_fkey" FOREIGN KEY ("classId") REFERENCES "GroupClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassWaitlist" ADD CONSTRAINT "ClassWaitlist_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassWaitlistInvitation" ADD CONSTRAINT "ClassWaitlistInvitation_waitlistId_fkey" FOREIGN KEY ("waitlistId") REFERENCES "ClassWaitlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassWaitlistInvitation" ADD CONSTRAINT "ClassWaitlistInvitation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ServiceOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionAttendance" ADD CONSTRAINT "SessionAttendance_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "ClassSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionAttendance" ADD CONSTRAINT "SessionAttendance_markedById_fkey" FOREIGN KEY ("markedById") REFERENCES "Coach"("userId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SessionAttendance" ADD CONSTRAINT "SessionAttendance_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "ClassRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourse" ADD CONSTRAINT "PrivateCourse_sportId_fkey" FOREIGN KEY ("sportId") REFERENCES "Sport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachPrivateCourse" ADD CONSTRAINT "CoachPrivateCourse_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachPrivateCourse" ADD CONSTRAINT "CoachPrivateCourse_privateCourseId_fkey" FOREIGN KEY ("privateCourseId") REFERENCES "PrivateCourse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailability" ADD CONSTRAINT "CoachAvailability_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilitySubmission" ADD CONSTRAINT "CoachAvailabilitySubmission_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilitySubmission" ADD CONSTRAINT "CoachAvailabilitySubmission_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilitySubmission" ADD CONSTRAINT "CoachAvailabilitySubmission_copiedFromId_fkey" FOREIGN KEY ("copiedFromId") REFERENCES "CoachAvailabilitySubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilitySelection" ADD CONSTRAINT "CoachAvailabilitySelection_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "CoachAvailabilitySubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilitySelection" ADD CONSTRAINT "CoachAvailabilitySelection_approvedAvailabilityId_fkey" FOREIGN KEY ("approvedAvailabilityId") REFERENCES "CoachAvailability"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilityChangeRequest" ADD CONSTRAINT "CoachAvailabilityChangeRequest_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilityChangeRequest" ADD CONSTRAINT "CoachAvailabilityChangeRequest_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "CoachAvailabilitySubmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoachAvailabilityChangeRequest" ADD CONSTRAINT "CoachAvailabilityChangeRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseEnrollment" ADD CONSTRAINT "PrivateCourseEnrollment_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseEnrollment" ADD CONSTRAINT "PrivateCourseEnrollment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseEnrollment" ADD CONSTRAINT "PrivateCourseEnrollment_privateCourseId_fkey" FOREIGN KEY ("privateCourseId") REFERENCES "PrivateCourse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseSchedule" ADD CONSTRAINT "PrivateCourseSchedule_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "PrivateCourseEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseSchedule" ADD CONSTRAINT "PrivateCourseSchedule_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseScheduleException" ADD CONSTRAINT "PrivateCourseScheduleException_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "PrivateCourseSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseScheduleException" ADD CONSTRAINT "PrivateCourseScheduleException_newRoomId_fkey" FOREIGN KEY ("newRoomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseScheduleException" ADD CONSTRAINT "PrivateCourseScheduleException_newCoachId_fkey" FOREIGN KEY ("newCoachId") REFERENCES "Coach"("userId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseAttendance" ADD CONSTRAINT "PrivateCourseAttendance_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "PrivateCourseSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseAttendance" ADD CONSTRAINT "PrivateCourseAttendance_markedById_fkey" FOREIGN KEY ("markedById") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrivateCourseAttendance" ADD CONSTRAINT "PrivateCourseAttendance_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemberSubscription" ADD CONSTRAINT "MemberSubscription_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MemberSubscription" ADD CONSTRAINT "MemberSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "MembershipPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymCheckIn" ADD CONSTRAINT "GymCheckIn_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymCheckIn" ADD CONSTRAINT "GymCheckIn_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "MemberSubscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GymCheckIn" ADD CONSTRAINT "GymCheckIn_checkedInById_fkey" FOREIGN KEY ("checkedInById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportRequest" ADD CONSTRAINT "SupportRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SupportRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestAssignment" ADD CONSTRAINT "RequestAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestAssignment" ADD CONSTRAINT "RequestAssignment_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestAssignment" ADD CONSTRAINT "RequestAssignment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "SupportRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceOrder" ADD CONSTRAINT "ServiceOrder_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceOrder" ADD CONSTRAINT "ServiceOrder_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_classRegistrationId_fkey" FOREIGN KEY ("classRegistrationId") REFERENCES "ClassRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ServiceOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_privateEnrollmentId_fkey" FOREIGN KEY ("privateEnrollmentId") REFERENCES "PrivateCourseEnrollment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_memberSubscriptionId_fkey" FOREIGN KEY ("memberSubscriptionId") REFERENCES "MemberSubscription"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionReservation" ADD CONSTRAINT "PromotionReservation_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionReservation" ADD CONSTRAINT "PromotionReservation_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionReservation" ADD CONSTRAINT "PromotionReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ServiceOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ServiceOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PromotionUsage" ADD CONSTRAINT "PromotionUsage_promotionId_fkey" FOREIGN KEY ("promotionId") REFERENCES "Promotion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_collectedById_fkey" FOREIGN KEY ("collectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ServiceOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "PaymentMethod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OnlineTransaction" ADD CONSTRAINT "OnlineTransaction_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "ServiceOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Wallet" ADD CONSTRAINT "Wallet_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletTransaction" ADD CONSTRAINT "WalletTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAdjustment" ADD CONSTRAINT "PaymentAdjustment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAdjustment" ADD CONSTRAINT "PaymentAdjustment_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAdjustment" ADD CONSTRAINT "PaymentAdjustment_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAdjustment" ADD CONSTRAINT "PaymentAdjustment_refundRequestId_fkey" FOREIGN KEY ("refundRequestId") REFERENCES "RefundRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefundRequest" ADD CONSTRAINT "RefundRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_sportId_fkey" FOREIGN KEY ("sportId") REFERENCES "Sport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanItem" ADD CONSTRAINT "WorkoutPlanItem_workoutPlanId_fkey" FOREIGN KEY ("workoutPlanId") REFERENCES "WorkoutPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPrivateEnrollment" ADD CONSTRAINT "PlanPrivateEnrollment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPrivateEnrollment" ADD CONSTRAINT "PlanPrivateEnrollment_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "PrivateCourseEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPrivateEnrollment" ADD CONSTRAINT "PlanPrivateEnrollment_workoutPlanId_fkey" FOREIGN KEY ("workoutPlanId") REFERENCES "WorkoutPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanItemCompletion" ADD CONSTRAINT "WorkoutPlanItemCompletion_planAssignmentId_fkey" FOREIGN KEY ("planAssignmentId") REFERENCES "PlanPrivateEnrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanItemCompletion" ADD CONSTRAINT "WorkoutPlanItemCompletion_workoutPlanItemId_fkey" FOREIGN KEY ("workoutPlanItemId") REFERENCES "WorkoutPlanItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanItemCompletion" ADD CONSTRAINT "WorkoutPlanItemCompletion_privateCourseAttendanceId_fkey" FOREIGN KEY ("privateCourseAttendanceId") REFERENCES "PrivateCourseAttendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanItemCompletion" ADD CONSTRAINT "WorkoutPlanItemCompletion_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_classRegistrationId_fkey" FOREIGN KEY ("classRegistrationId") REFERENCES "ClassRegistration"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_coachId_fkey" FOREIGN KEY ("coachId") REFERENCES "Coach"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_privateEnrollmentId_fkey" FOREIGN KEY ("privateEnrollmentId") REFERENCES "PrivateCourseEnrollment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_classSessionId_fkey" FOREIGN KEY ("classSessionId") REFERENCES "ClassSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_privateCourseAttendanceId_fkey" FOREIGN KEY ("privateCourseAttendanceId") REFERENCES "PrivateCourseAttendance"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentMetricDefinition" ADD CONSTRAINT "AssessmentMetricDefinition_sportId_fkey" FOREIGN KEY ("sportId") REFERENCES "Sport"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentMetricValue" ADD CONSTRAINT "AssessmentMetricValue_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "ProgressAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssessmentMetricValue" ADD CONSTRAINT "AssessmentMetricValue_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "AssessmentMetricDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ============================================================
-- Ràng buộc mà schema.prisma không biểu diễn được (CHECK, EXCLUDE, unique index có điều kiện)
-- ============================================================
ALTER TABLE "AssessmentMetricDefinition" ADD CONSTRAINT "AssessmentMetricDefinition_range_check" CHECK (("minValue" < "maxValue"));
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_time_range_check" CHECK (("endsAt" > "startsAt"));
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_registration_window_check" CHECK ((("registrationCloseAt" >= "registrationOpenAt") AND ("endDate" >= "startDate") AND (capacity > 0)));
ALTER TABLE "GroupClass" ADD CONSTRAINT "GroupClass_session_targets_check" CHECK (((("totalSessions" IS NULL) AND ("sessionsPerWeek" IS NULL)) OR (("totalSessions" > 0) AND ("sessionsPerWeek" > 0) AND ("sessionsPerWeek" <= "totalSessions"))));
ALTER TABLE "MembershipPlan" ADD CONSTRAINT "MembershipPlan_values_check" CHECK ((("durationMonths" > 0) AND (price > (0)::numeric)));
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_exactly_one_service_check" CHECK (((("itemType" = 'WALLET_TOP_UP'::"OrderItemType") AND (num_nonnulls("classRegistrationId", "privateEnrollmentId", "memberSubscriptionId") = 0)) OR (("itemType" = 'MEMBERSHIP'::"OrderItemType") AND ("memberSubscriptionId" IS NOT NULL) AND (num_nonnulls("classRegistrationId", "privateEnrollmentId") = 0)) OR (("itemType" <> ALL (ARRAY['WALLET_TOP_UP'::"OrderItemType", 'MEMBERSHIP'::"OrderItemType"])) AND ("memberSubscriptionId" IS NULL) AND (num_nonnulls("classRegistrationId", "privateEnrollmentId") = 1))));
ALTER TABLE "PrivateCourseAttendance" ADD CONSTRAINT "PrivateCourseAttendance_valid_time_check" CHECK (("startsAt" < "endsAt"));
ALTER TABLE "PrivateCourseSchedule" ADD CONSTRAINT "PrivateCourseSchedule_time_range_check" CHECK ((("endTime" > "startTime") AND ("effectiveTo" >= "effectiveFrom") AND (("dayOfWeek" >= 0) AND ("dayOfWeek" <= 6))));
ALTER TABLE "PrivateCourseScheduleException" ADD CONSTRAINT "PrivateCourseScheduleException_valid_reschedule_check" CHECK ((((action = 'CANCELLED'::"PrivateCourseOccurrenceAction") AND ("rescheduledStartsAt" IS NULL) AND ("rescheduledEndsAt" IS NULL)) OR ((action = 'RESCHEDULED'::"PrivateCourseOccurrenceAction") AND ("rescheduledStartsAt" IS NOT NULL) AND ("rescheduledEndsAt" IS NOT NULL) AND ("rescheduledStartsAt" < "rescheduledEndsAt"))));
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_exactly_one_context_check" CHECK ((num_nonnulls("classRegistrationId", "privateEnrollmentId") = 1));
ALTER TABLE "ProgressAssessment" ADD CONSTRAINT "ProgressAssessment_exactly_one_session_check" CHECK ((((("classSessionId" IS NOT NULL))::integer + (("privateCourseAttendanceId" IS NOT NULL))::integer) = 1));
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_clock_check" CHECK ((("clockOutAt" IS NULL) OR (("clockInAt" IS NOT NULL) AND ("clockOutAt" > "clockInAt"))));
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_no_scheduled_overlap" EXCLUDE USING gist ("staffId" WITH =, tsrange("startsAt", "endsAt", '[)'::text) WITH &&) WHERE ((status = 'SCHEDULED'::"StaffShiftStatus"));
ALTER TABLE "StaffShift" ADD CONSTRAINT "StaffShift_time_check" CHECK (("endsAt" > "startsAt"));
ALTER TABLE "TimeClockAdjustment" ADD CONSTRAINT "TimeClockAdjustment_value_check" CHECK ((("clockInAt" IS NOT NULL) OR ("clockOutAt" IS NOT NULL)));
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_duration_weeks_check" CHECK (("durationWeeks" > 0));
ALTER TABLE "WorkoutPlanItem" ADD CONSTRAINT "WorkoutPlanItem_positive_position_check" CHECK ((("weekNumber" >= 1) AND ("sessionNumber" >= 1) AND ("itemOrder" >= 1)));
CREATE UNIQUE INDEX "Payment_one_pending_online_per_order" ON "Payment" USING btree ("orderId") WHERE ((status = 'PENDING'::"PaymentStatus") AND (channel = 'ONLINE'::"PaymentChannel"));
CREATE UNIQUE INDEX "TimeClockAdjustment_one_pending_per_shift" ON "TimeClockAdjustment" USING btree ("shiftId") WHERE (status = 'PENDING'::"TimeClockAdjustmentStatus");
