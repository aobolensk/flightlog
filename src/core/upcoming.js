import { elapsed } from './time.js'

const dates = new Map()
const day = 86400000

function localDay(now, zone = 'UTC') {
  if (!dates.has(zone)) {
    dates.set(zone, new Intl.DateTimeFormat('sv-SE', { timeZone: zone }))
  }
  return dates.get(zone).format(now)
}

function plannedTime(gate, runway) {
  return [gate, runway].find(Number.isFinite)
}

export const departure = (f) => plannedTime(f.p[0], f.p[1])
export const arrival = (f) => plannedTime(f.p[3], f.p[2])
export const scheduledMinutes = (f) => elapsed(departure(f), arrival(f))

export function daysUntil(f, now) {
  const today = localDay(now, f.a?.[4])
  return (Date.parse(f.date) - Date.parse(today)) / day
}

export function isUpcoming(f, now = Date.now()) {
  if (f.status !== 'scheduled') return false
  const start = departure(f)
  return start == null ? daysUntil(f, now) >= 0 : start > now
}

export function upcomingFlights(flights, now = Date.now()) {
  const start = (f) => departure(f) ?? Date.parse(f.date)
  return flights.filter((f) => isUpcoming(f, now)).sort((a, b) => start(a) - start(b))
}

// Show gaps only between consecutive legs at the same airport.
export function layover(first, second) {
  if (!second || first.to !== second.from) return null
  const gap = elapsed(arrival(first), departure(second))
  return gap > 0 && gap < 24 * 60 ? gap : null
}
