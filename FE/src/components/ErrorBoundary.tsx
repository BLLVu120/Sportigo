import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

/** Chặn lỗi render trong một trang để không làm trắng toàn bộ ứng dụng. Reset khi đổi đường dẫn. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) { return { error } }

  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[Sportigo] Render error', error, info.componentStack) }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="empty" role="alert">
        <span className="empty-icon" style={{ background: 'var(--danger-50)', color: 'var(--danger)' }}><AlertTriangle /></span>
        <h3>Trang này gặp sự cố hiển thị</h3>
        <p className="small">Dữ liệu trả về không đúng định dạng mong đợi. Thử tải lại; nếu vẫn lỗi, vui lòng báo bộ phận kỹ thuật.</p>
        <code className="xs muted">{this.state.error.message}</code>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => this.setState({ error: null })}><RotateCcw />Thử lại</button>
      </div>
    )
  }
}
