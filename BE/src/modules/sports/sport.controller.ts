import type { RequestHandler, Request } from 'express'
import { z } from 'zod'
import sportService from './sport.service.js'

const passingScoreSchema = z.object({ passingScore: z.number().min(0).max(100).nullable().optional() })
const withValidScore = (body: Request['body']) => ({ ...body, ...passingScoreSchema.parse(body) })

export const getSports: RequestHandler = async (_req, res) => {
  const sports = await sportService.getAllSports()
  res.status(200).json({ success: true, data: sports })
}

export const createSport: RequestHandler = async (req, res) => {
  const sport = await sportService.createSport(withValidScore(req.body))
  res.status(201).json({ success: true, message: 'Tạo môn thể thao thành công', data: sport })
}

export const updateSport: RequestHandler = async (req, res) => {
  const id = Number(req.params.id)
  const sport = await sportService.updateSport(id, withValidScore(req.body))
  res.status(200).json({ success: true, message: 'Cập nhật thành công', data: sport })
}

export const deleteSport: RequestHandler = async (req, res) => {
  const id = Number(req.params.id)
  await sportService.deleteSport(id)
  res.status(200).json({ success: true, message: 'Xóa môn thể thao thành công' })
}
