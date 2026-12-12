import type { RequestHandler } from 'express'
import { getAuthUser } from '../../middleware/auth.js'
import * as service from './content.service.js'

export const publicLanding: RequestHandler = async (_request, response) => {
  response.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=300')
  response.json({ success: true, data: await service.getPublicLanding() })
}
export const publicPrivateCourses: RequestHandler = async (_request, response) => {
  response.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=300')
  response.json({ success: true, data: await service.listPublicPrivateCourses() })
}
export const memberHome: RequestHandler = async (request, response) => response.json({ success: true, data: await service.getMemberHome(getAuthUser(request).id) })
export const managerDashboard: RequestHandler = async (_request, response) => response.json({ success: true, data: await service.getManagerDashboard() })
