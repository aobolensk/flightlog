import { state } from '../state.js'
import { btn, drop } from './controls.js'
import { esc } from '../escape.js'
import { dimensions, filterNames, statuses, tr } from '../i18n.js'
import { airportTitle, dimLabel } from '../core/statistics.js'
import { icon } from './icons.js'
import { unique } from '../core/aggregate.js'

export function chips() {
  const items = Object.entries(state.filter).filter(
    ([k, v]) => v && k !== 'q' && k !== 'year' && !(k === 'status' && v === 'flown'),
  )
  return items
    .map(([k, v]) =>
      btn(
        'clear:' + k,
        esc(
          k === 'status' ? statuses[v] : dimensions[k] ? dimLabel(k, v) : filterNames[k] + ' ' + v,
        ) + icon('close', 15),
        'chip',
        airportTitle(k, v),
      ),
    )
    .join('')
}

export function yearPicker(flights, year, name = 'year') {
  const years = unique(flights.map((f) => f.year))
    .sort()
    .reverse()
  const choices = { all: tr('allTime'), ...Object.fromEntries(years.map((y) => ['y' + y, y])) }
  const value = !year || year === 'all' ? 'all' : 'y' + year
  return drop(name, choices, value, tr('period'), 'calendar')
}

export function searchField(id, value) {
  return `<label class="search">${icon('search')}<input type="search" aria-label="${tr('search')}" id="${id}" placeholder="${tr('searchHint')}" value="${esc(value)}"></label>`
}

export function periods() {
  const n = Object.keys(state.filter).filter(
    (k) => state.filter[k] && k !== 'year' && !(k === 'status' && state.filter[k] === 'flown'),
  ).length
  return (
    yearPicker(state.flights, state.filter.year) +
    btn(
      'filters',
      icon('filter', 17) + (n ? `${tr('filters')} (${n})` : ''),
      n ? 'btn' : 'circle',
      tr('filters'),
    )
  )
}

export function heading(title) {
  return `<div class="titlebar"><h1>${title}</h1><div class="row wrap">${periods()}${btn('export', icon('download', 17) + ' ' + tr('export'), 'btn')}</div></div>`
}
