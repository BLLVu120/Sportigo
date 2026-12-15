import { Prisma } from '@prisma/client'
import express from 'express'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { app } from '../../src/app.js'
import { KeyedReadCache, ReadCache } from '../../src/lib/read-cache.js'
import { withTransactionRetry } from '../../src/lib/transaction-retry.js'
import { errorHandler } from '../../src/middleware/error-handler.js'

// Các mảnh hạ tầng dùng chung: trả lỗi, CORS, cache, thử lại transaction, chọn database
const prismaError = (code: string) => new Prisma.PrismaClientKnownRequestError('lỗi', { code, clientVersion: 'test' })

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('errorHandler', () => {
  const respond = (error: unknown) => {
    const server = express()
    server.get('/', () => { throw error })
    server.use(errorHandler)
    return request(server).get('/')
  }

  it.each([
    ['P2002', 409, 'RESOURCE_CONFLICT'],
    ['P2025', 404, 'RESOURCE_NOT_FOUND'],
    ['P2003', 409, 'RELATED_RESOURCE_CONFLICT'],
  ])('đổi lỗi Prisma %s thành HTTP %i', async (code, status, expected) => {
    const response = await respond(prismaError(code))
    expect([response.status, response.body.code]).toEqual([status, expected])
  })

  it('lỗi không lường trước trả 500 và không lộ nội dung', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const response = await respond(new Error('mật khẩu database'))
    expect(response.status).toBe(500)
    expect(JSON.stringify(response.body)).not.toContain('mật khẩu')
    expect(log).toHaveBeenCalledOnce()
  })
})

describe('CORS', () => {
  it('chỉ trả header cho nguồn được phép', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const allowed = await request(app).get('/health').set('Origin', 'http://localhost:5173')
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    const denied = await request(app).get('/health').set('Origin', 'https://evil.example')
    expect(denied.headers['access-control-allow-origin']).toBeUndefined()
    expect(denied.status).toBe(500)
  })
})

describe('withTransactionRetry', () => {
  it('thử lại khi xung đột ghi hoặc deadlock rồi trả kết quả', async () => {
    const work = vi.fn().mockRejectedValueOnce(prismaError('P2034')).mockRejectedValueOnce(new Error('deadlock detected')).mockResolvedValue('xong')
    await expect(withTransactionRetry(work)).resolves.toBe('xong')
    expect(work).toHaveBeenCalledTimes(3)
  })

  it('không thử lại lỗi nghiệp vụ và dừng sau số lần cho phép', async () => {
    const business = vi.fn().mockRejectedValue(prismaError('P2002'))
    await expect(withTransactionRetry(business)).rejects.toMatchObject({ code: 'P2002' })
    expect(business).toHaveBeenCalledTimes(1)
    const conflict = vi.fn().mockRejectedValue(new Error('40P01'))
    await expect(withTransactionRetry(conflict, 2)).rejects.toThrow('40P01')
    expect(conflict).toHaveBeenCalledTimes(2)
  })
})

describe('cache đọc khi tải lỗi', () => {
  it('lần tải đầu lỗi không bị lưu lại', async () => {
    const loader = vi.fn().mockRejectedValueOnce(new Error('mất mạng')).mockResolvedValue('dữ liệu')
    const single = new ReadCache(loader)
    await expect(single.get()).rejects.toThrow('mất mạng')
    await expect(single.get()).resolves.toBe('dữ liệu')
    const keyedLoader = vi.fn().mockRejectedValueOnce(new Error('mất mạng')).mockResolvedValue('dữ liệu')
    const keyed = new KeyedReadCache()
    await expect(keyed.get('a', keyedLoader)).rejects.toThrow('mất mạng')
    await expect(keyed.get('a', keyedLoader)).resolves.toBe('dữ liệu')
  })

  it('làm mới ngầm lỗi thì giữ bản cũ; invalidate thì tải lại', async () => {
    vi.useFakeTimers()
    const loader = () => vi.fn().mockResolvedValueOnce('cũ').mockRejectedValueOnce(new Error('lỗi')).mockResolvedValue('mới')
    const single = new ReadCache(loader(), 1000)
    const keyed = new KeyedReadCache<string>(1000)
    const keyedLoader = loader()
    await Promise.all([single.get(), keyed.get('a', keyedLoader)])
    await vi.advanceTimersByTimeAsync(1001)
    expect([await single.get(), await keyed.get('a', keyedLoader)]).toEqual(['cũ', 'cũ'])
    await vi.advanceTimersByTimeAsync(0)
    single.invalidate()
    keyed.invalidate()
    expect([await single.get(), await keyed.get('a', keyedLoader)]).toEqual(['mới', 'mới'])
  })
})

describe('chọn database của Prisma', () => {
  const load = async (env: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value as string)
    const options = vi.fn()
    vi.resetModules()
    vi.doMock('@prisma/client', () => ({ PrismaClient: class { constructor(input: unknown) { options(input) } } }))
    try {
      await import('../../src/lib/prisma.js')
    } finally {
      vi.doUnmock('@prisma/client')
    }
    return new URL(options.mock.calls[0]![0].datasources.db.url as string)
  }

  it('test không có TEST_DATABASE_URL hoặc trỏ vào database thật thì dừng', async () => {
    await expect(load({ TEST_DATABASE_URL: '' })).rejects.toThrow('requires TEST_DATABASE_URL')
    await expect(load({ TEST_DATABASE_URL: 'postgresql://u:p@localhost:5432/sportigo' })).rejects.toThrow('Unsafe Vitest database')
  })

  it('runtime: ưu tiên session pooler, trừ khi bật chế độ transaction', async () => {
    const runtime = { VITEST: 'false', DATABASE_URL: 'postgresql://u:p@x.pooler.supabase.com:6543/postgres?pgbouncer=true', DB_CONNECTION_LIMIT: '7' }
    const session = await load(runtime)
    expect([session.port, session.searchParams.get('pgbouncer'), session.searchParams.get('connection_limit'), session.searchParams.get('pool_timeout')]).toEqual(['5432', null, '7', '10'])
    const transaction = await load({ ...runtime, DB_POOL_MODE: 'transaction' })
    expect([transaction.port, transaction.searchParams.get('pgbouncer')]).toEqual(['6543', 'true'])
  })
})
