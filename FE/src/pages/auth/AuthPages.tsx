import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Lock, Mail, Phone, User } from 'lucide-react'
import { AuthLayout } from '@/layouts/AuthLayout'
import { Alert, Button, Input, PasswordInput } from '@/components/ui'
import { OtpInput } from '@/components/OtpInput'
import { ApiError, api, errorMessage } from '@/lib/api'
import { ROLE_HOME, useAuth } from '@/lib/auth'
import { isEmail, isPhone, useForm } from '@/lib/form'
import { IMG } from '@/lib/images'
import { useToast } from '@/components/Toast'

function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null
}

/* ------------------------------ Login ------------------------------ */
export function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const location = useLocation() as { state?: { message?: string } }
  const [loading, setLoading] = useState(false)
  /** Email cần xác minh, BE trả trong details khi tài khoản chưa xác minh (kể cả khi đăng nhập bằng số điện thoại) */
  const [unverified, setUnverified] = useState<string | null>(null)
  const [remember, setRemember] = useState(true)
  const form = useForm({ identifier: params.get('email') ?? '', password: '' }, (v) => ({
    identifier: !v.identifier.trim() ? 'Nhập email hoặc số điện thoại' : undefined,
    password: v.password.length < 8 ? 'Mật khẩu có ít nhất 8 ký tự' : undefined,
  }))

  const finish = (role: keyof typeof ROLE_HOME) => navigate(safeNext(params.get('next')) ?? ROLE_HOME[role], { replace: true })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.check()) return
    setLoading(true)
    setUnverified(null)
    try {
      const user = await login(form.values.identifier.trim(), form.values.password, remember)
      finish(user.role)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'EMAIL_NOT_VERIFIED') {
        const fromApi = (error.details as { email?: string } | undefined)?.email
        const typed = form.values.identifier.trim()
        setUnverified(fromApi ?? (isEmail(typed) ? typed : ''))
      }
      form.applyApiError(error)
    } finally { setLoading(false) }
  }

  return (
    <AuthLayout title="Chào mừng trở lại" subtitle="Đăng nhập để quản lý lịch tập, lớp học và thanh toán.">
      <form className="stack" onSubmit={submit} noValidate>
        {location.state?.message && <Alert tone="success" icon={<CheckCircle2 />}>{location.state.message}</Alert>}
        {form.errors.form && (
          <Alert tone="error">
            <span className="alert-row">
              <span>{form.errors.form}</span>
              {unverified && <Link className="link small" to={`/verify-email?email=${encodeURIComponent(unverified)}`}>Xác minh ngay</Link>}
            </span>
          </Alert>
        )}
        <Input label={params.get('email') ? 'Email' : 'Email hoặc số điện thoại'} required icon={<Mail />} autoComplete="username" placeholder="ban@email.com" {...form.bind('identifier')} />
        <PasswordInput label="Mật khẩu" required icon={<Lock />} autoComplete="current-password" placeholder="Tối thiểu 8 ký tự" {...form.bind('password')}
          aside={<Link to="/forgot-password" className="link small">Quên mật khẩu?</Link>} />
        <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} name="remember" /><span>Ghi nhớ đăng nhập</span></label>
        <Button type="submit" size="lg" block loading={loading}>Đăng nhập</Button>
        <p className="small muted center-text">Chưa có tài khoản? <Link to="/register" className="link" style={{ marginLeft: 4 }}>Đăng ký hội viên</Link></p>
      </form>
    </AuthLayout>
  )
}

