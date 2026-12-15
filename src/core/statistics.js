import { average, total, unique } from './aggregate.js'
import { prefs, state } from '../state.js'
import { countryName, days, localCity, locale, months, tr, translate } from '../i18n.js'
import { airportLabel, carrier } from './directory.js'

export const countOf = (items, k) =>
  unique(items.flatMap((f) => values(f, k))).filter((x) => x !== '?').length

export function values(f, k) {
  switch (k) {
    case 'airport':
      return unique([f.from, f.to])
    case 'country':
      return f.countries.length ? f.countries : ['?']
    case 'pair':
      return [[f.from, f.to].sort().join(' - ')]
    case 'weekday':
      return [String(new Date(f.date + 'T12:00Z').getUTCDay())]
    case 'hour':
      return [(f.real[0] || f.plan[0] || f.real[1] || f.plan[1]).slice(11, 13) || '?']
    case 'punctuality':
      return [
        f.delay == null
          ? '?'
          : f.delay < 0
            ? 'early'
            : f.delay < prefs.threshold
              ? 'onTime'
              : f.delay < 60
                ? 'delay'
                : 'oneHourPlus',
      ]
    case 'range':
      return [
        f.km == null
          ? '?'
          : f.km < 1000
            ? 'short'
            : f.km < 3000
              ? 'medium'
              : f.km < 6000
                ? 'long'
                : 'veryLong',
      ]
    default:
      return [f[k] || '?']
  }
}

export function dimLabel(k, v, expanded = false) {
  if (v === '?') return tr('noData')
  switch (k) {
    case 'airport':
    case 'from':
    case 'to': {
      const label = expanded ? airportLabel(v) : localCity(v)
      return v === label ? v : v + ' / ' + label
    }
    case 'country':
      return countryName(v)
    case 'range':
      return tr(v)
    case 'punctuality':
      return v === 'onTime'
        ? tr('within', prefs.threshold - 1)
        : v === 'delay'
          ? prefs.threshold + '-59 ' + tr('minute')
          : tr(v)
    case 'code':
      return carrier(v)[1]
    case 'weekday':
      return days[+v]
    case 'month':
      return months[+v - 1]
    case 'hour':
      return v + ':00'
    case 'reason':
      return v === 'BUSINESS' ? tr('work') : translate(v)
    default:
      return translate(v)
  }
}

export const airportTitle = (k, v) =>
  ['airport', 'from', 'to'].includes(k) ? dimLabel(k, v, true) : ''

export function grouped(list, k) {
  const groups = new Map()
  for (const f of list)
    for (const v of values(f, k)) {
      if (!groups.has(v)) groups.set(v, [])
      groups.get(v).push(f)
    }
  return [...groups].map(([value, items]) => ({
    value,
    items,
    label: dimLabel(k, value),
    title: airportTitle(k, value),
    count: items.length,
    km: total(items, 'km'),
    air: total(items, 'air'),
    delay: average(items, 'delay'),
    onTime: onTime(items),
  }))
}

export function onTime(items) {
  const known = items.filter((f) => f.delay != null)
  return known.length
    ? Math.round((known.filter((f) => f.delay < prefs.threshold).length / known.length) * 100)
    : null
}

export function pivots() {
  const rows = grouped(state.view, state.group).flatMap((g) =>
    state.secondary
      ? grouped(g.items, state.secondary).map((s) => ({
          ...s,
          label: g.label + ' / ' + s.label,
          title: g.title || s.title ? (g.title || g.label) + ' / ' + (s.title || s.label) : '',
          value: g.value,
          second: s.value,
        }))
      : [g],
  )
  return rows.sort((a, b) => {
    if (a[state.order] == null || b[state.order] == null)
      return (a[state.order] == null) - (b[state.order] == null)
    return (
      (state.descending ? -1 : 1) *
      (state.order === 'label'
        ? a.label.localeCompare(b.label, locale)
        : a[state.order] - b[state.order])
    )
  })
}
