import { timeOf } from '../utils/events.js'
import { formatDay, weekDays } from '../utils/week.js'
import './WeekDays.css'

// The days of one week, Monday to Sunday, each with that day's events (time and title).
// Used on the weekly schedule page and on the child's schedule page.
//
// events: the week's events, sorted with byDateAndTime
// showEmptyDays: if false, days without events are not shown at all
// dayHeading: the heading level of the days; can be set so the page's heading order has no gap
// today: today's date (YYYY-MM-DD); that day is highlighted and gets a visible "Today" label and
//   aria-current="date". The label is outside the heading, so the day's name ("Fri 20 Nov") does not change.
export default function WeekDays({
  weekStart,
  events,
  showEmptyDays = true,
  dayHeading: DayHeading = 'h4',
  today,
}) {
  const days = weekDays(weekStart)
    .map((day) => ({ day, events: events.filter((e) => e.eventDate === day) }))
    .filter(({ events: dayEvents }) => showEmptyDays || dayEvents.length > 0)

  return (
    <ol className="week-days">
      {days.map(({ day, events: dayEvents }) => (
        <li
          key={day}
          className={day === today ? 'week-day week-day--today' : 'week-day'}
          aria-labelledby={`day-${day}`}
          aria-current={day === today ? 'date' : undefined}
        >
          <div className="week-day-heading">
            <DayHeading id={`day-${day}`}>{formatDay(day)}</DayHeading>
            {/* Today is also said in words, so that colour is not the only sign */}
            {day === today && <span className="today-label">Today</span>}
          </div>
          {dayEvents.length === 0 ? (
            <p className="no-events">No events</p>
          ) : (
            <ul className="event-list">
              {dayEvents.map((e) => (
                <li key={e.id}>
                  <span className="event-time">{timeOf(e)}</span>
                  {/* Shown as plain text, never inserted as HTML */}
                  <span className="event-title">{e.title}</span>
                  <span className="event-type">{e.eventType}</span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  )
}
