import { defaults, defaultMetrics } from '../state.js'
import { languages } from '../i18n.js'
import { validFlightRow } from './csv.js'
import { validTrack } from './tracks.js'

const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const strings = (v) => record(v) && Object.values(v).every((s) => typeof s === 'string')
const metricKeys = [...defaultMetrics, 'aircraft', 'clock', 'punctuality', 'routes']

function validPrefs(p) {
  return (
    record(p) &&
    Object.keys(p).every((key) => Object.hasOwn(defaults, key)) &&
    typeof p.language === 'string' &&
    Object.hasOwn(languages, p.language) &&
    [0, 5, 15, 30, 60, '0', '5', '15', '30', '60'].includes(p.threshold) &&
    typeof p.accent === 'string' &&
    /^#[0-9a-f]{6}$/i.test(p.accent) &&
    ['km', 'mi', 'nm'].includes(p.unit) &&
    ['dark', 'light'].includes(p.theme) &&
    [p.labels, p.borders, p.lights].every((v) => typeof v === 'boolean') &&
    ['single', 'code', 'delay', 'density'].includes(p.color) &&
    ['both', 'past', 'upcoming'].includes(p.mapFlights) &&
    ['month', 'year', 'weekday', 'hour'].includes(p.chart) &&
    ['code', 'airport', 'country', 'type', 'pair'].includes(p.rank) &&
    Array.isArray(p.metrics) &&
    p.metrics.every((key) => metricKeys.includes(key)) &&
    record(p.presets) &&
    Object.values(p.presets).every(strings)
  )
}

function validAirport([code, a]) {
  if (!Array.isArray(a) || !/^[A-Z0-9]{3,4}$/.test(code)) return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: a[4] })
  } catch {
    return false
  }
  return (
    [a[0], a[1], a[4], a[5], a[6]].every((v) => typeof v === 'string') &&
    Number.isFinite(a[2]) &&
    Math.abs(a[2]) <= 180 &&
    Number.isFinite(a[3]) &&
    Math.abs(a[3]) <= 90
  )
}

function validLog(log) {
  return (
    record(log) &&
    Array.isArray(log.rows) &&
    log.rows.length > 0 &&
    log.rows.every(
      (row) => strings(row) && 'Airline' in row && 'Flight' in row && validFlightRow(row),
    ) &&
    strings(log.notes) &&
    record(log.custom) &&
    Object.entries(log.custom).every(validAirport) &&
    record(log.tracks) &&
    Object.values(log.tracks).every((t) => validTrack(t?.source === 'adsb' ? t.segments : t))
  )
}

export function checkSnapshot(data) {
  if (data?.version !== 1 || !validPrefs(data.prefs) || !validLog(data.log))
    throw Error('syncInvalid')
  return data
}
