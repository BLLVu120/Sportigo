import { Link } from 'react-router-dom'

/** Logo đặt trực tiếp lên bề mặt (không có thẻ nền trắng). tone="light" dùng trên ảnh/nền đậm. */
export function Logo({ tone = 'dark', to = '/', compact }: { tone?: 'dark' | 'light'; to?: string; compact?: boolean }) {
  const ink = tone === 'light' ? '#ffffff' : '#121b2e'
  const accent = tone === 'light' ? '#bae6fd' : '#2563eb'
  return (
    <Link to={to} className="logo" aria-label="Sportigo — Trang chủ">
      <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="18" fill={tone === 'light' ? 'rgba(255,255,255,0.16)' : '#2563eb'} />
        <path d="M42 18.5c-3-3-7-4.5-11.5-4.5-7 0-12 4-12 9.8 0 12.2 22.5 7.7 22.5 16.2 0 3.4-3.4 6-8.4 6-4.4 0-8.4-2-11.4-5" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
        <circle cx="47" cy="47" r="5.5" fill="#84cc16" />
      </svg>
      {!compact && (
        <span className="logo-word" style={{ color: ink }}>
          Sporti<span style={{ color: accent }}>go</span>
        </span>
      )}
    </Link>
  )
}
