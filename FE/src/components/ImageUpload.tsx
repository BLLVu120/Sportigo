import { useRef, useState } from 'react'
import { ImagePlus, Link2, Trash2, Upload } from 'lucide-react'
import { Button } from './ui'
import { api, errorMessage } from '@/lib/api'

type Purpose = 'avatar' | 'sport' | 'room' | 'content'

/** Tải ảnh lên Cloudinary qua BE (/uploads/images), trả về secureUrl. Có thể dán URL thủ công. */
export function ImageUpload({ value, onChange, purpose, label = 'Ảnh', round, error: externalError }: { value?: string | null; onChange: (url: string | null) => void; purpose: Purpose; label?: string; round?: boolean; error?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const [showUrl, setShowUrl] = useState(false)
  const pick = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('Chỉ hỗ trợ tệp ảnh'); return }
    if (file.size > 5 * 1024 * 1024) { setError('Ảnh phải nhỏ hơn 5 MB'); return }
    setLoading(true); setError('')
    try {
      const form = new FormData()
      form.append('purpose', purpose)
      form.append('image', file)
      const result = await api.upload<{ secureUrl: string }>('/uploads/images', form)
      onChange(result.secureUrl)
    } catch (e) { setError(errorMessage(e)) } finally { setLoading(false); if (input.current) input.current.value = '' }
  }
  return (
    <div className="field" role="group" aria-label={label}>
      <div className={`image-drop ${drag ? 'is-drag' : ''} ${error || externalError ? 'is-error' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files?.[0]) }}>
        <div className={`image-preview ${(round ?? purpose === 'avatar') ? 'round' : ''}`}>{value ? <img src={value} alt="" /> : <ImagePlus />}</div>
        <div className="image-drop-copy">
          <b>{label}</b>
          {error || externalError ? <span className="field-error" role="alert">{error || externalError}</span> : <span className="muted xs">JPG, PNG, WebP · tối đa 5 MB</span>}
          <button type="button" className="link xs image-url-toggle" aria-expanded={showUrl} onClick={() => setShowUrl((v) => !v)}><Link2 size={13} />{showUrl ? 'Ẩn ô dán URL' : 'Hoặc dán URL ảnh'}</button>
        </div>
        <div className="image-drop-actions">
          {value && <Button size="sm" variant="secondary" onClick={() => onChange(null)}><Trash2 />Gỡ</Button>}
          <Button size="sm" variant="secondary" loading={loading} onClick={() => input.current?.click()}><Upload />{value ? 'Đổi ảnh' : 'Chọn tệp'}</Button>
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
        {showUrl && <input className="input input-sm image-url-input" placeholder="https://…" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} aria-label={`URL ${label}`} />}
      </div>
    </div>
  )
}
