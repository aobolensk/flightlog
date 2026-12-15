import airlines from '../data/airlines.json' with { type: 'json' }
import brands from '../data/airline-brands.json' with { type: 'json' }
import { tr } from '../i18n.js'

const byCode = new Map()
export const airlineDirectory = []
for (const [id, [iata, name, from, until]] of Object.entries(airlines)) {
  const [code] = id.split('@')
  const icao = code.length === 3 ? code : ''
  const brand = brands[icao]
  const logo = brand?.[1] === name ? `dist/airlines/${icao}.svg` : ''
  const card = [iata || icao, name, logo ? brand[2] : '#495677', logo]
  const record = { id, icao, iata, name, from, until, card }
  airlineDirectory.push(record)
  for (const key of new Set([id, icao, iata].filter(Boolean))) {
    if (!byCode.has(key)) byCode.set(key, [])
    byCode.get(key).push(record)
  }
}

// Reassigned codes keep separate identities in filters, statistics and saved logs.
export function airline(code, date) {
  const records = byCode.get(code)
  if (!records || !date || records.length === 1) return records?.[0]
  return (
    records.find((r) => (!r.from || date >= r.from) && (!r.until || date <= r.until)) || records[0]
  )
}

export const airlineId = (row) => airline(row.Airline, row.Date)?.id || row.Airline

export const carrier = (code) =>
  airline(code)?.card || [code, code && code !== '?' ? code : tr('noData'), '#495677', '']
