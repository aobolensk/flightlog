import { prefs, state } from '../state.js'
import { countOf, dimLabel, grouped, onTime } from '../core/statistics.js'
import { total } from '../core/aggregate.js'
import {
  charts,
  dateLabel,
  deltaLabel,
  distance,
  duration,
  metrics,
  months,
  num,
  shortDays,
  tr,
  units,
} from '../i18n.js'
import { btn, drop, logo } from './controls.js'
import { icon } from './icons.js'
import { esc } from '../escape.js'

export function summary() {
  if (!prefs.metrics.length) return ''
  const timely = onTime(state.view)
  const sum = (k, format) =>
    state.view.length && !state.view.some((f) => f[k] != null)
      ? '-'
      : format(total(state.view, k), true)
  const data = {
    flights: num(state.view.length),
    distance: sum('km', distance),
    time: sum('air', duration),
    airport: countOf(state.view, 'airport'),
    country: countOf(state.view, 'country'),
    airline: countOf(state.view, 'code'),
    aircraft: countOf(state.view, 'tail'),
    clock: sum('block', duration),
    punctuality: timely == null ? '-' : timely + '%',
    routes: countOf(state.view, 'route'),
  }
  const keys = prefs.metrics,
    cols = Math.ceil(keys.length / Math.ceil(keys.length / 6))
  const icons = { routes: 'distance', clock: 'time', punctuality: 'check' }
  const cards = keys.map((key, index) => {
    const value = data[key]
    const long = String(value).replace(/<[^>]*>/g, '').length > 12
    const label = `<span>${icon(icons[key] || key, 20)} ${metrics[key]}</span>`
    const number = `<strong class="${long ? 'long' : ''}">${value}</strong>`
    return btn('metric:' + key, label + number, index % cols ? 'stat' : 'stat round')
  })
  return `<div class="summary" style="--n:${cols}">${cards.join('')}</div>`
}

export function activity() {
  const dim = prefs.chart,
    groups = grouped(state.view, dim)
  const keys =
    dim === 'month'
      ? months.map((_, i) => String(i + 1).padStart(2, '0'))
      : dim === 'weekday'
        ? ['1', '2', '3', '4', '5', '6', '0']
        : dim === 'hour'
          ? Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
          : groups.map((g) => g.value).sort()
  const series = keys.map(
    (v) => groups.find((g) => g.value === v) || { value: v, [state.chartKey]: 0 },
  )
  const peak = Math.max(1, ...series.map((g) => g[state.chartKey])),
    step = Math.ceil(peak / 4),
    n = series.length
  const formatted = (v) =>
    state.chartKey === 'air' ? duration(v) : state.chartKey === 'km' ? distance(v) : num(v)
  const label = (v) => (dim === 'weekday' ? shortDays[+v] : dim === 'hour' ? v : dimLabel(dim, v))
  const title = { count: tr('activity'), km: tr('distance'), air: tr('airTime') }[state.chartKey]
  const html = series
    .map((g, i) => {
      const value = g[state.chartKey],
        height = (100 * value) / (4 * step)
      return `<button type="button" class="bar" data-action="drill:${dim}:${g.value}" ${!value ? 'disabled' : ''} title="${dimLabel(dim, g.value)} / ${formatted(value)}" style="--h:${height}%">
      ${value && state.chartKey === 'count' && n <= 12 ? `<b>${value}</b>` : ''}<i></i><small>${i % Math.ceil(n / 12) ? '' : label(g.value)}</small></button>`
    })
    .join('')
  const tick = (v) =>
    state.chartKey === 'air'
      ? num(v / 60) + (prefs.language === 'ru' ? tr('hour') : prefs.language === 'zh' ? '时' : 'h')
      : state.chartKey === 'km'
        ? Math.round((v * units[prefs.unit][1]) / 1000) + 'k'
        : v
  return `<section class="card activity"><div class="between cardhead"><h2>${title}</h2>${drop('chart', charts, dim, tr('chartGroup'))}</div>
    <div class="chart">${Array.from({ length: 5 }, (_, i) => `<div class="gridline" style="--offset:${i * 25}%"><small>${tick(step * i)}</small></div>`).join('')}${html}</div>
    <div class="between chartfoot">${drop('chartKey', { count: tr('flightCount'), km: tr('distance'), air: tr('airTime') }, state.chartKey, tr('chartValue'))}${btn('page:stats', tr('stats') + ' ' + icon('right', 15), 'link')}</div></section>`
}
const drillButton = (k, v, body, cls, title) =>
  btn('drill:' + k + ':' + encodeURIComponent(v), body, cls, title)

export function topList() {
  const k = prefs.rank
  const groups = grouped(state.view, k).sort((a, b) => b.count - a.count)
  const rows = k === 'code' ? groups : groups.slice(0, 5)
  const choices = {
    code: tr('airlines'),
    airport: tr('airports'),
    country: tr('countries'),
    type: tr('aircraft'),
    pair: tr('routes'),
  }
  const ranks = rows.map((g, index) => {
    const badge = k === 'code' ? logo(g.value, true) : `<span class="subtle">${index + 1}</span>`
    const width = (g.count / rows[0].count) * 100
    const bar = `<div class="grow stack">
      <span>${esc(g.label)}</span>
      <div class="track"><i style="--width:${width}%"></i></div>
    </div>`
    return drillButton(k, g.value, badge + bar + `<b>${g.count}</b>`, 'rank', g.title)
  })
  return `<section class="card">
    <div class="between cardhead">
      <h2>${tr('frequent')}</h2>${drop('rank', choices, k, tr('ranking'))}
    </div>
    <div class="ranks ${k === 'code' ? 'airline-ranks' : ''}">${ranks.join('')}</div>
    ${k === 'code' ? btn('airlines', tr('allAirlines') + icon('right', 15), 'link airline-link') : ''}
  </section>`
}

export function records() {
  const rows = [
    ['km', tr('longest'), distance, 1],
    ['km', tr('shortest'), distance, -1],
    ['air', tr('longestTime'), duration, 1],
    ['delay', tr('mostDelayed'), deltaLabel, 1],
  ]
  return `<section class="card stack"><h2>${tr('records')}</h2>${rows
    .map(([k, label, fmt, sign]) => {
      const f = state.view
        .filter((f) => f[k] != null && (k !== 'delay' || f.delay > 0))
        .sort((a, b) => sign * (b[k] - a[k]))[0]
      return f
        ? btn(
            'detail:' + f.i,
            `<div>${label}<small>${f.route} / ${dateLabel(f.date)}</small></div><b>${fmt(f[k])}</b>`,
            'record',
          )
        : ''
    })
    .join('')}</section>`
}
