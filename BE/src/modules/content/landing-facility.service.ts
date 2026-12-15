import { prisma } from '../../lib/prisma.js'
import { HttpError } from '../../lib/http-error.js'
import { audit } from '../../lib/audit.js'
import { invalidatePublicLanding } from './content.service.js'
import type { CreateLandingFacilityInput, UpdateLandingFacilityInput } from './landing-facility.schema.js'

const ENTITY = 'LANDING_FACILITY'

// Danh sách đầy đủ cho quản lý, kể cả mục đang ẩn
export function listLandingFacilities() {
  return prisma.landingFacility.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
}

async function findOrThrow(id: number) {
  const facility = await prisma.landingFacility.findUnique({ where: { id } })
  if (!facility) throw new HttpError(404, 'Không tìm thấy cơ sở vật chất.', 'LANDING_FACILITY_NOT_FOUND')
  return facility
}

// note: mọi thay đổi đều làm mới cache trang chủ để khách thấy ngay
export async function createLandingFacility(data: CreateLandingFacilityInput, actorId: number) {
  const facility = await prisma.landingFacility.create({ data })
  await audit(prisma, { actorId, action: 'LANDING_FACILITY_CREATED', entityType: ENTITY, entityId: facility.id, newData: facility })
  invalidatePublicLanding()
  return facility
}

export async function updateLandingFacility(id: number, data: UpdateLandingFacilityInput, actorId: number) {
  const oldData = await findOrThrow(id)
  const facility = await prisma.landingFacility.update({ where: { id }, data })
  await audit(prisma, { actorId, action: 'LANDING_FACILITY_UPDATED', entityType: ENTITY, entityId: id, oldData, newData: facility })
  invalidatePublicLanding()
  return facility
}

export async function deleteLandingFacility(id: number, actorId: number) {
  const oldData = await findOrThrow(id)
  await prisma.landingFacility.delete({ where: { id } })
  await audit(prisma, { actorId, action: 'LANDING_FACILITY_DELETED', entityType: ENTITY, entityId: id, oldData })
  invalidatePublicLanding()
}
