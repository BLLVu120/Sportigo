import type { RequestHandler } from 'express'
import { env } from '../../config/env.js'
import { HttpError } from '../../lib/http-error.js'
import { forgotPasswordSchema, loginSchema, refreshSchema, registerSchema, resendVerificationSchema, resetPasswordSchema, verifyEmailSchema } from './auth.schema.js'
import * as authService from './auth.service.js'

const REFRESH_COOKIE = 'sportigo_refresh'
const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: (env.NODE_ENV === 'production' ? 'none' : 'lax') as 'none' | 'lax',
  path: '/api/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
}

function readCookie(cookieHeader: string | undefined, name: string) {
  return cookieHeader?.split(';').map((part) => part.trim()).find((part) => part.startsWith(name + '='))?.slice(name.length + 1)
}
const readRefreshCookie = (cookieHeader?: string) => readCookie(cookieHeader, REFRESH_COOKIE)

// note: đánh dấu phiên "không ghi nhớ" để khi xoay vòng refresh token vẫn giữ cookie phiên (không maxAge)
const SESSION_ONLY_COOKIE = 'sportigo_session_only'
const sessionOnlyOptions = { ...cookieOptions, maxAge: undefined }

/** Đặt cookie refresh: ghi nhớ = cookie 7 ngày; không ghi nhớ = cookie phiên, mất khi đóng trình duyệt */
export function setRefreshCookie(response: Parameters<RequestHandler>[1], token: string, remember: boolean) {
  if (remember) {
    response.cookie(REFRESH_COOKIE, token, cookieOptions)
    response.clearCookie(SESSION_ONLY_COOKIE, sessionOnlyOptions)
  } else {
    response.cookie(REFRESH_COOKIE, token, sessionOnlyOptions)
    response.cookie(SESSION_ONLY_COOKIE, '1', sessionOnlyOptions)
  }
}
/** Phiên hiện tại có được ghi nhớ không (dựa vào cookie đánh dấu) */
export const isRemembered = (cookieHeader?: string) => readCookie(cookieHeader, SESSION_ONLY_COOKIE) !== '1'

export const login: RequestHandler = async (request, response) => {
  const input = loginSchema.parse(request.body)
  const result = await authService.login(input)
  setRefreshCookie(response, result.refreshToken, input.remember)
  response.json({ accessToken: result.accessToken, user: result.user })
}

export const register: RequestHandler = async (request, response) => {
  const result = await authService.register(registerSchema.parse(request.body))
  response.status(201).json(result)
}

export const verifyEmail: RequestHandler = async (request, response) => {
  const { email, code } = verifyEmailSchema.parse(request.body)
  response.json(await authService.verifyEmail(email, code))
}

export const resendVerification: RequestHandler = async (request, response) => {
  const { email } = resendVerificationSchema.parse(request.body)
  response.json(await authService.resendVerification(email))
}

export const forgotPassword: RequestHandler = async (request, response) => {
  const { email } = forgotPasswordSchema.parse(request.body)
  response.json(await authService.forgotPassword(email))
}

export const resetPassword: RequestHandler = async (request, response) => {
  const input = resetPasswordSchema.parse(request.body)
  response.json(await authService.resetPassword(input))
}

export const refresh: RequestHandler = async (request, response) => {
  const body = refreshSchema.parse(request.body ?? {})
  const token = body.refreshToken ?? readRefreshCookie(request.headers.cookie)
  if (!token) throw new HttpError(401, 'Không tìm thấy phiên đăng nhập', 'MISSING_REFRESH_TOKEN')
  const result = await authService.refresh(token)
  setRefreshCookie(response, result.refreshToken, isRemembered(request.headers.cookie))
  response.json({ accessToken: result.accessToken })
}

export const logout: RequestHandler = async (request, response) => {
  const token = readRefreshCookie(request.headers.cookie)
  const result = await authService.logout(token)
  response.clearCookie(REFRESH_COOKIE, sessionOnlyOptions)
  response.clearCookie(SESSION_ONLY_COOKIE, sessionOnlyOptions)
  response.json(result)
}
