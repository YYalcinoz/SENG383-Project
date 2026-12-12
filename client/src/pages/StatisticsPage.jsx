import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../auth/useAuth.js'
import { ROLE_HOME } from '../auth/roles.js'
import Loading from '../components/Loading.jsx'
import { useChild, VALID_CHILD_ID } from '../hooks/useChild.js'
import { describeSummary, isStatistics } from '../utils/statistics.js'
import { areaLabel } from '../utils/tasks.js'
import { addDays, formatDate, isValidDate, today, weekStartOf } from '../utils/week.js'
import './StatisticsPage.css'

// Bir satır: ad, "3 / 4, 75%" metni ve (görev varsa) çubuk. Çubuk süstür, aria-hidden'dır;
// bilgi metinde de yazılıdır, böylece renk ya da çubuk tek başına anlam taşımaz.
function StatRow({ label, summary, area }) {
  return (
    <div className="stat-row card" data-area={area}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{describeSummary(summary)}</span>
      {summary.count > 0 && (
        <div className="stat-bar" aria-hidden="true">
          <span style={{ width: `${summary.rate}%` }} />
        </div>
      )}
    </div>
  )
}

// FR-M7-01 … FR-M7-04: the parent and linked specialists see how many of the child's tasks
// were completed in one week, overall and per development area. Access is enforced by the
// backend (requireChildAccess); this page only shows what the API returns. The shown week
// is kept in the address (?week=), so a refresh or the Back button keeps it.
export default function StatisticsPage() {
  const { childId } = useParams()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const validId = VALID_CHILD_ID.test(childId)
  const childState = useChild(childId)
  const home = ROLE_HOME[user.role]

  // Adresteki hafta geçersizse yok sayılır ve backend bu haftayı döner
  const weekParam = searchParams.get('week')
  const requestedWeek = isValidDate(weekParam) ? weekParam : null

  const base = `/api/children/${encodeURIComponent(childId)}/statistics/weekly`
  const path = requestedWeek ? `${base}?weekStart=${encodeURIComponent(requestedWeek)}` : base

  // { path, status: 'ready' | 'error', statistics?, message? }. path, sonucun hangi çocuğa ve
  // haftaya ait olduğunu tutar; hafta değişince eski haftanın sayıları bir an bile gösterilmez.
  const [result, setResult] = useState(null)
  // Hafta butonlarından biriyle geçilince true olur; yeni hafta gelince odak başlığa taşınır
  const weekHeading = useRef(null)
  const focusWeekHeading = useRef(false)

  useEffect(() => {
    if (!validId) return
    // Sayfa cevaptan önce kapanırsa ya da hafta değişirse gelen cevap state'e yazılmaz
    let ignore = false

    apiFetch(path)
      .then((data) => {
        // Backend cevabı { statistics: { ... } } biçiminde sarılı gelir (SDD, Weekly statistics API format)
        if (!isStatistics(data?.statistics)) throw new Error('Unexpected response from the server')
        if (!ignore) setResult({ path, status: 'ready', statistics: data.statistics })
      })
      .catch((err) => {
        if (!ignore) setResult({ path, status: 'error', message: err.message })
      })

    return () => {
      ignore = true
    }
  }, [path, validId])

  const load = result?.path === path ? result : { status: 'loading' }

  // Hafta yüklenirken butonlar ekrandan kalkar ve klavye odağı sayfanın başına düşer.
  // Yeni hafta gelince odak hafta başlığına taşınır, ekran okuyucu yeni tarihleri okur.
  useEffect(() => {
    if (load.status === 'loading' || !focusWeekHeading.current) return
    focusWeekHeading.current = false
    weekHeading.current?.focus()
  }, [load.status, load.statistics?.weekStart])

  function goToWeek(weekStart) {
    focusWeekHeading.current = true
    setSearchParams({ week: weekStart })
  }

  // ?week= kaldırılır; parametre yokken sunucu içinde bulunulan haftayı döner
  function goToThisWeek() {
    focusWeekHeading.current = true
    setSearchParams({})
  }

  const shownWeek = load.status === 'ready' ? load.statistics.weekStart : null
  const showingThisWeek = shownWeek !== null && shownWeek === weekStartOf(today())

  // Önce çocuk, sonra istatistik hatası gösterilir (geçersiz id'de hiç istek atılmaz)
  const pageError =
    childState.status === 'error' ? childState.error : load.status === 'error' ? load.message : null

  if (pageError) {
    return (
      <main className="statistics-page">
        <h1>Weekly statistics</h1>
        <p role="alert" className="form-error">
          {pageError}
        </p>
        <Link to={home}>Back to home</Link>
      </main>
    )
  }

  if (childState.status === 'loading') return <Loading />

  const { child } = childState

  return (
    <main className="statistics-page">
      <h1>Weekly statistics</h1>
      <h2>{child.name}</h2>
      <Link to={home}>Back to home</Link>

      <section className="week" aria-label="Week">
        {load.status === 'loading' ? (
          <Loading />
        ) : (
          <>
            <div className="week-nav">
              <h3 ref={weekHeading} tabIndex={-1}>
                {formatDate(shownWeek)} – {formatDate(addDays(shownWeek, 6))}
              </h3>
              <div className="week-nav-buttons">
                <button type="button" className="button-quiet" onClick={() => goToWeek(addDays(shownWeek, -7))}>
                  ‹ Previous week
                </button>
                {/* Bu haftadayken kapalı: düğmeler yer değiştirmesin diye gizlenmez */}
                <button type="button" onClick={goToThisWeek} disabled={showingThisWeek}>
                  This week
                </button>
                <button type="button" className="button-quiet" onClick={() => goToWeek(addDays(shownWeek, 7))}>
                  Next week ›
                </button>
              </div>
            </div>

            <StatRow label="All areas" summary={load.statistics.total} />

            <h3 className="stat-heading">By development area</h3>
            <ul className="stat-list" aria-label="Statistics by development area">
              {load.statistics.byArea.map((entry) => (
                <li key={entry.area}>
                  <StatRow label={areaLabel(entry.area)} summary={entry} area={entry.area} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  )
}
