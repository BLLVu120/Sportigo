import { z } from 'zod'
import type { RequestHandler } from 'express'
import groupClassService from './group-class.service.js'
import { ClassStatus } from '@prisma/client'
import { getAuthUser } from '../../middleware/auth.js'
import bookingService from '../bookings/booking.service.js'

export const deleteGroupClass: RequestHandler = async (req, res) => {
  await groupClassService.deleteDraftClass(Number(req.params.id))
  res.status(204).send()
}

export const getGroupClasses: RequestHandler = async (_req, res) => {
  const classes = await groupClassService.getAllGroupClasses()
  res.status(200).json({ success: true, data: classes })
}

export const createGroupClass: RequestHandler = async (req, res) => {
  const newClass = await groupClassService.createGroupClass(req.body)
  res.status(201).json({ success: true, message: 'Tạo bản nháp lớp nhóm thành công', data: newClass })
}

export const updateGroupClass: RequestHandler = async (req, res) => {
  const updated = await groupClassService.updateGroupClass(
    Number(req.params.id),
    req.body,
    getAuthUser(req).id,
  )
  res.status(200).json({ success: true, data: updated })
}

export const updateStatus: RequestHandler = async (req, res) => {
  const id = Number(req.params.id)
  const status = z.nativeEnum(ClassStatus).parse(req.body?.status)
  if (status === ClassStatus.CANCELLED) {
    const result = await bookingService.cancelGroupClass(id, getAuthUser(req).id)
    res.status(200).json({ success: true, message: 'Hủy lớp thành công', data: result })
    return
  }
  const updated = await groupClassService.updateClassStatus(id, status as ClassStatus)
  res.status(200).json({ success: true, message: 'Cập nhật trạng thái lớp thành công', data: updated })
}

export const assignCoach: RequestHandler = async (req, res) => {
  const id = Number(req.params.id)
  const { coachId } = req.body
  const updated = await groupClassService.assignCoach(id, Number(coachId), getAuthUser(req).id)
  res.status(200).json({ success: true, message: 'Phân công Huấn luyện viên thành công', data: updated })
}
