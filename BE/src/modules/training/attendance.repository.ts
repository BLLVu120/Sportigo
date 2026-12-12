import type { AttendanceStatus, Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma.js'
import { memberRefSelect, type Db } from './training.common.js'

const attendanceSelect = {
  id: true,
  registrationId: true,
  classSessionId: true,
  status: true,
  note: true,
  checkedAt: true,
  markedById: true,
  updatedAt: true,
} as const

export function findSessionWithClass(sessionId: number) {
  return prisma.classSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      classId: true,
      startsAt: true,
      endsAt: true,
      status: true,
      coachId: true, // note: FR-66 coach dạy thực tế (dạy thay)
      groupClass: {
        select: { id: true, name: true, coachId: true, status: true },
      },
    },
  })
}

export function findRegistrationsByIds(ids: number[], db: Db = prisma) {
  return db.classRegistration.findMany({
    where: { id: { in: ids } },
    select: { id: true, classId: true, status: true },
  })
}

export function upsertAttendance(
  db: Db,
  data: {
    registrationId: number
    classSessionId: number
    status: AttendanceStatus
    note: string | null
    markedById: number
    checkedAt: Date
  },
) {
  const { registrationId, classSessionId, ...changes } = data
  return db.sessionAttendance.upsert({
    where: {
      registrationId_classSessionId: { registrationId, classSessionId },
    },
    create: data,
    update: changes,
    select: attendanceSelect,
  })
}

export function findConfirmedRoster(classId: number, sessionId: number) {
  return prisma.classRegistration.findMany({
    where: { classId, status: 'CONFIRMED' },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      member: { select: memberRefSelect },
      attendances: {
        where: { classSessionId: sessionId },
        select: attendanceSelect,
      },
    },
  })
}

type AttendanceHistoryFilter = {
  memberId?: number
  coachId?: number
  classId?: number
  sessionId?: number
  status?: 'PRESENT' | 'ABSENT'
  from?: Date
  to?: Date
}

const historySelect = {
  id: true,
  status: true,
  note: true,
  checkedAt: true,
  updatedAt: true,
  classSession: {
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      status: true,
      groupClass: {
        select: {
          id: true,
          name: true,
          sport: { select: { id: true, name: true } },
        },
      },
    },
  },
  registration: {
    select: { id: true, member: { select: memberRefSelect } },
  },
} as const

// Bản ghi LATE cũ tính Có mặt, EXCUSED cũ tính Vắng (chỉ còn ghi PRESENT/ABSENT)
const LEGACY_STATUS_GROUP: Record<'PRESENT' | 'ABSENT', AttendanceStatus[]> = {
  PRESENT: ['PRESENT', 'LATE'],
  ABSENT: ['ABSENT', 'EXCUSED'],
}

function historyWhere(
  filter: AttendanceHistoryFilter,
): Prisma.SessionAttendanceWhereInput {
  return {
    status: filter.status ? { in: LEGACY_STATUS_GROUP[filter.status] } : undefined,
    classSessionId: filter.sessionId,
    registration: { memberId: filter.memberId },
    classSession: {
      classId: filter.classId,
      startsAt: { gte: filter.from, lte: filter.to },
      groupClass: { coachId: filter.coachId },
    },
  }
}

export function findAttendanceHistory(
  filter: AttendanceHistoryFilter,
  page: { skip: number; take: number },
) {
  const where = historyWhere(filter)
  return prisma.$transaction([
    prisma.sessionAttendance.findMany({
      where,
      orderBy: [{ classSession: { startsAt: 'desc' } }, { id: 'desc' }],
      ...page,
      select: historySelect,
    }),
    prisma.sessionAttendance.count({ where }),
  ])
}

// Đếm số buổi theo từng trạng thái (cùng phạm vi với lịch sử)
export function groupAttendanceByStatus(filter: AttendanceHistoryFilter) {
  return prisma.sessionAttendance.groupBy({
    by: ['status'],
    where: historyWhere(filter),
    _count: { _all: true },
  })
}

export function countAttendanceHistory(filter: AttendanceHistoryFilter) {
  return prisma.sessionAttendance.count({ where: historyWhere(filter) })
}

// Xuất Excel: sắp theo buổi học tăng dần để đọc như sổ điểm danh
export function findAttendanceForExport(filter: AttendanceHistoryFilter) {
  return prisma.sessionAttendance.findMany({
    where: historyWhere(filter),
    orderBy: [
      { classSession: { startsAt: 'asc' } },
      { registration: { member: { memberCode: 'asc' } } },
    ],
    select: historySelect,
  })
}

// Các lớp có bản ghi điểm danh trong phạm vi người xem (dùng cho ô lọc theo lớp)
export function findAttendanceClasses(filter: Pick<AttendanceHistoryFilter, 'memberId' | 'coachId'>) {
  return prisma.groupClass.findMany({
    where: {
      coachId: filter.coachId,
      sessions: { some: { attendances: { some: { registration: { memberId: filter.memberId } } } } },
    },
    select: { id: true, name: true, sport: { select: { id: true, name: true } } },
    orderBy: [{ startDate: 'desc' }, { id: 'desc' }],
  })
}
