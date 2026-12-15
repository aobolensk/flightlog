import { airport, airportCode, carrier } from './directory.js'
import { airlineId } from './airlines.js'
import { elapsed, mins, utc } from './time.js'
import { angle, point } from './geometry.js'
import { unique } from './aggregate.js'

export const stages = ['Gate Departure', 'Take off', 'Landing', 'Gate Arrival']

export const rawKey = (r, from = r.From, to = r.To, airline = r.Airline) =>
  [r.Date, airline, r.Flight, from, to].join('|')
export const idKey = 'Flight Flighty ID'
export const keyOf = (r) => r[idKey] || rawKey(r)

export function flight(r, i, log) {
  const from = airportCode(r.From),
    to = airportCode(r['Diverted To'] || r.To),
    a = airport(from, log.custom),
    b = airport(to, log.custom)
  const plan = stages.map((s) => r[s + ' (Scheduled)'] || ''),
    real = stages.map((s) => r[s + ' (Actual)'] || '')
  const times = (v, end) => v.map((s, i) => utc(s, (i < 2 ? a : end)?.[4]))
  const p = times(plan, airport(r.To, log.custom)),
    t = times(real, b)
  const canceled = /^(true|yes|1)$/i.test(r.Canceled)
  const status = canceled
    ? 'canceled'
    : real[2] || real[3]
      ? 'flown'
      : real[0] || real[1]
        ? 'partial'
        : 'scheduled'
  const air = elapsed(t[1], t[2]),
    block = elapsed(t[0], t[3]),
    planned = elapsed(p[0], p[3])
  const delay = r['Diverted To'] ? null : mins(p[3], t[3])
  const code = airlineId(r),
    company = carrier(code),
    no = (company[0] + ' ' + (r.Flight || '')).trim()
  const key = keyOf(r),
    saved = Object.hasOwn(log.tracks, key) ? log.tracks[key] : null
  const adsb = saved?.source === 'adsb'
  const track = adsb ? saved.segments : saved
  let km = a && b ? angle(point(a), point(b)) * 6371.0088 : null
  if (track)
    km = track.reduce(
      (sum, seg) =>
        sum + seg.reduce((n, q, j) => n + (j ? angle(seg[j - 1], q) * 6371.0088 : 0), 0),
      0,
    )
  return {
    r,
    i,
    key,
    from,
    to,
    a,
    b,
    plan,
    real,
    p,
    t,
    air,
    block,
    planned,
    status,
    delay,
    km,
    no,
    code,
    track,
    adsb,
    taxiOut: elapsed(t[0], t[1]),
    taxiIn: elapsed(t[2], t[3]),
    late: mins(p[0], t[0]),
    date: r.Date,
    year: r.Date.slice(0, 4),
    month: r.Date.slice(5, 7),
    route: from + ' - ' + to,
    type: r['Aircraft Type Name'] || '',
    tail: r['Tail Number'] || '',
    seat: r['Seat Type'] || '',
    cabin: r['Cabin Class'] || '',
    reason: r['Flight Reason'] || '',
    countries: unique([a?.[1], b?.[1]]),
    company: company[1],
  }
}

export const registration = (f) => f.tail.toUpperCase().replace(/[- ]/g, '')
