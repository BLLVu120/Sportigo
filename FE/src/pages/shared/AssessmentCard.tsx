import type { ReactNode } from 'react'
import { Chip } from '@/components/ui'
import { date, dateLong, number } from '@/lib/format'

export type Assessment = {
  id: number; assessmentDate: string; score?: number | null
  coachComment?: string | null; recommendation?: string | null; nextAssessmentDate?: string | null
  metricValues: { definitionId: number; name: string; value: number | string; unit?: string | null }[]
}

/** Thẻ đánh giá tiến bộ (dùng chung hội viên + HLV): điểm, ngày, chỉ số 2 thẻ/hàng, nhận xét, khuyến nghị */
export function AssessmentCard({ a, subtitle }: { a: Assessment; subtitle: ReactNode }) {
  return (
    <article className="card assess-card">
      <header className="assess-head">
        <div className="assess-score"><b>{a.score ?? '—'}</b><span>điểm</span></div>
        <div className="assess-title">
          <span className="assess-title-row"><b>{dateLong(a.assessmentDate)}</b>{a.nextAssessmentDate && <Chip tone="gray">Lần tới {date(a.nextAssessmentDate)}</Chip>}</span>
          <span className="muted xs">{subtitle}</span>
        </div>
      </header>
      {a.metricValues.length > 0 && <dl className="metric-box metric-grid">{a.metricValues.map((m) => <div key={m.definitionId}><dt>{m.name}</dt><dd>{number(m.value)} {m.unit}</dd></div>)}</dl>}
      {a.coachComment && <p className="assess-comment">“{a.coachComment}”</p>}
      {a.recommendation && <p className="assess-comment is-rec"><b>Khuyến nghị:</b> {a.recommendation}</p>}
    </article>
  )
}
