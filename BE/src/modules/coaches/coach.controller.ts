import type { RequestHandler } from 'express'
import coachService from './coach.service.js'
import { getAuthUser } from '../../middleware/auth.js'
import { HttpError } from '../../lib/http-error.js'

export const listQualified: RequestHandler = async (req, res) => {
  if (req.query.status !== undefined && req.query.status !== 'ACTIVE') {
    throw new HttpError(400, 'Danh sách phân công chỉ hỗ trợ Coach đang hoạt động.', 'INVALID_COACH_STATUS')
  }
  const sportId = req.query.sportId === undefined ? undefined : Number(req.query.sportId)
  const coaches = await coachService.listQualifiedCoaches(sportId)
  res.status(200).json({ success: true, data: coaches })
}

export const listSports: RequestHandler = async (req, res) => {
  const sports = await coachService.listCoachSports(Number(req.params.id))
  res.status(200).json({ success: true, data: sports })
}

export const addSport: RequestHandler = async (req, res) => {
  const qualification = await coachService.addCoachSport(
    Number(req.params.id),
    Number(req.body.sportId),
    getAuthUser(req).id,
  )
  res.status(201).json({ success: true, data: qualification })
}

export const removeSport: RequestHandler = async (req, res) => {
  const result = await coachService.removeCoachSport(
    Number(req.params.id),
    Number(req.params.sportId),
    getAuthUser(req).id,
  )
  res.status(200).json({ success: true, data: result })
}

export const addAvailability: RequestHandler = async (req, res) => {
  const coachId = Number(req.params.id)
  const availability = await coachService.addAvailability(coachId, req.body)
  res.status(201).json({ success: true, message: 'Thêm lịch khả dụng thành công', data: availability })
}

export const getAvailability: RequestHandler = async (req, res) => {
  const coachId = Number(req.params.id)
  const list = await coachService.getCoachAvailability(coachId)
  res.status(200).json({ success: true, data: list })
}

export const getSchedule: RequestHandler = async (req, res) => {
  const { from, to } = req.query
  if (typeof from !== 'string' || typeof to !== 'string') {
    res.status(400).json({ success: false, message: 'Cần truyền from và to theo định dạng YYYY-MM-DD.' })
    return
  }
  const user = getAuthUser(req)
  if (user.role === 'COACH' && user.id !== Number(req.params.id)) {
    res.status(403).json({ success: false, message: 'Coach chỉ được xem lịch của chính mình.' })
    return
  }
  const schedule = await coachService.getCoachSchedule(Number(req.params.id), from, to)
  res.status(200).json({ success: true, data: schedule })
}

export const updateAvailability: RequestHandler = async (req, res) => {
  const availability = await coachService.updateAvailability(
    Number(req.params.id),
    Number(req.params.availabilityId),
    req.body,
    getAuthUser(req).id,
  )
  res.status(200).json({ success: true, data: availability })
}

export const deleteAvailability: RequestHandler = async (req, res) => {
  const result = await coachService.deleteAvailability(
    Number(req.params.id),
    Number(req.params.availabilityId),
    getAuthUser(req).id,
  )
  res.status(200).json({ success: true, data: result })
}
