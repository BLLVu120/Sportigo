import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Chip, Note, StatusChip } from '@/components/ui'

describe('components/ui', () => {
  it('StatusChip hiện nhãn theo trạng thái, cho phép đổi nhãn', () => {
    const { rerender } = render(<StatusChip status="OPEN" label="Mới" />)
    expect(screen.getByText('Mới')).toBeTruthy()
    rerender(<StatusChip status="PRESENT" />)
    const chip = screen.getByText('Có mặt')
    expect(chip.className).toContain('chip-lime')
    // note: nhãn trạng thái không còn chấm tròn phía trước
    expect(chip.className).not.toContain('chip-dot')
  })

  it('Chip nhận tone và kích thước', () => {
    render(<Chip tone="blue" size="lg">2 tin nhắn</Chip>)
    expect(screen.getByText('2 tin nhắn').className).toMatch(/chip-blue.*chip-lg/)
  })

  it('Note bọc nội dung trong booking-note kèm biểu tượng', () => {
    const { container } = render(<Note>Đưa mã hội viên cho lễ tân.</Note>)
    expect(container.querySelector('p.booking-note')?.textContent).toContain('Đưa mã hội viên cho lễ tân.')
    expect(container.querySelector('.booking-note-icon svg')).toBeTruthy()
  })
})
