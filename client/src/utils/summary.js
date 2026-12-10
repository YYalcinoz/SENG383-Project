import { formatDate, isValidDate, today } from './week.js'

// AI özeti sayfasının yardımcıları (M8).

// Backend'deki RATINGS ile aynı olmalı (server/src/routes/summary.js)
export const RATINGS = [
  { value: 'helpful', label: 'Helpful' },
  { value: 'incorrect', label: 'Incorrect info' },
]

// Kaynak türleri ve her birinin bağlandığı sayfa (FR-M8-05). Sayfalarda kayıt başına bir
// adres yok, bu yüzden bağlantı kaydın bulunduğu sayfaya gider; etkinlik, schedule
// sayfasında kendi haftasıyla açılır.
const SOURCE_TYPES = {
  task: { label: 'Task', path: () => 'tasks' },
  event: { label: 'Calendar event', path: (date) => `schedule?week=${date}` },
  entry: { label: 'Specialist entry', path: () => 'entries' },
}

// generatedAt ISO 8601 UTC olarak gelir; kullanıcının kendi saat diliminde gösterilir:
// '8 Dec 2026 at 20:55' (HLX-119)
export function formatGeneratedAt(generatedAt) {
  const date = new Date(generatedAt)
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return `${formatDate(today(date))} at ${time}`
}

const isTimestamp = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value))

export const sourceLabel = (type) => SOURCE_TYPES[type]?.label ?? type

// childBase: '/parent/children/2' gibi, kullanıcının rolüne göre çocuğun sayfalarının başı
export const sourcePath = (childBase, source) => `${childBase}/${SOURCE_TYPES[source.type].path(source.date)}`

const isSource = (source) =>
  source !== null &&
  typeof source === 'object' &&
  Object.hasOwn(SOURCE_TYPES, source.type) &&
  Number.isInteger(source.id) &&
  typeof source.title === 'string' &&
  isValidDate(source.date)

const isRating = (value) => RATINGS.some((rating) => rating.value === value)

// Backend'in cevabı beklenen biçimde mi? İki biçim var: bir özet ya da kayıt olmayan bir
// hafta için { summary: null, message }. Beklenmeyen bir cevap sayfayı çökertmesin, hata
// olarak gösterilsin diye bu kontrolden geçirilir.
export function isSummaryResponse(data) {
  if (data === null || typeof data !== 'object') return false
  if (data.summary === null) return typeof data.message === 'string'
  const summary = data.summary
  return (
    summary !== null &&
    typeof summary === 'object' &&
    isValidDate(summary.weekStart) &&
    typeof summary.text === 'string' &&
    summary.aiGenerated === true &&
    isTimestamp(summary.generatedAt) &&
    Array.isArray(summary.sources) &&
    summary.sources.every(isSource) &&
    (summary.myRating === null || isRating(summary.myRating))
  )
}