/* ------------------------------ Register ------------------------------ */
export function Register() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const form = useForm({ displayName: '', phone: '', email: '', password: '', confirmPassword: '', agree: false as boolean }, (v) => ({
    displayName: v.displayName.trim().length < 2 ? 'Họ tên cần ít nhất 2 ký tự' : undefined,
    phone: !isPhone(v.phone) ? 'Số điện thoại bắt đầu bằng 0 hoặc +84, gồm 10–11 số' : undefined,
    email: !isEmail(v.email) ? 'Email không hợp lệ' : undefined,
    password: v.password.length < 8 || v.password.length > 72 ? 'Mật khẩu dài từ 8 đến 72 ký tự' : undefined,
    confirmPassword: !v.confirmPassword ? 'Nhập lại mật khẩu' : v.confirmPassword !== v.password ? 'Mật khẩu xác nhận không khớp' : undefined,
    agree: !v.agree ? 'Bạn cần đồng ý với điều khoản sử dụng' : undefined,
  }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.check()) return
    setLoading(true)
    try {
      const { agree: _agree, ...body } = form.values
      void _agree
      const result = await api.post<{ email: string; emailSent: boolean; message: string }>('/auth/register', { ...body, email: body.email.trim(), phone: body.phone.trim(), displayName: body.displayName.trim() })
      navigate(`/verify-email?email=${encodeURIComponent(result.email)}${result.emailSent ? '' : '&unsent=1'}`)
    } catch (error) { form.applyApiError(error) } finally { setLoading(false) }
  }

  const agree = form.bind('agree')
  return (
    <AuthLayout image={IMG.auth.register} title="Tạo tài khoản hội viên" subtitle="Miễn phí, xác minh nhanh qua email.">
      <form className="stack" onSubmit={submit} noValidate>
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <Input label="Họ và tên" required icon={<User />} autoComplete="name" placeholder="Nguyễn Văn A" {...form.bind('displayName')} />
        <div className="form-grid">
          <Input label="Số điện thoại" required icon={<Phone />} autoComplete="tel" inputMode="tel" placeholder="0901 234 567" {...form.bind('phone')} />
          <Input label="Email" required icon={<Mail />} type="email" autoComplete="email" placeholder="ban@email.com" {...form.bind('email')} />
        </div>
        <PasswordInput label="Mật khẩu" required icon={<Lock />} autoComplete="new-password" hint="8–72 ký tự" {...form.bind('password')} />
        <PasswordInput label="Xác nhận mật khẩu" required icon={<Lock />} autoComplete="new-password" {...form.bind('confirmPassword')} />
        <div className="field">
          <label className="check"><input type="checkbox" checked={!!form.values.agree} onChange={agree.onChange} name="agree" aria-invalid={agree.error ? true : undefined} required /><span>Tôi đồng ý với Điều khoản &amp; Chính sách bảo mật<span className="req" aria-hidden="true">*</span></span></label>
          {agree.error && <span className="field-error check-error" role="alert">{agree.error}</span>}
        </div>
        <Button type="submit" size="lg" block loading={loading}>Tạo tài khoản</Button>
        <p className="small muted center-text">Đã có tài khoản? <Link to="/login" className="link" style={{ marginLeft: 4 }}>Đăng nhập</Link></p>
      </form>
    </AuthLayout>
  )
}

/* ------------------------------ Resend cooldown ------------------------------ */
function useCooldown(seconds = 60) {
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (!left) return
    const id = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(id)
  }, [left])
  return { left, start: () => setLeft(seconds) }
}

/* ------------------------------ Verify email ------------------------------ */
export function VerifyEmail() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  // Email luôn được truyền qua URL (từ trang đăng ký hoặc đăng nhập); trang không cho nhập tay
  const email = (params.get('email') ?? '').trim()
  const hasEmail = isEmail(email)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const cooldown = useCooldown()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(code)) { setError('Mã OTP gồm đúng 6 chữ số'); return }
    setLoading(true); setError('')
    try {
      const r = await api.post<{ message: string }>('/auth/verify-email', { email: email.trim(), code })
      navigate(`/login?email=${encodeURIComponent(email.trim())}`, { state: { message: r.message } })
    } catch (err) { setError(errorMessage(err)) } finally { setLoading(false) }
  }
  const resend = async () => {
    setResending(true)
    try { const r = await api.post<{ message: string }>('/auth/resend-verification', { email: email.trim() }); toast.success(r.message); cooldown.start() }
    catch (err) { toast.error(errorMessage(err)) } finally { setResending(false) }
  }

  if (!hasEmail) return (
    <AuthLayout image={IMG.auth.register} title="Xác minh email">
      <div className="stack">
        <Alert tone="warn">Không xác định được email cần xác minh. Hãy đăng nhập bằng email đã đăng ký, hệ thống sẽ đưa bạn quay lại bước này.</Alert>
        <Button size="lg" block onClick={() => navigate('/login')}>Đến trang đăng nhập</Button>
      </div>
    </AuthLayout>
  )

  return (
    <AuthLayout image={IMG.auth.register} title="Xác minh email" subtitle={<>Nhập mã 6 số đã gửi tới <b>{email}</b>. Mã có hiệu lực trong 10 phút.</>}>
      <form className="stack" onSubmit={submit} noValidate>
        {params.get('unsent') && <Alert tone="warn">Tài khoản đã được tạo nhưng email xác minh chưa gửi được. Hãy bấm “Gửi lại mã”.</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        <OtpInput value={code} onChange={(v) => { setCode(v); setError('') }} invalid={!!error} />
        <Button type="submit" size="lg" block loading={loading}>Xác minh tài khoản</Button>
        <p className="small muted center-text">
          Chưa nhận được mã?{' '}
          <button type="button" className="link-btn" style={{ paddingLeft: 0 }} onClick={resend} disabled={cooldown.left > 0 || resending}>
            {resending ? 'Đang gửi…' : cooldown.left ? `Gửi lại sau ${cooldown.left}s` : 'Gửi lại mã'}
          </button>
        </p>
      </form>
    </AuthLayout>
  )
}

