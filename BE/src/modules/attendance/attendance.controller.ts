import type { RequestHandler } from 'express'
import attendanceService from './attendance.service.js'
import { getAuthUser } from '../../middleware/auth.js'

export const checkIn: RequestHandler = async (req, res) => {
  const sessionId = Number(req.params.sessionId)
  const { id: markedById } = getAuthUser(req)
  const result = await attendanceService.checkInMember({
    ...req.body,
    sessionId,
    markedById,
  })
  res.status(200).json({ success: true, message: 'Điểm danh thành công', data: result })
}

export const getAttendance: RequestHandler = async (req, res) => {
  const sessionId = Number(req.params.sessionId)
  const { id, role } = getAuthUser(req)
  const list = await attendanceService.getSessionAttendance(sessionId, id, role)
  res.status(200).json({ success: true, data: list })
}
