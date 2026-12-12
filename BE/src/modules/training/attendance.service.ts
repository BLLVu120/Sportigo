import type { ClassStatus, SessionStatus } from '@prisma/client'
import { env } from '../../config/env.js'
import { HttpError } from '../../lib/http-error.js'
import { effectiveCoachId } from '../../lib/session-coach.js' // note: FR-66
import type { AuthUser } from '../../middleware/auth.js'
import type {
  ExportAttendanceQuery,
  ListAttendanceQuery,
  MarkAttendanceInput,
} from './attendance.schema.js'
import {
  countAttendanceHistory,
  findAttendanceClasses,
  findAttendanceForExport,
  findAttendanceHistory,
  findConfirmedRoster,
  findRegistrationsByIds,
  findSessionWithClass,
  groupAttendanceByStatus,
  upsertAttendance,
} from './attendance.repository.js'
import {
  BR_MESSAGES,
  forbidden,
  notFound,
  runInTransaction,
  toMemberRef,
  toPage,
  toSkipTake,
} from './training.common.js'

const HOUR_MS = 60 * 60 * 1000

type SessionTiming = {
  startsAt: Date
  endsAt: Date
  status: SessionStatus
  groupClass: { status: ClassStatus }
}

// BR-43: chỉ ghi điểm danh khi buổi đã bắt đầu và chưa quá hạn sửa
export function isAttendanceLocked(session: SessionTiming, now = new Date()) {
  if (session.status === 'CANCELLED') return true
  if (session.groupClass.status === 'CANCELLED') return true
  if (now < session.startsAt) return true
  const editableUntil =
    session.endsAt.getTime() + env.ATTENDANCE_EDIT_WINDOW_HOURS * HOUR_MS
  return now.getTime() > editableUntil
}

async function getSessionOrThrow(sessionId: number) {
  const session = await findSessionWithClass(sessionId)
  if (!session) throw notFound('Không tìm thấy buổi học')
  return session
}

export async function markAttendance(
  user: AuthUser,
  sessionId: number,
  input: MarkAttendanceInput,
) {
  const session = await getSessionOrThrow(sessionId)
  // note: FR-66 người dạy thực tế (kể cả dạy thay) mới được điểm danh
  if (effectiveCoachId(session) !== user.id) throw forbidden()
  if (isAttendanceLocked(session)) {
    throw new HttpError(409, BR_MESSAGES.BR43, 'ATTENDANCE_LOCKED')
  }

  const checkedAt = new Date()
  const records = await runInTransaction(async (tx) => {
    const ids = input.records.map((record) => record.classRegistrationId)
    const registrations = await findRegistrationsByIds(ids, tx)

    // BR-42: registration phải CONFIRMED và thuộc đúng lớp của buổi học
    const eligibleIds = new Set(
      registrations
        .filter(
          (r) => r.classId === session.classId && r.status === 'CONFIRMED',
        )
        .map((r) => r.id),
    )
    const invalidRegistrationIds = ids.filter((id) => !eligibleIds.has(id))
    if (invalidRegistrationIds.length > 0) {
      throw new HttpError(422, BR_MESSAGES.BR42, 'REGISTRATION_NOT_ELIGIBLE', {
        invalidRegistrationIds,
      })
    }

    // BR-43: upsert theo cặp registration–session, lỗi ở đâu thì rollback toàn bộ
    const saved = []
    for (const record of input.records) {
      saved.push(
        await upsertAttendance(tx, {
          registrationId: record.classRegistrationId,
          classSessionId: session.id,
          status: record.status,
          note: record.note ?? null,
          markedById: user.id,
          checkedAt,
        }),
      )
    }
    return saved
  })

  return { sessionId: session.id, records }
}

export async function getSessionAttendance(user: AuthUser, sessionId: number) {
  const session = await getSessionOrThrow(sessionId)
  if (user.role === 'COACH' && effectiveCoachId(session) !== user.id) { // note: FR-66
    throw forbidden()
  }

  const roster = await findConfirmedRoster(session.classId, session.id)
  return {
    session: {
      id: session.id,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      status: session.status,
      class: { id: session.groupClass.id, name: session.groupClass.name },
    },
    isLocked: isAttendanceLocked(session),
    students: roster.map((registration) => ({
      registrationId: registration.id,
      member: toMemberRef(registration.member),
      attendance: registration.attendances[0] ?? null,
    })),
  }
}

