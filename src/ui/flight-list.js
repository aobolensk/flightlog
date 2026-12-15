import { prefs, state } from '../state.js'
import { matches } from '../core/filter.js'
import { icon } from './icons.js'
import { dateLabel, distance, duration, localCity, statuses, tr } from '../i18n.js'
import { btn, logo } from './controls.js'
import { esc } from '../escape.js'
import { airportLabel } from '../core/directory.js'
import { isUpcoming, scheduledMinutes } from '../core/upcoming.js'
import { departureLabel } from './schedule.js'

export function empty() {
  const allStatuses = { ...state.filter, status: 'all' }
  if (state.filter.status !== 'all' && state.flights.some((f) => matches(f, allStatuses)))
    return `<div class="empty">${icon('flights', 32)}<h3>${tr('noStatus')}</h3>${btn('anyStatus', tr('anyStatus'), 'btn')}</div>`
  return `<div class="empty">${icon('flights', 32)}<h3>${state.flights.length ? tr('noResults') : tr('empty')}</h3>${state.flights.length ? btn('reset', tr('resetFilters'), 'btn') : btn('import', tr('importCSV'), 'btn primary')}</div>`
}

function flightRow(f) {
  const upcoming = isUpcoming(f)
  const endpoint = (code, text) => `<span title="${esc(airportLabel(code))}">${esc(text)}</span>`
  const status =
    f.status !== 'flown'
      ? statuses[f.status]
      : f.r['Diverted To']
        ? tr('diverted')
        : f.delay == null
          ? tr('completed')
          : f.delay === 0
            ? tr('onTime')
            : tr(f.delay > 0 ? 'lateBy' : 'earlyBy', Math.abs(f.delay))
  return btn(
    'detail:' + f.i,
    `${logo(f.code)}
    <div class="flight-route">
      <div class="route">${endpoint(f.from, f.from)} ${icon('plane', 17)} ${endpoint(f.to, f.to)}</div>
      <small class="places">${endpoint(f.from, localCity(f.from))} - ${endpoint(f.to, localCity(f.to))}</small>
    </div>
    <div class="number">${esc(f.no)}<small>${esc(f.company)}</small></div>
    <div class="extra">${esc(f.type) || '-'}<small>${esc(f.tail) || '-'}</small></div>
    <div class="extra right">${duration(upcoming ? scheduledMinutes(f) : f.air)}<small>${distance(f.km)}</small></div>
    <div class="right">${dateLabel(f.date)}<small class="${f.delay >= prefs.threshold || f.status === 'canceled' ? 'bad' : f.delay != null ? 'good' : ''}">${upcoming ? departureLabel(f) : status}</small></div>
    ${icon('right', 17)}`,
    'flight',
  )
}

export function flightList(list) {
  return list.length ? `<div class="flights">${list.map(flightRow).join('')}</div>` : empty()
}
