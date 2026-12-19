import { prefs, state } from '../state.js'
import { matches } from '../core/filter.js'
import { airport } from '../core/airports.js'
import { arc, point } from '../core/geometry.js'
import { isUpcoming } from '../core/upcoming.js'

export function mapFlights(filtered, upcoming, filter, mode) {
  const future = new Set(upcoming)
  const history = filtered.filter((f) => !future.has(f))
  if (mode === 'past') return history
  const criteria = { ...filter, status: 'all' }
  const planned = upcoming.filter((f) => matches(f, criteria))
  if (mode === 'upcoming') return planned
  if (filter.status === 'canceled' || filter.status === 'partial') return history
  return history.concat(planned)
}

export const densityScale = ['#52c9ff', '#ffd353', '#ff6459']

function densityColor(count, max) {
  const t = ((count - 1) / Math.max(1, max - 1)) * (densityScale.length - 1)
  const i = Math.floor(t)
  if (i === t) return densityScale[i]
  const channel = (color, n) => parseInt(color.slice(n, n + 2), 16)
  return (
    '#' +
    [1, 3, 5]
      .map((n) => {
        const a = channel(densityScale[i], n)
        const b = channel(densityScale[i + 1], n)
        return Math.round(a + (b - a) * (t - i))
          .toString(16)
          .padStart(2, '0')
      })
      .join('')
  )
}

function lineColor(f, count, max) {
  if (prefs.color === 'density') return densityColor(count, max)
  if (prefs.color === 'code') return state.airlineColors.get(f.code) || prefs.accent
  if (prefs.color !== 'delay') return prefs.accent
  if (f.delay == null) return '#aabacd'
  return f.delay >= prefs.threshold ? '#ff746d' : '#5ee3ac'
}

export function mapData(flights, now = Date.now()) {
  const nodes = new Map()
  const counts = new Map()
  const lanes = new Map()
  const lines = []
  let max = 0
  let upcoming = 0
  for (const f of flights) {
    for (const code of [f.from, f.to]) {
      if (!airport(code)) continue
      if (!nodes.has(code))
        nodes.set(code, { code, pos: point(airport(code)), count: 0, recent: [] })
      const node = nodes.get(code)
      node.count++
      node.recent.push({ from: f.from, to: f.to, date: f.date })
    }
    if (!f.track && !(f.a && f.b)) continue
    const count = (counts.get(f.route) || 0) + 1
    counts.set(f.route, count)
    max = Math.max(max, count)
  }
  for (const f of flights) {
    if (!f.track && !(f.a && f.b)) continue
    const planned = isUpcoming(f, now)
    if (planned) upcoming++
    const count = counts.get(f.route)
    const color = lineColor(f, count, max)
    const line = { f, color, count, planned, offset: 0 }
    if (f.track) {
      for (const points of f.track) if (points.length > 1) lines.push({ ...line, points })
      continue
    }
    const pair = [f.from, f.to].sort().join('/')
    if (!lanes.has(pair)) lanes.set(pair, new Map())
    const group = lanes.get(pair)
    const direction = prefs.color === 'density' || planned ? f.route : pair
    const key = [direction, color, planned ? 'upcoming' : f.status].join('/')
    if (group.has(key)) continue
    line.points = arc(point(f.a), point(f.b))
    group.set(key, line)
    lines.push(line)
  }
  // Separate overlapping estimates on screen without moving recorded tracks.
  for (const group of lanes.values()) {
    let index = 0
    for (const line of group.values()) {
      const sign = line.f.from < line.f.to ? 1 : -1
      line.offset = sign * (index++ - (group.size - 1) / 2) * 8
    }
  }
  const pins = [...nodes.values()].sort((a, b) => a.code.localeCompare(b.code, 'en'))
  for (const pin of pins)
    pin.recent = pin.recent.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3)
  return { pins, lines, max, upcoming }
}
