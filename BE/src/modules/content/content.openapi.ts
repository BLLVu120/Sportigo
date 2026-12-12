export const contentPaths = {
  '/public/landing': {
    get: { tags: ['Public Content'], summary: 'Lấy nội dung Landing và số liệu thật', responses: { 200: { description: 'Dữ liệu Landing' } } },
  },
  '/public/private-courses': {
    get: { tags: ['Public Content'], summary: 'Danh sách khóa huấn luyện 1–1 đang mở (công khai)', responses: { 200: { description: 'Khóa 1–1 kèm môn và HLV đang dạy' } } },
  },
  '/members/me/home': {
    get: { tags: ['Member Home'], summary: 'Dữ liệu trang chủ hội viên', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Hồ sơ, lịch tuần, đề xuất và hoạt động gần đây' }, 401: { description: 'Chưa đăng nhập' } } },
  },
  '/reports/dashboard': {
    get: { tags: ['Reports'], summary: 'Số liệu dashboard Center Manager', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Số liệu vận hành hiện tại' }, 403: { description: 'Sai quyền' } } },
  },
} as const
