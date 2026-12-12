import type { RequestHandler } from 'express'
import roomService from './room.service.js'

export const getRooms: RequestHandler = async (_req, res) => {
  const rooms = await roomService.getAllRooms()
  res.status(200).json({ success: true, data: rooms })
}

export const createRoom: RequestHandler = async (req, res) => {
  const room = await roomService.createRoom(req.body)
  res.status(201).json({ success: true, message: 'Tạo phòng tập thành công', data: room })
}

export const updateRoom: RequestHandler = async (req, res) => {
  const id = Number(req.params.id)
  const room = await roomService.updateRoom(id, req.body)
  res.status(200).json({ success: true, message: 'Cập nhật phòng thành công', data: room })
}

export const deleteRoom: RequestHandler = async (req, res) => {
  const id = Number(req.params.id)
  await roomService.deleteRoom(id)
  res.status(200).json({ success: true, message: 'Xóa phòng thành công' })
}
