import { airport } from './airports.js'
import { localAirport, localCity } from '../i18n.js'

export { airport, airportCode, customCode } from './airports.js'
export { carrier } from './airlines.js'

export function airportLabel(code) {
  const record = airport(code)
  const place = localCity(code, record)
  const name = localAirport(code, record)
  if (!name || place === code) return name || place
  if (name.includes(place)) return name
  return place + ', ' + name
}
