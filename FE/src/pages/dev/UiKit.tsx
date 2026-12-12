// Trang trình bày toàn bộ component dùng chung kèm các trạng thái — chỉ có ở chế độ dev (/ui-kit).
import { useState } from 'react'
import { CalendarDays, Plus, Search, Trash2, Users, Wallet } from 'lucide-react'
import { Alert, Avatar, Button, Card, Chip, DataTable, Empty, ErrorState, Input, Kv, Loading, PageHeader, Pagination, PasswordInput, Progress, SearchInput, Segmented, Select, Stat, StatusChip, Tabs, Textarea } from '@/components/ui'
import { BarChart, HBars } from '@/components/BarChart'
import { OtpInput } from '@/components/OtpInput'
import { Logo } from '@/components/Logo'
import { ImageUpload } from '@/components/ImageUpload'
import { ApiError } from '@/lib/api'
import { money } from '@/lib/format'

const Section = ({ id, title, children }: { id: string; title: string; children: React.ReactNode }) => (
  <section id={id} className="card card-pad" style={{ marginBottom: 24 }}>
    <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 16 }}>{title}</h2>
    {children}
  </section>
)
const Row = ({ children }: { children: React.ReactNode }) => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 12 }}>{children}</div>

export default function UiKit() {
  const [tab, setTab] = useState<'a' | 'b' | 'c'>('a')
  const [seg, setSeg] = useState<'week' | 'month'>('week')
  const [q, setQ] = useState('')
  const [otp, setOtp] = useState('12')
  const [page, setPage] = useState(2)
  const [img, setImg] = useState<string | null>(null)
  return (
    <div style={{ background: 'var(--canvas, #f8fafc)', minHeight: '100vh', padding: '32px 40px' }}>
      <div style={{ maxWidth: 1240, margin: '0 auto' }}>
        <PageHeader eyebrow="Sportigo UI kit" title="Thư viện component" subtitle="Mọi thành phần dùng chung và các trạng thái hiển thị — dùng để rà soát giao diện." actions={<Logo />} />

        <Section id="buttons" title="Nút bấm (Button)">
          <Row>{(['primary', 'secondary', 'ghost', 'danger', 'danger-soft', 'energy', 'lime'] as const).map((v) => <Button key={v} variant={v}>{v}</Button>)}</Row>
          <Row><Button size="sm">Nhỏ</Button><Button>Vừa</Button><Button size="lg">Lớn</Button><Button><Plus />Có icon</Button><Button icon aria-label="Xóa" variant="secondary"><Trash2 /></Button></Row>
          <Row><Button loading>Đang xử lý</Button><Button disabled>Vô hiệu</Button><Button variant="secondary" disabled>Phụ vô hiệu</Button></Row>
          <div style={{ background: 'linear-gradient(135deg,#004ac6,#2563eb)', padding: 16, borderRadius: 16, display: 'flex', gap: 12 }}><Button variant="light">light</Button><Button variant="outline-light">outline-light</Button></div>
        </Section>

        <Section id="forms" title="Trường nhập liệu (Input, Select, Textarea, OTP, Upload)">
          <div className="grid grid-3">
            <Input label="Họ và tên" placeholder="Nguyễn Văn A" required />
            <Input label="Email" icon={<Search />} defaultValue="sai-dinh-dang" error="Email không hợp lệ" />
            <Input label="Số điện thoại" hint="10 chữ số" disabled defaultValue="0901 234 567" />
            <PasswordInput label="Mật khẩu" defaultValue="12345678" />
            <Select label="Môn thể thao" placeholder="Chọn môn" options={[{ value: 1, label: 'Bơi lội' }, { value: 2, label: 'Tennis' }]} />
            <Select label="Trạng thái" error="Bắt buộc chọn" options={[{ value: 'a', label: 'Đang hoạt động' }]} />
          </div>
          <div className="grid grid-3" style={{ marginTop: 12 }}>
            <Textarea label="Ghi chú" hint="Tối thiểu 10 ký tự" defaultValue="Nội dung mẫu" />
            <div><OtpInput value={otp} onChange={setOtp} /><div style={{ height: 12 }} /><OtpInput value="123" onChange={() => {}} invalid label="OTP sai" /></div>
            <ImageUpload value={img} onChange={setImg} purpose="avatar" label="Ảnh đại diện" />
          </div>
          <div style={{ marginTop: 12, maxWidth: 360 }}><SearchInput value={q} onChange={setQ} placeholder="Tìm hội viên…" /></div>
        </Section>

        <Section id="chips" title="Nhãn & trạng thái (Chip, StatusChip, Avatar, Progress)">
          <Row>{(['blue', 'sky', 'lime', 'orange', 'red', 'gray', 'ink'] as const).map((t) => <Chip key={t} tone={t}>{t}</Chip>)}<Chip tone="lime" dot>Có chấm</Chip><Chip tone="blue" size="lg">Cỡ lớn</Chip></Row>
          <Row>{['ACTIVE', 'OPEN', 'IN_PROGRESS', 'PENDING_PAYMENT', 'PAID', 'COMPLETED', 'CANCELLED', 'REJECTED', 'DRAFT', 'LOCKED'].map((s) => <StatusChip key={s} status={s} />)}</Row>
          <Row><Avatar name="Nguyễn Minh Anh" size="sm" /><Avatar name="Trần Hải Đăng" /><Avatar name="Lê Thảo Vy" size="lg" /></Row>
          <div className="grid grid-3"><Progress value={35} label="Tiến độ" /><Progress value={7} max={12} tone="lime" label="Buổi đã học" /><Progress value={90} tone="orange" label="Lấp đầy" /></div>
        </Section>

        <Section id="nav" title="Điều hướng (Tabs, Segmented, Pagination)">
          <Row><Tabs value={tab} onChange={setTab} items={[{ value: 'a', label: 'Đang học', count: 3 }, { value: 'b', label: 'Danh sách chờ', count: 1 }, { value: 'c', label: 'Lịch sử' }]} /></Row>
          <Row><Segmented value={seg} onChange={setSeg} label="Khoảng" items={[{ value: 'week', label: 'Tuần' }, { value: 'month', label: 'Tháng' }]} /></Row>
          <Pagination page={page} pageSize={20} total={137} onChange={setPage} />
        </Section>

        <Section id="data" title="Hiển thị dữ liệu (Stat, Card, Kv, DataTable, BarChart)">
          <div className="grid grid-4" style={{ marginBottom: 16 }}>
            <Stat icon={<Users />} label="Hội viên" value="1.284" meta="+86 tháng này" />
            <Stat icon={<Wallet />} label="Doanh thu" value="486,5 Tr ₫" tone="lime" />
            <Stat icon={<CalendarDays />} label="Buổi hôm nay" value="6" tone="sky" />
            <Stat label="Hoàn tiền chờ" value="2" tone="orange" />
          </div>
          <div className="grid grid-2">
            <Card title="Thông tin lớp" subtitle="Card có tiêu đề" action={<Button size="sm" variant="ghost">Sửa</Button>}><Kv items={[['Sức chứa', '20 học viên'], ['Học phí', money(1800000)], ['HLV', 'Trần Hải Đăng']]} /></Card>
            <Card title="Doanh thu theo kênh"><HBars data={[{ label: 'VNPay', value: 284 }, { label: 'Ví Sportigo', value: 96 }, { label: 'Tại quầy', value: 106 }]} format={(v) => `${v} Tr`} /></Card>
          </div>
          <div style={{ marginTop: 16 }}><Card title="Biểu đồ cột"><BarChart title="Doanh thu 6 tháng" data={['T7', 'T8', 'T9', 'T10', 'T11', 'T12'].map((l, i) => ({ label: l, value: [352, 389, 410, 398, 431, 486][i] }))} format={(v) => `${v} Tr`} /></Card></div>
          <div style={{ marginTop: 16 }}><Card pad={false}><DataTable rows={[{ id: 1, n: 'Bơi cơ bản K12', s: 'IN_PROGRESS', f: 1800000 }, { id: 2, n: 'Tennis trung cấp', s: 'OPEN', f: 3200000 }]} rowKey={(r) => r.id} onRowClick={() => {}} columns={[{ key: 'n', header: 'Lớp', render: (r) => <b>{r.n}</b> }, { key: 's', header: 'Trạng thái', render: (r) => <StatusChip status={r.s} /> }, { key: 'f', header: 'Học phí', render: (r) => money(r.f) }]} /></Card></div>
        </Section>

        <Section id="states" title="Trạng thái trang (Alert, Loading, Empty, Error)">
          <div className="grid grid-2" style={{ marginBottom: 12 }}>
            <Alert tone="info">Thông tin: đơn được giữ trong 15 phút.</Alert>
            <Alert tone="success">Thành công: đã thanh toán.</Alert>
            <Alert tone="warn">Cảnh báo: còn mục cần kiểm tra.</Alert>
            <Alert tone="error">Lỗi: mã khuyến mãi không hợp lệ.</Alert>
          </div>
          <div className="grid grid-3">
            <Card title="Đang tải"><Loading /></Card>
            <Card title="Rỗng"><Empty title="Chưa có lớp nào" action={<Button size="sm">Khám phá lớp</Button>}>Đăng ký lớp đầu tiên để bắt đầu.</Empty></Card>
            <Card title="Lỗi"><ErrorState error={new ApiError(500, 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.')} onRetry={() => {}} /></Card>
          </div>
        </Section>
      </div>
    </div>
  )
}
