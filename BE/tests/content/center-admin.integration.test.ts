import request from 'supertest'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const cloud = vi.hoisted(() => ({ upload: vi.fn() }))
vi.mock('cloudinary', () => ({ v2: { uploader: { upload_stream: cloud.upload } } }))

import { app } from '../../src/app.js'
import { env } from '../../src/config/env.js'
import { prisma } from '../../src/lib/prisma.js'
import { hasTestDatabase } from '../support/test-database.js'
import { createCoach, createGroupClass, createManager, createMember, createRegistration, createRoom, createSport, resetDatabase } from '../training/fixtures.js'

type User = Awaited<ReturnType<typeof createManager>>
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

// Các danh mục do quản lý cấu hình: phòng, môn, cơ sở vật chất, quy định trung tâm và ảnh
describe.skipIf(!hasTestDatabase)('Danh mục của quản lý', () => {
  let manager: User
  const call = (method: Method, path: string, body?: object, auth = manager.auth) =>
    request(app)[method](`/api${path}`).set('Authorization', auth).send(body)
  const listed = async (path: string) => (await call('get', path)).body.data as { id: number; name: string }[]

  beforeEach(async () => {
    await resetDatabase()
    manager = await createManager()
  })
  afterAll(() => prisma.$disconnect())

  it('phòng: thêm, sửa, gỡ ảnh, chặn trùng mã và xóa', async () => {
    const created = await call('post', '/rooms', { code: 'P1', name: 'Phòng 1', capacity: 20, imageUrl: 'https://img.test/1.png' })
    const id = created.body.data.id as number
    const other = await createRoom()
    const updated = await call('put', `/rooms/${id}`, { code: 'P1', name: 'Phòng mới', imageUrl: '' })
    expect(updated.body.data).toMatchObject({ name: 'Phòng mới', capacity: 20, imageUrl: null })
    expect((await call('put', `/rooms/${id}`, { code: other.code })).body.code).toBe('ROOM_CODE_CONFLICT')
    expect((await listed('/rooms')).find((room) => room.id === id)?.name).toBe('Phòng mới')
    expect((await call('delete', `/rooms/${id}`)).status).toBe(200)
    expect((await listed('/rooms')).some((room) => room.id === id)).toBe(false)
    // Lỗi Prisma "không tìm thấy" được đổi thành 404 thay vì 500
    expect((await call('delete', `/rooms/${id}`)).body.code).toBe('RESOURCE_NOT_FOUND')
  })

  it('môn thể thao: điểm đạt phải trong 0-100, đổi tên và xóa được khi chưa dùng', async () => {
    expect((await call('post', '/sports', { name: 'Bơi', passingScore: 101 })).status).toBe(400)
    const id = (await call('post', '/sports', { name: 'Bơi', passingScore: 60 })).body.data.id as number
    const renamed = await call('put', `/sports/${id}`, { name: 'Bơi lội', passingScore: null })
    expect(renamed.body.data).toMatchObject({ name: 'Bơi lội', passingScore: null })
    expect((await listed('/sports')).map((sport) => sport.name)).toEqual(['Bơi lội'])
    expect((await call('delete', `/sports/${id}`)).status).toBe(200)
    expect(await listed('/sports')).toEqual([])
  })

  it('cơ sở vật chất: sửa một phần không ghi đè trường khác và trang chủ thấy ngay', async () => {
    const created = await call('post', '/landing-facilities', { name: 'Hồ bơi', description: '', sortOrder: 5 })
    expect(created.status).toBe(201)
    const id = created.body.data.id as number
    const landingText = async () => JSON.stringify((await request(app).get('/api/public/landing')).body)
    expect(await landingText()).toContain('Hồ bơi')

    const updated = await call('put', `/landing-facilities/${id}`, { name: 'Hồ bơi 50m' })
    expect(updated.body.data).toMatchObject({ name: 'Hồ bơi 50m', sortOrder: 5, isActive: true })
    expect(await landingText()).toContain('Hồ bơi 50m')
    expect(await listed('/landing-facilities')).toHaveLength(1)
    expect((await call('delete', `/landing-facilities/${id}`)).status).toBe(200)
    expect((await call('put', `/landing-facilities/${id}`, { name: 'X' })).status).toBe(404)
    expect(await landingText()).not.toContain('Hồ bơi')
  })

  it('khách xem được danh sách khóa 1-1 công khai mà không cần đăng nhập', async () => {
    const response = await request(app).get('/api/public/private-courses')
    expect(response.status).toBe(200)
    expect(response.headers['cache-control']).toContain('public')
  })

  it('số ca tối thiểu của Coach: lưu lại, ghi nhật ký và chỉ quản lý sửa được', async () => {
    expect((await call('get', '/center-settings')).body.data.minimumShifts).toBe(20)
    expect((await call('put', '/center-settings', { minimumShifts: 12 })).body.data).toEqual({ minimumShifts: 12 })
    expect((await call('put', '/center-settings', { minimumShifts: 14 })).body.data).toEqual({ minimumShifts: 14 })
    expect((await call('get', '/center-settings')).body.data.minimumShifts).toBe(14)
    expect((await call('put', '/center-settings', { minimumShifts: 0 })).status).toBe(400)
    const coach = await createCoach()
    expect((await call('put', '/center-settings', { minimumShifts: 10 }, coach.auth)).status).toBe(403)
    expect(await prisma.auditLog.count({ where: { entityType: 'CENTER_SETTING' } })).toBe(2)
  })

  describe('chỉ số đánh giá theo môn', () => {
    const metric = { code: 'speed', name: 'Tốc độ', unit: 'giây', minValue: 0, maxValue: 100 }

    it('tạo, sửa và ẩn chỉ số; người khác chỉ thấy chỉ số đang dùng', async () => {
      const sport = await createSport()
      const coach = await createCoach()
      const path = `/sports/${sport.id}/assessment-metrics`
      const created = await call('post', path, metric)
      expect(created.status).toBe(201)
      expect((await call('post', path, metric)).body.code).toBe('RESOURCE_CONFLICT')
      expect((await call('post', path, { ...metric, code: 'x', minValue: 200 })).status).toBe(400)
      expect((await call('post', '/sports/999999/assessment-metrics', metric)).status).toBe(404)

      const hidden = await call('patch', `${path}/${created.body.id}`, { isActive: false })
      expect(hidden.body.isActive).toBe(false)
      expect((await call('patch', `${path}/${created.body.id}`, { minValue: 50, maxValue: 10 })).status).toBe(400)
      expect((await call('patch', `${path}/999999`, { name: 'Khác' })).status).toBe(404)
      expect((await call('get', path)).body).toHaveLength(1)
      expect((await call('get', path, undefined, coach.auth)).body).toEqual([])
      expect((await call('get', path, undefined, (await createMember()).auth)).status).toBe(403)
    })

    it('sửa tên không làm đổi trạng thái ẩn và thứ tự của chỉ số', async () => {
      const path = `/sports/${(await createSport()).id}/assessment-metrics`
      const { id } = (await call('post', path, { ...metric, isActive: false, displayOrder: 3 })).body as { id: number }
      expect((await call('patch', `${path}/${id}`, { name: 'Tên mới' })).body).toMatchObject({ name: 'Tên mới', isActive: false, displayOrder: 3 })
    })

    it('không đổi mã của chỉ số đã có dữ liệu đánh giá', async () => {
      const sport = await createSport()
      const coach = await createCoach()
      const member = await createMember()
      const groupClass = await createGroupClass({ sportId: sport.id, coachId: coach.id })
      const registration = await createRegistration({ memberId: member.id, classId: groupClass.id })
      const session = await prisma.classSession.create({ data: { classId: groupClass.id, roomId: (await createRoom()).id, startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) } })
      const path = `/sports/${sport.id}/assessment-metrics`
      const { id } = (await call('post', path, metric)).body as { id: number }
      await prisma.progressAssessment.create({
        data: { memberId: member.id, coachId: coach.id, classRegistrationId: registration.id, classSessionId: session.id, assessmentDate: new Date(), coachComment: 'Tốt', metricValues: { create: { definitionId: id, value: 10 } } },
      })
      expect((await call('patch', `${path}/${id}`, { code: 'khac' })).body.code).toBe('METRIC_IDENTITY_LOCKED')
      expect((await call('patch', `${path}/${id}`, { name: 'Tốc độ bơi' })).body.name).toBe('Tốc độ bơi')
    })
  })

  describe('tải ảnh', () => {
    const upload = (purpose: string, auth = manager.auth, file?: { data: Buffer; type: string }) => {
      const call = request(app).post('/api/uploads/images').set('Authorization', auth).field('purpose', purpose)
      return file ? call.attach('image', file.data, { filename: 'anh.png', contentType: file.type }) : call
    }
    const png = { data: Buffer.from('png'), type: 'image/png' }
    /** Giả lập Cloudinary: nhận buffer rồi gọi lại với kết quả hoặc lỗi */
    const cloudReplies = (error: Error | null, result?: object) =>
      cloud.upload.mockImplementation((_options: object, done: (error: Error | null, result?: object) => void) => ({ end: () => done(error, result) }))

    beforeEach(() => {
      cloud.upload.mockReset()
      env.CLOUDINARY_URL = 'cloudinary://key:secret@test'
    })
    afterAll(() => { env.CLOUDINARY_URL = undefined })

    it('lưu ảnh vào đúng thư mục và trả về đường dẫn', async () => {
      cloudReplies(null, { secure_url: 'https://cdn.test/a.webp', public_id: 'a', width: 10, height: 20, format: 'webp' })
      const response = await upload('room', manager.auth, png)
      expect(response.status).toBe(201)
      expect(response.body).toEqual({ secureUrl: 'https://cdn.test/a.webp', publicId: 'a', width: 10, height: 20, format: 'webp' })
      expect(cloud.upload.mock.calls[0]![0]).toMatchObject({ folder: 'sportigo/rooms' })
    })

    it('hội viên chỉ được đổi ảnh đại diện', async () => {
      const member = await createMember()
      cloudReplies(null, { secure_url: 'https://cdn.test/b.webp' })
      expect((await upload('sport', member.auth, png)).status).toBe(403)
      expect((await upload('avatar', member.auth, png)).status).toBe(201)
    })

    it('từ chối tệp thiếu, sai định dạng hoặc quá 5 MB', async () => {
      expect((await upload('room')).body.code).toBe('IMAGE_REQUIRED')
      expect((await upload('room', manager.auth, { data: Buffer.from('x'), type: 'text/plain' })).body.code).toBe('IMAGE_TYPE_NOT_ALLOWED')
      expect((await upload('room', manager.auth, { data: Buffer.alloc(5 * 1024 * 1024 + 1), type: 'image/png' })).body.code).toBe('IMAGE_TOO_LARGE')
      expect(cloud.upload).not.toHaveBeenCalled()
    })

    it('báo 503 khi chưa cấu hình hoặc Cloudinary lỗi', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      cloudReplies(new Error('cloud disabled'))
      expect((await upload('room', manager.auth, png)).body.code).toBe('UPLOAD_PROVIDER_UNAVAILABLE')
      cloudReplies(null)
      expect((await upload('room', manager.auth, png)).body.code).toBe('UPLOAD_PROVIDER_UNAVAILABLE')
      env.CLOUDINARY_URL = undefined
      expect((await upload('room', manager.auth, png)).body.code).toBe('UPLOAD_NOT_CONFIGURED')
      log.mockRestore()
    })
  })
})
