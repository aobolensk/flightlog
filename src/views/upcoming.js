import { grouped, countOf } from '../core/statistics.js'
import { layover, scheduledMinutes } from '../core/upcoming.js'
import { distance, duration, locale, tr } from '../i18n.js'
import { state } from '../state.js'
import { btn, drop } from '../ui/controls.js'
import { icon } from '../ui/icons.js'
import { canvasHTML } from '../ui/map.js'
import { searchField, yearPicker } from '../ui/navigation.js'
import { scheduledRow } from '../ui/schedule.js'

function schedulePicker(key, label) {
  const options = grouped(state.upcoming, key)
    .sort((a, b) => a.label.localeCompare(b.label, locale))
    .map((group) => [group.value, group.label])
  const choices = { '': label, ...Object.fromEntries(options) }
  return drop('schedule-' + key, choices, state.scheduleFilter[key] || '', label)
}

export function upcoming() {
  const { year, q } = state.scheduleFilter
  const title = `<h1>${tr('upcomingFlights')}</h1>`
  if (!state.upcoming.length) {
    return `<div class="wrapbox"><div class="titlebar">${title}</div>
      <section class="card empty">${icon('calendar', 36)}
        <h2>${tr('noUpcoming')}</h2><p class="muted">${tr('addUpcoming')}</p>
        ${btn('import', icon('import', 18) + tr('importCSV'), 'btn primary')}
      </section></div>`
  }
  return `<div class="wrapbox">
    <div class="titlebar">${title}
      <div class="row wrap">
        ${yearPicker(state.upcoming, year, 'schedule-year')}
        ${btn('export', icon('download', 17) + tr('export'), 'btn')}
      </div>
    </div>
    <div class="stack">
      <div class="toolbar schedule-toolbar">
        ${searchField('scheduleQuery', q)}
        ${schedulePicker('code', tr('allAirlines'))}
        ${schedulePicker('airport', tr('allAirports'))}
      </div>
      <div id="itinerary"></div>
    </div>
  </div>`
}

function agenda() {
  const monthFormat = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const visible = new Set(state.view)
  const sections = []
  let current
  for (const [i, f] of state.upcoming.entries()) {
    if (!visible.has(f)) continue
    const month = f.date.slice(0, 7)
    if (current?.month !== month) {
      current = { month, title: monthFormat.format(new Date(f.date)), rows: [] }
      sections.push(current)
    }
    current.rows.push(scheduledRow(f))
    const next = state.upcoming[i + 1]
    const gap = visible.has(next) && layover(f, next)
    if (gap) {
      current.rows.push(`<div class="layover">
        ${icon('time', 15)}${tr('layover', duration(gap), f.to)}
      </div>`)
    }
  }
  return sections
    .map(
      ({ title, rows }) =>
        `<section class="card schedule-month"><h2>${title}</h2>${rows.join('')}</section>`,
    )
    .join('')
}

function scheduleTotals() {
  const sum = (values, format) =>
    values.every(Number.isFinite) ? format(values.reduce((acc, value) => acc + value, 0)) : '-'
  const metrics = [
    ['flights', tr('flightCount'), state.view.length],
    ['time', tr('plannedTime'), sum(state.view.map(scheduledMinutes), duration)],
    [
      'distance',
      tr('distance'),
      sum(
        state.view.map((f) => f.km),
        distance,
      ),
    ],
    ['airport', tr('airports'), countOf(state.view, 'airport')],
  ]
  return metrics
    .map(
      ([symbol, name, value]) => `<div>
    <small>${icon(symbol, 17)}${name}</small><strong>${value}</strong>
  </div>`,
    )
    .join('')
}

export function itinerary() {
  if (!state.view.length) {
    return `<section class="card empty">
      ${icon('calendar', 32)}<h3>${tr('noResults')}</h3>
      ${btn('showUpcoming', tr('resetFilters'), 'btn')}
    </section>`
  }
  return `<div class="schedule-layout">
    <div class="stack agenda">${agenda()}</div>
    <aside class="card schedule-summary">
      <div class="schedule-totals">${scheduleTotals()}</div>
      <button type="button" class="link map-toggle" data-action="scheduleMap"
        aria-controls="scheduleMap" aria-expanded="${state.scheduleMapOpen}">
        ${icon('map', 16)}${tr('flightMap')}${icon('down', 14)}
      </button>
      <div id="scheduleMap" class="mini">${canvasHTML()}</div>
      <small>${tr('scheduleInfo')}</small>
    </aside>
  </div>`
}
