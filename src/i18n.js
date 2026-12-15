import { prefs, state } from './state.js'
import { airport, airportCode, customCode } from './core/airports.js'
import en from './locales/en.json' with { type: 'json' }
import zh from './locales/zh.json' with { type: 'json' }
import ru from './locales/ru.json' with { type: 'json' }
import de from './locales/de.json' with { type: 'json' }
import geoCodes from './data/map-labels.json' with { type: 'json' }
import airportNames from './data/airport-names.json' with { type: 'json' }

const translations = { en, zh, ru, de }

export const languages = { en: 'English', zh: '简体中文', ru: 'Русский', de: 'Deutsch' }

export function cityNames(code, record = airport(code)) {
  const translated = Object.values(airportNames[airportCode(code)] || {}).flat()
  return [record?.[0], record?.[6], ...translated].filter(Boolean)
}

export function localCity(code, record = airport(code)) {
  const key = airportCode(code)
  const translated = airportNames[key]?.[prefs.language]?.[0]
  return state.log.custom[customCode(key)]?.[0] || translated || record?.[0] || code
}

export function localAirport(code, record = airport(code)) {
  const key = airportCode(code)
  const translated = airportNames[key]?.[prefs.language]?.[1]
  return state.log.custom[customCode(key)]?.[6] || translated || record?.[6]
}

let locale, region, numbers, shortDate, longDate, months, shortDays, days, geoLabels
let labels,
  stageNames,
  units,
  statuses,
  dimensions,
  metrics,
  charts,
  filterNames,
  sorts,
  tableColumns

export function tr(key, ...values) {
  const text = translations[prefs.language].messages[key]
  return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => values[i]) : text
}

export function setLanguage(code) {
  prefs.language = Object.hasOwn(languages, code) ? code : 'en'

  locale = { en: 'en-US', zh: 'zh-CN', ru: 'ru-RU', de: 'de-DE' }[prefs.language]

  region = new Intl.DisplayNames([locale], { type: 'region' })
  numbers = new Intl.NumberFormat(locale, { useGrouping: 'always', maximumFractionDigits: 0 })
  const dateFormat = (opts) => new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' })
  shortDate = dateFormat({ day: 'numeric', month: 'short', year: 'numeric' })
  longDate = dateFormat({ day: 'numeric', month: 'long', year: 'numeric' })
  const headings = (n, opts, stamp) => {
    const fmt = dateFormat(opts)
    return Array.from({ length: n }, (_, i) => {
      const text = fmt.format(stamp(i)).replace(/\.$/, '')
      return text[0].toLocaleUpperCase(locale) + text.slice(1)
    })
  }
  months = headings(12, { month: 'short' }, (i) => Date.UTC(2023, i, 1))
  shortDays = headings(7, { weekday: 'short' }, (i) => Date.UTC(2023, 0, i + 1))
  days = headings(7, { weekday: 'long' }, (i) => Date.UTC(2023, 0, i + 1))
  const names = new Intl.DisplayNames([locale], { type: 'region', style: 'short' })
  geoLabels = geoCodes.map(([code, x, y]) => [names.of(code).toLocaleUpperCase(locale), x, y])
  labels = {
    BUSINESS: tr('business'),
    LEISURE: tr('leisure'),
    ECONOMY: tr('economy'),
    PREMIUM_ECONOMY: tr('premium'),
    FIRST: tr('first'),
    WINDOW: tr('window'),
    AISLE: tr('aisle'),
    MIDDLE: tr('middle'),
    OTHER: tr('other'),
  }
  stageNames = [tr('gateOut'), tr('takeoff'), tr('landing'), tr('gateIn')]
  units = { km: [tr('kilometer'), 1], mi: ['mi', 1 / 1.609344], nm: ['NM', 1 / 1.852] }

  statuses = {
    flown: tr('flown'),
    all: tr('allFlights'),
    scheduled: tr('scheduled'),
    partial: tr('partial'),
    canceled: tr('canceled'),
  }
  dimensions = {
    code: tr('airlines'),
    airport: tr('airports'),
    country: tr('countries'),
    route: tr('routes'),
    pair: tr('pairs'),
    type: tr('aircraftTypes'),
    tail: tr('tails'),
    year: tr('years'),
    month: tr('months'),
    weekday: tr('weekdays'),
    hour: tr('departureTime'),
    seat: tr('seatTypes'),
    reason: tr('purposes'),
    cabin: tr('classes'),
    punctuality: tr('arrival'),
    range: tr('range'),
    from: tr('departures'),
    to: tr('arrivals'),
  }
  metrics = {
    flights: tr('flightCount'),
    distance: tr('distance'),
    time: tr('airTime'),
    airport: tr('airports'),
    country: tr('countries'),
    airline: tr('airlines'),
    aircraft: tr('aircraft'),
    clock: tr('blockTime'),
    punctuality: tr('onTime'),
    routes: tr('routes'),
  }
  charts = {
    month: tr('byMonth'),
    year: tr('byYear'),
    weekday: tr('byWeekday'),
    hour: tr('byHour'),
  }
  filterNames = {
    ...dimensions,
    status: tr('status'),
    q: tr('search'),
    start: tr('start'),
    end: tr('end'),
    minAir: tr('minTime'),
    maxAir: tr('maxTime'),
  }
  sorts = {
    new: tr('newest'),
    old: tr('oldest'),
    distance: tr('byDistance'),
    time: tr('byAir'),
    delay: tr('byDelay'),
  }
  tableColumns = {
    label: tr('group'),
    count: tr('flights'),
    km: tr('range'),
    air: tr('airTime'),
    delay: tr('avgArrival'),
    onTime: tr('onTime'),
  }
}
export const countryName = (code) =>
  code && /^[A-Z]{2}$/.test(code) ? region.of(code) : tr('noData')

export const num = (n) => numbers.format(n)

export const duration = (v, html = false) => {
  if (v == null) return '-'
  const n = Math.round(v),
    h = Math.floor(n / 60),
    m = n % 60
  const fmt = (n, u) => (html ? `${n}<small> ${u}</small>` : `${n} ${u}`)
  return (h ? fmt(h, tr('hour')) + ' ' : '') + (!h || m ? fmt(m, tr('minute')) : '')
}

export const distance = (v, html = false) => {
  const [unit, factor] = units[prefs.unit]
  return v == null ? '-' : num(v * factor) + (html ? `<small> ${unit}</small>` : ' ' + unit)
}
export const dateLabel = (v, long = false) => {
  const text = (long ? longDate : shortDate).format(new Date(v + 'T12:00Z'))
  return prefs.language === 'ru' ? text.replace(/\s*г\.$/, '').replace('.', '') : text
}
export const timeLabel = (v) => (v ? v.slice(11, 16) : '-')
export const deltaLabel = (n) => (n == null ? '-' : (n > 0 ? '+' : '') + n + ' ' + tr('minute'))

export const translate = (s) => labels[s] || s || tr('noData')

export {
  charts,
  days,
  dimensions,
  filterNames,
  geoLabels,
  locale,
  metrics,
  months,
  shortDays,
  sorts,
  stageNames,
  statuses,
  tableColumns,
  units,
}
