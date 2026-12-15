import { cityNames } from '../i18n.js'
import { airportCode } from './airports.js'
import { airline } from './airlines.js'
import { state } from '../state.js'
import { values } from './statistics.js'

function airportTerms(code, record) {
  return [code, record?.[5], ...(record?.[8] || []), ...cityNames(code, record)].join(' ')
}

export function matches(f, filter = state.filter) {
  for (const [k, v] of Object.entries(filter)) {
    if (!v || (k === 'status' && v === 'all') || (k === 'year' && v === 'all')) continue
    if (k === 'q') {
      const str = [
        f.date,
        f.no,
        f.r.Airline + f.r.Flight,
        (airline(f.code)?.icao || '') + f.r.Flight,
        f.company,
        f.route,
        airportTerms(f.from, f.a),
        airportTerms(f.to, f.b),
        f.type,
        f.tail,
        f.r.Seat,
        f.r.Notes,
        state.log.notes[f.key],
      ]
        .join(' ')
        .toLowerCase()
      if (
        !v
          .toLowerCase()
          .trim()
          .split(/\s+/)
          .every((term) => str.includes(term) || str.replace(/\s+/g, '').includes(term))
      )
        return false
    } else if (k === 'start') {
      if (f.date < v) return false
    } else if (k === 'end') {
      if (f.date > v) return false
    } else if (k === 'minAir') {
      if (f.air == null || f.air < +v) return false
    } else if (k === 'maxAir') {
      if (f.air == null || f.air > +v) return false
    } else if (k === 'airport' || k === 'from' || k === 'to') {
      if (!values(f, k).includes(airportCode(v))) return false
    } else if (k === 'code' && v.length === 2 && airline(v)?.id !== v) {
      if (f.code !== (airline(v, f.date)?.id || v)) return false
    } else if (!values(f, k).includes(v)) return false
  }
  return true
}
