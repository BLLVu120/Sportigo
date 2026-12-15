import { Router } from 'express'
import { authenticate, authorize } from '../../middleware/auth.js'
import {
  createLandingFacility,
  deleteLandingFacility,
  listLandingFacilities,
  updateLandingFacility,
} from './landing-facility.controller.js'

// Gắn tại /api/landing-facilities, chỉ Center Manager; trang chủ đọc qua /public/landing
export const landingFacilityRouter = Router()

landingFacilityRouter.use(authenticate, authorize('CENTER_MANAGER'))
landingFacilityRouter.get('/', listLandingFacilities)
landingFacilityRouter.post('/', createLandingFacility)
landingFacilityRouter.put('/:id', updateLandingFacility)
landingFacilityRouter.delete('/:id', deleteLandingFacility)