/* ------------------------------ Forgot ------------------------------ */
export function ForgotPassword() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!isEmail(email)) { setError('Email không hợp lệ'); return }
    setLoading(true); setError('')
    try {
      await api.post('/auth/forgot-password', { email: email.trim() })
      navigate(`/reset-password?email=${encodeURIComponent(email.trim())}`)
    } catch (err) { setError(errorMessage(err)) } finally { setLoading(false) }
  }
  return (
    <AuthLayout title="Quên mật khẩu" subtitle="Nhập email đã đăng ký, chúng tôi sẽ gửi mã OTP để đặt lại mật khẩu.">
      <form className="stack" onSubmit={submit} noValidate>
        <Input label="Email" required type="email" icon={<Mail />} autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} error={error} placeholder="ban@email.com" />
        <Button type="submit" size="lg" block loading={loading}>Gửi mã khôi phục</Button>
        <p className="small muted center-text"><Link to="/login" className="link">Quay lại đăng nhập</Link></p>
      </form>
    </AuthLayout>
  )
}

/* ------------------------------ Reset ------------------------------ */
export function ResetPassword() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [code, setCode] = useState('')
  // Email đến từ trang Quên mật khẩu qua URL; trang không cho nhập lại
  const email = (params.get('email') ?? '').trim()
  const form = useForm({ password: '', confirmPassword: '' }, (v) => ({
    password: v.password.length < 8 || v.password.length > 72 ? 'Mật khẩu dài từ 8 đến 72 ký tự' : undefined,
    confirmPassword: !v.confirmPassword ? 'Nhập lại mật khẩu' : v.confirmPassword !== v.password ? 'Mật khẩu xác nhận không khớp' : undefined,
  }))
  const [codeError, setCodeError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const ok = form.check()
    if (!/^\d{6}$/.test(code)) { setCodeError('Mã OTP gồm đúng 6 chữ số'); return }
    if (!ok) return
    setLoading(true)
    try {
      const r = await api.post<{ message: string }>('/auth/reset-password', { ...form.values, email, code })
      navigate(`/login?email=${encodeURIComponent(email)}`, { state: { message: r.message } })
    } catch (error) {
      if (error instanceof ApiError && error.code === 'INVALID_RESET_CODE') setCodeError(error.message)
      else form.applyApiError(error)
    } finally { setLoading(false) }
  }

  if (!isEmail(email)) return (
    <AuthLayout title="Đặt lại mật khẩu">
      <div className="stack">
        <Alert tone="warn">Không xác định được email cần đặt lại mật khẩu. Hãy yêu cầu mã OTP mới.</Alert>
        <Button size="lg" block onClick={() => navigate('/forgot-password')}>Đến trang Quên mật khẩu</Button>
      </div>
    </AuthLayout>
  )

  return (
    <AuthLayout title="Đặt lại mật khẩu" subtitle={<>Nhập mã OTP đã gửi tới <b>{email}</b> và mật khẩu mới của bạn.</>}>
      <form className="stack" onSubmit={submit} noValidate>
        {form.errors.form && <Alert tone="error">{form.errors.form}</Alert>}
        <div className="field">
          <span className="field-label"><span>Mã OTP<span className="req" aria-hidden="true">*</span></span></span>
          <OtpInput value={code} onChange={(v) => { setCode(v); setCodeError('') }} invalid={!!codeError} />
          {codeError && <span className="field-error" role="alert">{codeError}</span>}
        </div>
        <PasswordInput label="Mật khẩu mới" required icon={<Lock />} autoComplete="new-password" {...form.bind('password')} />
        <PasswordInput label="Xác nhận mật khẩu mới" required icon={<Lock />} autoComplete="new-password" {...form.bind('confirmPassword')} />
        <Button type="submit" size="lg" block loading={loading}>Cập nhật mật khẩu</Button>
      </form>
    </AuthLayout>
  )
}
