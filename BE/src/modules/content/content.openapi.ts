const landingFacilityBody = {
  type: 'object',
  properties: {
    name: { type: 'string', maxLength: 160 },
    description: { type: 'string', maxLength: 300, nullable: true },
    imageUrl: { type: 'string', nullable: true, description: 'URL ảnh (tải lên qua /uploads/images với purpose=content); để trống thì trang chủ dùng ảnh mặc định' },
    sortOrder: { type: 'integer', minimum: 0, description: 'Số nhỏ đứng trước' },
    isActive: { type: 'boolean', description: 'false = ẩn khỏi trang chủ' },
  },
}
const managerOnly = { 401: { description: 'Chưa đăng nhập' }, 403: { description: 'Chỉ Center Manager' } }
const idParam = [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }]

export const contentPaths = {
  '/landing-facilities': {
    get: { tags: ['Website Content'], summary: 'Danh sách cơ sở vật chất trên trang chủ (kể cả mục đang ẩn)', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Danh sách theo sortOrder' }, ...managerOnly } },
    post: { tags: ['Website Content'], summary: 'Thêm cơ sở vật chất cho trang chủ', security: [{ bearerAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { ...landingFacilityBody, required: ['name'] } } } }, responses: { 201: { description: 'Đã thêm' }, 400: { description: 'Dữ liệu không hợp lệ' }, ...managerOnly } },
  },
  '/landing-facilities/{id}': {
    put: { tags: ['Website Content'], summary: 'Sửa, sắp xếp hoặc ẩn/hiện một cơ sở vật chất', security: [{ bearerAuth: [] }], parameters: idParam, requestBody: { required: true, content: { 'application/json': { schema: landingFacilityBody } } }, responses: { 200: { description: 'Đã cập nhật' }, 400: { description: 'Dữ liệu không hợp lệ' }, 404: { description: 'Không tìm thấy' }, ...managerOnly } },
    delete: { tags: ['Website Content'], summary: 'Xóa một cơ sở vật chất khỏi trang chủ', security: [{ bearerAuth: [] }], parameters: idParam, responses: { 200: { description: 'Đã xóa' }, 404: { description: 'Không tìm thấy' }, ...managerOnly } },
  },
  '/public/landing': {
    get: { tags: ['Public Content'], summary: 'Lấy nội dung Landing và số liệu thật (facilities = cơ sở vật chất đang hiển thị)', responses: { 200: { description: 'Dữ liệu Landing' } } },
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
