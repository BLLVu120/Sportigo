import type { RequestHandler } from 'express'
import { HttpError } from '../../lib/http-error.js'
import waitlistService from './waitlist.service.js'
import { getAuthUser } from '../../middleware/auth.js'

function queryInteger(
  value: unknown,
  name: string,
  defaultValue?: number,
): number | undefined {
  if (value === undefined && defaultValue !== undefined) return defaultValue
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new HttpError(
      400,
      `${name} phải là số nguyên dương.`,
      'INVALID_QUERY',
    )
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed)) {
    throw new HttpError(400, `${name} không hợp lệ.`, 'INVALID_QUERY')
  }
  return parsed
}

// POST /api/group-classes/:id/waitlist (FR-25)
export const joinWaitlist: RequestHandler = async (req, res) => {
  const classId = queryInteger(req.params.id, 'id')!
  const { id: memberId } = getAuthUser(req)

  const result = await waitlistService.joinWaitlist(memberId, classId)
  res.status(201).json({
    success: true,
    message: 'Đã thêm vào danh sách chờ (Waitlist) thành công.',
    data: result,
  })
}

export const respondToOffer: RequestHandler = async (req, res) => {
  const classId = queryInteger(req.params.id, 'id')!
  const { id: memberId } = getAuthUser(req)
  const { accept } = req.body as { accept?: unknown }
  if (typeof accept !== 'boolean') {
    res
      .status(400)
      .json({ success: false, message: 'accept phải là giá trị boolean.' })
    return
  }

  const result = await waitlistService.respondToOffer(
    memberId,
    classId,
    accept,
  )
  res.status(200).json({ success: true, data: result })
}

export const getMyWaitlists: RequestHandler = async (req, res) => {
  const { id: memberId } = getAuthUser(req)
  const items = await waitlistService.getMemberWaitlists(memberId)
  res.status(200).json({ success: true, data: { items } })
}
