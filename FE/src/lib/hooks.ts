import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { api } from './api'
import { useToast } from '@/components/Toast'
import { errorMessage } from './api'

type Query = Record<string, string | number | boolean | null | undefined>

/** GET có cache. key = [path, query] để mọi nơi cùng đọc chung dữ liệu. */
export function useApi<T = unknown>(path: string | null, query?: Query, options: { enabled?: boolean; refetchInterval?: number } = {}) {
  return useQuery<T>({
    queryKey: [path, query ?? {}],
    queryFn: ({ signal }) => api.get<T>(path!, query, signal),
    enabled: !!path && options.enabled !== false,
    refetchInterval: options.refetchInterval,
  })
}

type MutateOptions<TInput, TResult> = {
  success?: string | ((result: TResult) => string)
  invalidate?: (string | QueryKey)[]
  onSuccess?: (result: TResult, input: TInput) => void
  silentError?: boolean
}

/** Mutation + toast + làm mới các danh sách có path bắt đầu bằng prefix trong invalidate */
export function useAction<TInput = void, TResult = unknown>(fn: (input: TInput) => Promise<TResult>, options: MutateOptions<TInput, TResult> = {}) {
  const client = useQueryClient()
  const toast = useToast()
  return useMutation<TResult, Error, TInput>({
    mutationFn: fn,
    onSuccess: (result, input) => {
      if (options.success) toast.success(typeof options.success === 'function' ? options.success(result) : options.success)
      for (const key of options.invalidate ?? []) {
        if (typeof key === 'string') client.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith(key) })
        else client.invalidateQueries({ queryKey: key })
      }
      options.onSuccess?.(result, input)
    },
    onError: (error) => { if (!options.silentError) toast.error(errorMessage(error)) },
  })
}

export function useDebounced<T>(value: T, delay = 350) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const listener = () => setReduced(media.matches)
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])
  return reduced
}

/** Tự chuyển slide mỗi `interval` ms; dừng khi người dùng giảm chuyển động, khi tạm dừng hoặc tab ẩn. */
export function useAutoAdvance(count: number, interval: number, paused: boolean) {
  const [index, setIndex] = useState(0)
  const reduced = usePrefersReducedMotion()
  useEffect(() => {
    if (reduced || paused || count < 2) return
    const id = setInterval(() => { if (!document.hidden) setIndex((i) => (i + 1) % count) }, interval)
    return () => clearInterval(id)
  }, [count, interval, paused, reduced, index])
  useEffect(() => { if (index >= count && count > 0) setIndex(0) }, [count, index])
  return { index, setIndex, reduced, next: () => setIndex((i) => (i + 1) % Math.max(count, 1)), prev: () => setIndex((i) => (i - 1 + count) % Math.max(count, 1)) }
}
