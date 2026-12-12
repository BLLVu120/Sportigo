import { useCallback, useRef, useState, type ChangeEvent } from 'react'
import { ApiError } from './api'

type Errors<T> = Partial<Record<keyof T | 'form', string>>
type Rule<T> = (values: T) => Errors<T>

/** Form state tối giản: giá trị, lỗi theo trường, gắn props cho Input/Select/Textarea */
export function useForm<T extends Record<string, unknown>>(initial: T, validate?: Rule<T>) {
  const [values, setValues] = useState<T>(initial)
  const initialRef = useRef(initial)
  const [errors, setErrors] = useState<Errors<T>>({})
  const [submitted, setSubmitted] = useState(false)

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => (e[key] || e.form ? { ...e, [key]: undefined, form: undefined } : e))
  }, [])

  const bind = (key: keyof T & string) => ({
    name: key,
    value: (values[key] ?? '') as string,
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const target = e.target as HTMLInputElement
      set(key, (target.type === 'checkbox' ? target.checked : target.value) as T[typeof key])
    },
    error: errors[key],
  })

  /** Chạy validate phía client; trả về true nếu hợp lệ */
  const check = () => {
    setSubmitted(true)
    const next = validate?.(values) ?? {}
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v)) as Errors<T>
    setErrors(clean)
    return Object.keys(clean).length === 0
  }

  /** Ánh xạ lỗi từ API (Zod fieldErrors hoặc details.field) vào form */
  const applyApiError = (error: unknown, fieldMap: Partial<Record<string, keyof T>> = {}) => {
    if (error instanceof ApiError) {
      const mapped: Errors<T> = {}
      for (const [field, message] of Object.entries(error.fieldErrors)) {
        const key = (fieldMap[field] ?? field) as keyof T
        if (key in values) mapped[key] = message || error.message
      }
      setErrors({ ...mapped, form: Object.keys(mapped).length ? undefined : error.message })
    } else setErrors({ form: (error as Error)?.message ?? 'Đã xảy ra lỗi' } as Errors<T>)
  }

  /** Đặt lại form; truyền giá trị mới (vd dữ liệu tải từ API) để làm mốc */
  const reset = useCallback((next?: T) => { if (next) initialRef.current = next; setValues(next ?? initialRef.current); setErrors({}) }, [])

  return { values, setValues, set, bind, errors, setErrors, check, applyApiError, submitted, reset }
}

export const required = (v: unknown, label = 'Trường này') => (v === undefined || v === null || String(v).trim() === '' ? `${label} là bắt buộc` : undefined)
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
export const isPhone = (v: string) => /^(0|\+84)[0-9]{9,10}$/.test(v.trim())