type HistoryRow = Awaited<ReturnType<typeof findAttendanceHistory>>[0][number]

function toHistoryItem({
  classSession,
  registration,
  ...attendance
}: HistoryRow) {
  const { groupClass, ...session } = classSession
  return {
    ...attendance,
    // Chỉ trả Có mặt/Vắng: LATE cũ → PRESENT, EXCUSED cũ → ABSENT
    status: attendance.status === 'LATE' ? 'PRESENT' as const : attendance.status === 'EXCUSED' ? 'ABSENT' as const : attendance.status,
    registrationId: registration.id,
    session,
    class: groupClass,
    member: toMemberRef(registration.member),
  }
}

// FR-48: Member chỉ xem của mình (bỏ qua memberId gửi lên),
// Coach chỉ xem các lớp mình phụ trách, Lễ tân và Manager lọc tự do.
function scopeHistoryFilter(user: AuthUser, filters: ExportAttendanceQuery) {
  return {
    ...filters,
    memberId: user.role === 'MEMBER' ? user.id : filters.memberId,
    coachId: user.role === 'COACH' ? user.id : undefined,
  }
}

export async function listAttendanceHistory(
  user: AuthUser,
  query: ListAttendanceQuery,
) {
  const { page, pageSize, ...filters } = query
  const [rows, total] = await findAttendanceHistory(
    scopeHistoryFilter(user, filters),
    toSkipTake({ page, pageSize }),
  )
  return toPage(rows.map(toHistoryItem), total, { page, pageSize })
}

// Tổng hợp chuyên cần theo cùng phạm vi FR-48. Chuyên cần = Có mặt / số buổi đã điểm danh
// (LATE cũ tính Có mặt, EXCUSED cũ tính Vắng),
// giống sheet "Tổng hợp theo học viên" của file xuất Excel.
export async function getAttendanceSummary(
  user: AuthUser,
  query: ExportAttendanceQuery,
) {
  // note: bỏ lọc trạng thái để đếm đủ các trạng thái
  const filters = { ...query, status: undefined }
  const groups = await groupAttendanceByStatus(scopeHistoryFilter(user, filters))
  const counts = { PRESENT: 0, LATE: 0, ABSENT: 0, EXCUSED: 0 }
  for (const group of groups) counts[group.status] = group._count._all
  const present = counts.PRESENT + counts.LATE
  const absent = counts.ABSENT + counts.EXCUSED
  const total = present + absent
  return {
    total,
    present,
    absent,
    attendanceRate: total ? Math.round((present / total) * 100) : null,
  }
}

// Danh sách lớp để lọc lịch sử điểm danh, cùng phạm vi FR-48
export async function listAttendanceClasses(user: AuthUser) {
  const scope = scopeHistoryFilter(user, {})
  return findAttendanceClasses({ memberId: scope.memberId, coachId: scope.coachId })
}

// Giới hạn số dòng một file để không giữ quá nhiều dữ liệu trong bộ nhớ khi dựng Excel
const MAX_EXPORT_ROWS = 5000

export type AttendanceExportItem = ReturnType<typeof toHistoryItem>

// Xuất báo cáo điểm danh, cùng phạm vi dữ liệu với FR-48 (Coach: lớp mình phụ trách; Manager: toàn trung tâm)
export async function exportAttendanceHistory(
  user: AuthUser,
  query: ExportAttendanceQuery,
) {
  const filter = scopeHistoryFilter(user, query)
  const total = await countAttendanceHistory(filter)
  if (total > MAX_EXPORT_ROWS) {
    throw new HttpError(
      422,
      `Có ${total} bản ghi, vượt giới hạn ${MAX_EXPORT_ROWS} dòng mỗi file. Hãy thu hẹp khoảng thời gian hoặc lọc theo lớp.`,
      'EXPORT_TOO_LARGE',
    )
  }
  const rows = await findAttendanceForExport(filter)
  return rows.map(toHistoryItem)
}
