// Takvim etkinlikleri için ortak yardımcılar (M3)
import { addDays, isValidDate, weekStartOf } from './week.js'

// Backend'deki EVENT_TYPES ile aynı olmalı (server/src/routes/schedule.js)
export const EVENT_TYPES = ['school', 'support', 'health', 'sports', 'other']

// Backend'deki TIME_PATTERN ile aynı: 00:00–23:59
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const isTime = (value) => typeof value === 'string' && TIME_PATTERN.test(value)

// Backend'in sırasıyla aynı: tarih, başlangıç saati, id
export const byDateAndTime = (a, b) =>
  a.eventDate.localeCompare(b.eventDate) || a.startTime.localeCompare(b.startTime) || a.id - b.id

// '16:00–17:00', bitiş saati yoksa sadece '16:00'
export const timeOf = (event) => (event.endTime ? `${event.startTime}–${event.endTime}` : event.startTime)

// Backend'in gönderdiği bir etkinlik mi? Sayfa bu alanları sıralar ve gösterir, bozuk bir
// etkinlik sayfayı çökertmesin diye cevaplar bu kontrolden geçirilir.
export const isEvent = (event) =>
  event !== null &&
  typeof event === 'object' &&
  Number.isInteger(event.id) &&
  event.id > 0 &&
  typeof event.title === 'string' &&
  isValidDate(event.eventDate) &&
  isTime(event.startTime) &&
  (event.endTime === null || isTime(event.endTime)) &&
  EVENT_TYPES.includes(event.eventType) &&
  typeof event.creatorName === 'string'

// Bir haftanın cevabı beklenen biçimde mi: weekStart bir Pazartesi ve her etkinlik o haftanın
// bir gününde. Başka bir haftadaki etkinlik hiçbir güne düşmez ve sessizce kaybolurdu.
export function isScheduleResponse(data) {
  if (data === null || typeof data !== 'object') return false
  if (!isValidDate(data.weekStart) || weekStartOf(data.weekStart) !== data.weekStart) return false
  if (!Array.isArray(data.events)) return false
  const weekEnd = addDays(data.weekStart, 6)
  return data.events.every(
    (event) => isEvent(event) && event.eventDate >= data.weekStart && event.eventDate <= weekEnd
  )
}
