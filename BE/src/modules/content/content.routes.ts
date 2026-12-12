import { Router } from 'express'
import { authenticate, authorize } from '../../middleware/auth.js'
import * as controller from './content.controller.js'

export const publicContentRouter = Router()
publicContentRouter.get('/landing', controller.publicLanding)
publicContentRouter.get('/private-courses', controller.publicPrivateCourses)

export const homeDataRouter = Router()
homeDataRouter.get('/members/me/home', authenticate, authorize('MEMBER'), controller.memberHome)
homeDataRouter.get('/reports/dashboard', authenticate, authorize('CENTER_MANAGER'), controller.managerDashboard)
