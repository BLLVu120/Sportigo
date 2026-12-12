import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, refreshSession, tokenStore } from './api'

export type Role = 'MEMBER' | 'COACH' | 'RECEPTIONIST' | 'CENTER_MANAGER'

type CurrentUser = {
  id: number
  email: string
  phone: string | null
  displayName: string
  avatarUrl?: string | null
  role: Role
  status?: string
  member?: { memberCode: string; dateOfBirth: string | null; gender: string | null; emergencyContact: string | null; trainingGoal: string | null; joinedAt: string } | null
  coach?: { staffCode?: string | null; bio?: string | null; status?: string } | null
  receptionist?: { staffCode?: string | null } | null
}

type AuthState = {
  user: CurrentUser | null
  status: 'loading' | 'authed' | 'guest'
  login: (identifier: string, password: string, remember?: boolean) => Promise<CurrentUser>
  logout: () => Promise<void>
  reload: () => Promise<void>
  setUser: (user: CurrentUser) => void
}

const AuthContext = createContext<AuthState | null>(null)

export const ROLE_HOME: Record<Role, string> = {
  MEMBER: '/member',
  COACH: '/coach',
  RECEPTIONIST: '/staff',
  CENTER_MANAGER: '/manager',
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [status, setStatus] = useState<AuthState['status']>('loading')
  const queryClient = useQueryClient()

  const loadMe = useCallback(async () => {
    const me = await api.get<CurrentUser>('/users/me')
    setUser(me)
    setStatus('authed')
    return me
  }, [])

  useEffect(() => {
    let cancelled = false
    tokenStore.onExpired(() => {
      tokenStore.set(null)
      setUser(null)
      setStatus('guest')
      queryClient.clear()
    })
    refreshSession().then(async (token) => {
      if (cancelled) return
      if (!token) { setStatus('guest'); return }
      try { await loadMe() } catch { if (!cancelled) setStatus('guest') }
    })
    return () => { cancelled = true }
  }, [loadMe, queryClient])

  const complete = useCallback(async (result: { accessToken: string; user: CurrentUser }) => {
    tokenStore.set(result.accessToken)
    queryClient.clear()
    try { return await loadMe() } catch { setUser(result.user); setStatus('authed'); return result.user }
  }, [loadMe, queryClient])

  // remember = false: BE đặt cookie phiên, đóng trình duyệt là phải đăng nhập lại
  const login = useCallback(async (identifier: string, password: string, remember = true) =>
    complete(await api.post<{ accessToken: string; user: CurrentUser }>('/auth/login', { identifier, password, remember })), [complete])


  const logout = useCallback(async () => {
    try { await api.post('/auth/logout') } catch { /* vẫn đăng xuất phía client */ }
    tokenStore.set(null)
    setUser(null)
    setStatus('guest')
    queryClient.clear()
  }, [queryClient])

  const reload = useCallback(async () => { await loadMe() }, [loadMe])

  const value = useMemo(() => ({ user, status, login, logout, reload, setUser }), [user, status, login, logout, reload])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
