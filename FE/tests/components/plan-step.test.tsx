import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PlanStepInfo } from '@/pages/member/MemberAccount'

describe('PlanStepInfo', () => {
  it('hiện phút và cường độ thành nhãn tiếng Việt cạnh tiêu đề', () => {
    render(<PlanStepInfo it={{ title: 'Đạp chân', content: 'Bám thành bể 4×25m.', durationMinutes: 30, intensity: 'MEDIUM' }} />)
    expect(screen.getByText('30 phút').className).toContain('chip')
    expect(screen.getByText('Cường độ vừa')).toBeTruthy()
    expect(screen.queryByText('MEDIUM')).toBeNull()
  })

  it('giữ nguyên cường độ HLV tự nhập', () => {
    render(<PlanStepInfo it={{ title: 'Squat', content: 'Giữ lưng thẳng.', sets: 4, intensity: '70% 1RM' }} />)
    expect(screen.getByText('4 hiệp')).toBeTruthy()
    expect(screen.getByText('70% 1RM')).toBeTruthy()
  })
})
