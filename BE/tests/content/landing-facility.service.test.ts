import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prisma } = vi.hoisted(() => ({
  prisma: {
    landingFacility: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    auditLog: { create: vi.fn() },
  },
}))
vi.mock('../../src/lib/prisma.js', () => ({ prisma }))
const { invalidatePublicLanding } = vi.hoisted(() => ({ invalidatePublicLanding: vi.fn() }))
vi.mock('../../src/modules/content/content.service.js', () => ({ invalidatePublicLanding }))

import { createLandingFacilitySchema, updateLandingFacilitySchema } from '../../src/modules/content/landing-facility.schema.js'
import {
  createLandingFacility, deleteLandingFacility, listLandingFacilities, updateLandingFacility,
} from '../../src/modules/content/landing-facility.service.js'

describe('Landing facilities', () => {
  beforeEach(() => vi.clearAllMocks())

  it('trims input, turns empty text into null and applies defaults on create', () => {
    expect(createLandingFacilitySchema.parse({ name: '  Hồ bơi  ', description: '', imageUrl: '' })).toEqual({ name: 'Hồ bơi', description: null, imageUrl: null, sortOrder: 0, isActive: true })
    expect(() => createLandingFacilitySchema.parse({ name: '   ' })).toThrow()
  })

  it('does not fill defaults on update, so hiding an item keeps its order', () => {
    expect(updateLandingFacilitySchema.parse({ isActive: false })).toEqual({ isActive: false })
  })

  it('lists every facility by sortOrder then id', async () => {
    prisma.landingFacility.findMany.mockResolvedValue([])
    await listLandingFacilities()
    expect(prisma.landingFacility.findMany).toHaveBeenCalledWith({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] })
  })

  it('creates, audits and refreshes the landing cache', async () => {
    prisma.landingFacility.create.mockResolvedValue({ id: 3, name: 'Hồ bơi' })
    await createLandingFacility(createLandingFacilitySchema.parse({ name: 'Hồ bơi' }), 1)
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'LANDING_FACILITY_CREATED', entityType: 'LANDING_FACILITY', entityId: '3' }) })
    expect(invalidatePublicLanding).toHaveBeenCalledOnce()
  })

  it('returns 404 when updating or deleting a missing facility', async () => {
    prisma.landingFacility.findUnique.mockResolvedValue(null)
    await expect(updateLandingFacility(9, { name: 'X' }, 1)).rejects.toMatchObject({ status: 404 })
    await expect(deleteLandingFacility(9, 1)).rejects.toMatchObject({ status: 404 })
    expect(prisma.landingFacility.update).not.toHaveBeenCalled()
    expect(prisma.landingFacility.delete).not.toHaveBeenCalled()
    expect(invalidatePublicLanding).not.toHaveBeenCalled()
  })

  it('deletes an existing facility and refreshes the landing cache', async () => {
    prisma.landingFacility.findUnique.mockResolvedValue({ id: 2, name: 'Sân tennis' })
    await deleteLandingFacility(2, 1)
    expect(prisma.landingFacility.delete).toHaveBeenCalledWith({ where: { id: 2 } })
    expect(invalidatePublicLanding).toHaveBeenCalledOnce()
  })
})
