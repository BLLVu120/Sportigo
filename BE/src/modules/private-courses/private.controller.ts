
import type { RequestHandler } from 'express'
import privateCourseService from './private.service.js'
import { getAuthUser } from '../../middleware/auth.js'
import { createShiftBooking, previewShiftBooking } from './private-booking.service.js'

export const getCourse: RequestHandler = async (req, res) => {
  const course = await privateCourseService.getCourse(Number(req.params.id))
  res.status(200).json({ success: true, data: course })
}

export const getCourses: RequestHandler = async (req, res) => {
  const sportId = req.query.sportId === undefined
    ? undefined
    : Number(req.query.sportId)
  const courses = getAuthUser(req).role === 'CENTER_MANAGER'
    ? await privateCourseService.listManagerCourses(sportId)
    : await privateCourseService.listActiveCourses(sportId)
  res.status(200).json({ success: true, data: courses })
}

export const createCourse: RequestHandler = async (req, res) => {
  const course = await privateCourseService.createCourse(req.body)
  res.status(201).json({ success: true, data: course })
}

export const updateCourse: RequestHandler = async (req, res) => {
  const courseId = Number(req.params.id)
  const course = await privateCourseService.updateCourse(courseId, req.body)
  res.status(200).json({ success: true, data: course })
}

export const deleteCourse: RequestHandler = async (req, res) => {
  await privateCourseService.deleteDraftCourse(Number(req.params.id))
  res.status(204).send()
}

export const assignCoach: RequestHandler = async (req, res) => {
  const courseId = Number(req.params.id)
  const { coachId, customPrice } = req.body
  const assignment = await privateCourseService.assignCoach(
    courseId,
    Number(coachId),
    customPrice === undefined ? undefined : Number(customPrice),
  )
  res.status(200).json({ success: true, data: assignment })
}

export const unassignCoach: RequestHandler = async (req, res) => {
  const courseId = Number(req.params.id)
  const coachId = Number(req.params.coachId)
  await privateCourseService.unassignCoach(courseId, coachId)
  res.status(200).json({ success: true, message: 'Đã ngừng phân công Coach.' })
}

export const getEnrollments: RequestHandler = async (req, res) => {
  const user = getAuthUser(req)
  const list = await privateCourseService.getEnrollments(
    user.id,
    user.role,
  )

  res.status(200).json({ success: true, data: list })
}

export const createEnrollment: RequestHandler = async (req, res) => {
  const user = getAuthUser(req)
  const { coachId, privateCourseId: bodyCourseId, startDate, schedules } = req.body
  const privateCourseId = req.params.id === undefined
    ? bodyCourseId
    : Number(req.params.id)

  if (
    !Number.isInteger(coachId) ||
    !Number.isInteger(privateCourseId) ||
    typeof startDate !== 'string' ||
    !Array.isArray(schedules)
  ) {
    res.status(400).json({
      success: false,
      message: 'Cần coachId, privateCourseId, startDate và danh sách schedules hợp lệ.',
    })
    return
  }

  const useShifts = schedules.length > 0 && schedules.every((slot: unknown) => typeof slot === 'object' && slot !== null && 'shiftCode' in slot)
  if (useShifts && !schedules.every((slot: { dayOfWeek?: unknown; shiftCode?: unknown }) => Number.isInteger(slot.dayOfWeek) && typeof slot.shiftCode === 'string')) {
    res.status(400).json({ success: false, message: 'Danh sách ca học không hợp lệ.' })
    return
  }
  const enrollment = useShifts ? await createShiftBooking({
    memberId: user.id, coachId, privateCourseId, startDate, schedules: schedules as { dayOfWeek: number; shiftCode: string }[],
  }) : await privateCourseService.createEnrollment({
    memberId: user.id,
    coachId,
    privateCourseId,
    startDate,
    schedules,
  })

  res.status(201).json({
    success: true,
    message: 'Đăng ký khóa học cá nhân thành công.',
    data: enrollment,
  })
}

export const previewEnrollment: RequestHandler = async (req, res) => {
  const user = getAuthUser(req)
  const privateCourseId = Number(req.params.id)
  const { coachId, startDate, schedules } = req.body
  if (!Number.isInteger(privateCourseId) || !Number.isInteger(coachId) || typeof startDate !== 'string' || !Array.isArray(schedules)) {
    res.status(400).json({ success: false, message: 'Thông tin chọn lịch không hợp lệ.' })
    return
  }
  if (!schedules.every((slot: unknown) => typeof slot === 'object' && slot !== null && Number.isInteger((slot as { dayOfWeek?: unknown }).dayOfWeek) && typeof (slot as { shiftCode?: unknown }).shiftCode === 'string')) {
    res.status(400).json({ success: false, message: 'Danh sách ca học không hợp lệ.' })
    return
  }
  const preview = await previewShiftBooking({ memberId: user.id, coachId, privateCourseId, startDate, schedules: schedules as { dayOfWeek: number; shiftCode: string }[] })
  res.status(200).json({ success: true, data: preview })
}

export const getEnrollment: RequestHandler = async (req, res) => {
  const user = getAuthUser(req)
  const enrollmentId = Number(req.params.id)
  const enrollment = await privateCourseService.getEnrollment(
    enrollmentId,
    user.id,
    user.role,
  )
  res.status(200).json({ success: true, data: enrollment })
}

export const recordCompletedSession: RequestHandler = async (req, res) => {
  const { id: coachId } = getAuthUser(req)
  const scheduleId = Number(req.params.scheduleId)
  const { sessionDate } = req.body
  if (!Number.isSafeInteger(scheduleId) || scheduleId <= 0 || typeof sessionDate !== 'string') {
    res.status(400).json({ success: false, message: 'Lịch hoặc ngày buổi học không hợp lệ.' })
    return
  }
  const result = await privateCourseService.recordCompletedSession(
    scheduleId,
    sessionDate,
    coachId,
  )
  res.status(200).json({ success: true, data: result })
}

export const changeOccurrence: RequestHandler = async (req, res) => {
  const { id: memberId } = getAuthUser(req)
  const { sessionDate } = req.params
  if (typeof sessionDate !== 'string') {
    res.status(400).json({ success: false, message: 'Ngày buổi học không hợp lệ.' })
    return
  }
  const result = await privateCourseService.changePrivateCourseOccurrence(
    Number(req.params.id),
    Number(req.params.scheduleId),
    sessionDate,
    memberId,
    req.body,
  )
  res.status(200).json({ success: true, data: result })
}

export const addSchedule: RequestHandler = async (req, res) => {
  const user = getAuthUser(req)
  const enrollmentId = Number(req.params.id)

  if (!Number.isSafeInteger(enrollmentId) || enrollmentId <= 0) {
    res.status(400).json({
      success: false,
      message: 'ID đăng ký không hợp lệ.',
    })
    return
  }

  const schedule = await privateCourseService.addCourseSchedule(
    enrollmentId,
    req.body,
    user.id,
  )

  res.status(201).json({
    success: true,
    message: 'Thêm lịch cố định thành công.',
    data: schedule,
  })
}
