import { Router } from 'express'
import { authenticate, authorize } from '../../middleware/auth.js'
import { createStaff, getStaffPerformance, listStaff } from './staff.controller.js'

// Gắn tại /api/staff, mọi route chỉ Center Manager
export const staffRouter = Router()
staffRouter.use(authenticate, authorize('CENTER_MANAGER'))
staffRouter.get('/', listStaff)
// note: khai báo trước các route có ":id" để "performance" không bị hiểu là id
staffRouter.get('/performance', getStaffPerformance)
staffRouter.post('/', createStaff)
