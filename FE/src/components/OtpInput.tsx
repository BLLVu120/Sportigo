import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react'

/** 6 ô nhập OTP: tự nhảy ô, hỗ trợ dán cả mã, Backspace lùi ô. */
export function OtpInput({ value, onChange, invalid, length = 6, label = 'Mã OTP' }: { value: string; onChange: (v: string) => void; invalid?: boolean; length?: number; label?: string }) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const digits = Array.from({ length }, (_, i) => value[i] ?? '')
  const setAt = (i: number, d: string) => {
    const next = digits.slice()
    next[i] = d
    onChange(next.join('').slice(0, length))
  }
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) { refs.current[i - 1]?.focus(); setAt(i - 1, '') }
    if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus()
    if (e.key === 'ArrowRight' && i < length - 1) refs.current[i + 1]?.focus()
  }
  const onPaste = (e: ClipboardEvent) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (!text) return
    e.preventDefault()
    onChange(text)
    refs.current[Math.min(text.length, length - 1)]?.focus()
  }
  return (
    <div className="otp" role="group" aria-label={label} onPaste={onPaste}>
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el }} className="input" inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={1}
          value={d} aria-label={`Chữ số ${i + 1}`} aria-invalid={invalid || undefined}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(-1); setAt(i, v); if (v && i < length - 1) refs.current[i + 1]?.focus() }}
          onKeyDown={(e) => onKey(i, e)} onFocus={(e) => e.target.select()} />
      ))}
    </div>
  )
}
