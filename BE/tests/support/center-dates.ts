import { centerDateOnly } from '../../src/lib/center-time.js'

// Dựng ngày giờ theo giờ trung tâm (UTC+7), tính tương đối so với hôm nay để test không hết hạn.
const DAY_MS = 24 * 60 * 60 * 1000

/** Giá trị cột @db.Time: giờ đồng hồ tại trung tâm */
export const time = (clock: string) => new Date(`1970-01-01T${clock}:00.000Z`)
export const text = (date: Date) => date.toISOString().slice(0, 10)
/** Ngày cách hôm nay `offset` ngày, ở 00:00 UTC như cột @db.Date */
export const day = (offset: number) => new Date(centerDateOnly(new Date()).getTime() + offset * DAY_MS)
/** Thời điểm `clock` giờ trung tâm của ngày `date` */
export const at = (date: Date, clock: string) => new Date(`${text(date)}T${clock}:00+07:00`)
