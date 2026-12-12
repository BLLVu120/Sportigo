import { Router } from 'express'
import { authenticate, authorize } from '../../middleware/auth.js'
import * as waitlistController from './waitlist.controller.js'

const router = Router()
export const waitlistReadRouter = Router()

router.post('/:id/waitlist', authenticate, authorize('MEMBER'), waitlistController.joinWaitlist)
router.post('/:id/waitlist/respond', authenticate, authorize('MEMBER'), waitlistController.respondToOffer)

waitlistReadRouter.get('/me', authenticate, authorize('MEMBER'), waitlistController.getMyWaitlists)

export default router