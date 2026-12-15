import { state } from '../state.js'
import coordinates from '../data/airports.json' with { type: 'json' }
import cities from '../data/cities.json' with { type: 'json' }

// City, country, longitude, latitude, time zone, ICAO, name, elevation in feet, extra codes.
const airports = Object.create(null)
const aliases = new Map()
for (const [key, [country, lon, lat, zone, icao, elevation, extraCodes]] of Object.entries(
  coordinates,
)) {
  const [city, name] = cities[key]
  const record = [city, country, lon, lat, zone, icao, name, elevation]
  if (extraCodes) record.push(extraCodes)
  airports[key] = record
  if (icao && icao !== key) aliases.set(icao, key)
  for (const code of extraCodes || []) aliases.set(code, key)
}

export const airportCode = (code) => aliases.get(code) || code

export function customCode(code, custom = state.log.custom) {
  const key = airportCode(code)
  const record = airports[key]
  if (custom[key] || !record) return key
  if (custom[record[5]]) return record[5]
  return record[8]?.find((alias) => custom[alias]) || key
}

export function airport(code, custom = state.log.custom) {
  const record = airports[airportCode(code)]
  const saved = custom[customCode(code, custom)]
  if (!saved) return record
  if (!record) return saved
  return [...saved.slice(0, 5), record[5], saved[6] || record[6], ...record.slice(7)]
}
