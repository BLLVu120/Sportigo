import type { Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma.js'
import { coachRefSelect } from './training.common.js'

const assignmentSelect = {
  id: true,
  enrollmentId: true,
  status: true,
  assignedAt: true,
  workoutPlan: {
    select: {
      id: true,
      name: true,
      level: true,
      status: true,
      durationWeeks: true,
      sport: { select: { id: true, name: true } },
      _count: { select: { items: true } },
      // Nội dung giáo án để HLV/hội viên xem ngay trong thẻ (theo tuần/buổi)
      items: {
        orderBy: [{ weekNumber: 'asc' }, { sessionNumber: 'asc' }, { itemOrder: 'asc' }],
        select: { id: true, weekNumber: true, sessionNumber: true, title: true, content: true, sets: true, repetitions: true, durationMinutes: true, intensity: true },
      },
    },
  },
  assignedBy: { select: coachRefSelect },
  _count: { select: { completedItems: true } },
  completedItems: { select: { workoutPlanItemId: true } },
} satisfies Prisma.PlanPrivateEnrollmentSelect

export function findEnrollment(enrollmentId: number) {
  return prisma.privateCourseEnrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      memberId: true,
      coachId: true,
      status: true,
      privateCourse: { select: { id: true, name: true, sportId: true } },
    },
  })
}

export function findPlan(planId: number) {
  return prisma.workoutPlan.findUnique({
    where: { id: planId },
    select: { id: true, sportId: true, status: true },
  })
}

export function findAssignment(enrollmentId: number, workoutPlanId: number) {
  return prisma.planPrivateEnrollment.findUnique({
    where: { enrollmentId_workoutPlanId: { enrollmentId, workoutPlanId } },
    select: { id: true, status: true },
  })
}

export function createAssignment(data: {
  enrollmentId: number
  workoutPlanId: number
  assignedById: number
}) {
  return prisma.planPrivateEnrollment.create({
    data,
    select: assignmentSelect,
  })
}

export function reactivateAssignment(
  assignmentId: number,
  assignedById: number,
) {
  return prisma.planPrivateEnrollment.update({
    where: { id: assignmentId },
    data: { status: 'ACTIVE', assignedById, assignedAt: new Date() },
    select: assignmentSelect,
  })
}

export function findAssignments(enrollmentId: number) {
  return prisma.planPrivateEnrollment.findMany({
    where: { enrollmentId },
    orderBy: [{ assignedAt: 'desc' }, { id: 'desc' }],
    select: assignmentSelect,
  })
}
