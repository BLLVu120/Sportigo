import type { RequestHandler } from 'express'
import { getAuthUser } from '../../middleware/auth.js'
import { createLandingFacilitySchema, idParamSchema, updateLandingFacilitySchema } from './landing-facility.schema.js'
import * as service from './landing-facility.service.js'

// Controller cơ sở vật chất trên trang chủ
export const listLandingFacilities: RequestHandler = async (_request, response) => {
  response.json({ success: true, data: await service.listLandingFacilities() })
}

export const createLandingFacility: RequestHandler = async (request, response) => {
  const facility = await service.createLandingFacility(createLandingFacilitySchema.parse(request.body), getAuthUser(request).id)
  response.status(201).json({ success: true, message: 'Đã thêm cơ sở vật chất', data: facility })
}

export const updateLandingFacility: RequestHandler = async (request, response) => {
  const { id } = idParamSchema.parse(request.params)
  const facility = await service.updateLandingFacility(id, updateLandingFacilitySchema.parse(request.body), getAuthUser(request).id)
  response.json({ success: true, message: 'Đã cập nhật cơ sở vật chất', data: facility })
}

export const deleteLandingFacility: RequestHandler = async (request, response) => {
  const { id } = idParamSchema.parse(request.params)
  await service.deleteLandingFacility(id, getAuthUser(request).id)
  response.json({ success: true, message: 'Đã xóa cơ sở vật chất' })
}
