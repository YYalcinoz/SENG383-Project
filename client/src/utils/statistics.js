import { isValidDate } from './week.js'

// Haftalık istatistik (M7) için ortak yardımcılar.

const isCount = (value) => Number.isInteger(value) && value >= 0

// { done, count, rate } geçerli mi: done <= count, rate 0–100 arası tam sayı; hiç görev yoksa
// (count 0) rate null olmalı, görev varsa null olamaz
const isSummary = (summary) =>
  summary !== null &&
  typeof summary === 'object' &&
  isCount(summary.done) &&
  isCount(summary.count) &&
  summary.done <= summary.count &&
  (summary.rate === null || (Number.isInteger(summary.rate) && summary.rate >= 0 && summary.rate <= 100)) &&
  (summary.count === 0) === (summary.rate === null)

// Backend'in döndürdüğü istatistik beklenen biçimde mi? Beklenmeyen bir cevap sayfayı
// çökertmesin, hata olarak gösterilsin diye cevap bu kontrolden geçirilir.
export const isStatistics = (value) =>
  value !== null &&
  typeof value === 'object' &&
  isValidDate(value.weekStart) &&
  isValidDate(value.weekEnd) &&
  isSummary(value.total) &&
  Array.isArray(value.byArea) &&
  value.byArea.every((entry) => isSummary(entry) && typeof entry.area === 'string')

// '3 / 4, 75%' ya da hiç görev yoksa 'No tasks this week'. Yüzde 0 ile "görev yok" ayrı şeylerdir.
export const describeSummary = ({ done, count, rate }) =>
  count === 0 ? 'No tasks this week' : `${done} / ${count}, ${rate}%`
