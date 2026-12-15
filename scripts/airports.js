// Refresh only. Requires geo-tz@8.1.11 and ICU uconv.
// node scripts/airports.js airportsdata.csv ourairports.csv optd_por_public_all.csv --geonames geonames.csv
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { find } from 'geo-tz/all'
import { angle } from '../src/core/geometry.js'
import { csvTable } from '../src/io/csv.js'
import {
  airportNames,
  geonamesLookup,
  placeLookup,
  readPlaces,
  retainAirportNames,
} from './airport-names.js'

function* records(path, required) {
  const [header, ...rows] = csvTable(readFileSync(path, 'utf8'))
  assert.ok(rows.length && required.every((key) => header.includes(key)), 'Unexpected CSV: ' + path)
  for (const row of rows) yield Object.fromEntries(header.map((k, i) => [k, row[i]]))
}

const {
  positionals: [airportsdataPath, ourAirportsPath, placesPath],
  values: { geonames: geonamesPath, official: officialPath },
} = parseArgs({
  allowPositionals: true,
  options: { geonames: { type: 'string' }, official: { type: 'string' } },
})
const iataCode = /^[A-Z]{3}$/
const icaoCode = /^[A-Z]{4}$/
const identifier = /^[A-Z0-9]{4}$/
const airportColumns = ['iata', 'icao', 'city', 'name', 'country', 'lon', 'lat', 'tz', 'elevation']
const ourAirportsColumns = [
  'iata_code',
  'icao_code',
  'municipality',
  'name',
  'iso_country',
  'longitude_deg',
  'latitude_deg',
]
const byCode = new Map()
const claimed = new Map()
const knownIcao = new Set()
const timeZones = new Set(Intl.supportedValuesOf('timeZone'))
function register(entry, codes, replace = false) {
  for (const code of codes) {
    const previous = byCode.get(code)
    if (!code || previous === entry || (previous && !replace)) continue
    previous?.codes.delete(code)
    byCode.set(code, entry)
    entry.codes.add(code)
  }
}

function claim(source, iata, icao) {
  if (!claimed.has(source)) claimed.set(source, { iata: new Set(), icao: new Set() })
  const codes = claimed.get(source)
  if (iata) codes.iata.add(iata)
  if (icao) {
    codes.icao.add(icao)
    knownIcao.add(icao)
  }
}

function nearby(codes, lon, lat) {
  return codes
    .map((code) => byCode.get(code))
    .find((airport) => airport && angle([airport.lon, airport.lat], [lon, lat]) * 6371 < 5)
}

function entry(airport) {
  const { name, lon, lat } = airport
  assert.ok(name && Number.isFinite(lon) && Number.isFinite(lat), 'Invalid airport: ' + name)
  return { ...airport, codes: new Set() }
}

for (const r of records(airportsdataPath, airportColumns)) {
  const iata = iataCode.test(r.iata) && r.iata
  const icao = identifier.test(r.icao) && r.icao
  // airportsdata also uses K plus an FAA identifier for US airports without ICAO codes.
  const faaAlias = r.lid && r.icao === 'K' + r.lid
  claim('airportsdata', iata, icaoCode.test(r.icao) && !faaAlias && r.icao)
  register(
    entry({
      city: r.city,
      country: r.country,
      lon: +r.lon,
      lat: +r.lat,
      zone: r.tz,
      name: r.name,
      elevation: +r.elevation,
    }),
    [iata, icao],
  )
}

for (const r of records(ourAirportsPath, ourAirportsColumns)) {
  const iata = iataCode.test(r.iata_code) && r.iata_code
  const icao = icaoCode.test(r.icao_code) && r.icao_code
  claim('OurAirports', iata, icao)
  const lon = +r.longitude_deg
  const lat = +r.latitude_deg
  const codes = [iata, icao]
  const match = nearby([...codes, r.ident, r.gps_code], lon, lat)
  if (match) {
    match.city ||= r.municipality
    // Keep more specific names such as Tokyo Haneda International Airport.
    const name = match.name
    if (
      (iata || icao) &&
      r.name.length > name.length &&
      name.split(' ').every((word) => r.name.includes(word))
    )
      match.name = r.name
  }
  if (!iata && !icao) continue
  const active = r.type !== 'closed' && r.type !== 'closed_airport'
  const elevation = r.elevation_ft ? +r.elevation_ft : null
  // Current declared codes take precedence over a stale assignment at another airport.
  register(
    match ||
      entry({
        city: r.municipality,
        country: r.iso_country,
        lon,
        lat,
        zone: find(lat, lon)[0],
        name: r.name,
        elevation,
      }),
    codes,
    active,
  )
}

const places = readPlaces(placesPath)
const servedCity = placeLookup(places)
const airfields = places
  .filter(
    (r) =>
      ['A', 'CA', 'H', 'CH'].includes(r.location_type) &&
      !['PT', 'RSTN', 'BUSTN'].includes(r.fcode),
  )
  .sort(
    (a, b) =>
      Number(Boolean(a.date_until)) - Number(Boolean(b.date_until)) ||
      b.date_until.localeCompare(a.date_until),
  )
for (const r of airfields) {
  const iata = iataCode.test(r.iata_code) && r.iata_code
  const icao = icaoCode.test(r.icao_code) && r.icao_code
  if (!iata && !icao) continue
  claim('OpenTravelData', iata, icao)
  const lon = +r.longitude
  const lat = +r.latitude
  const [city, locality] = servedCity(r)
  const codes = [iata, icao]
  const match = nearby([...codes, r.faa_code], lon, lat)
  if (match) {
    match.city ||= city
    match.place ||= [r, locality]
    register(match, codes)
    continue
  }
  if (!codes.some((code) => code && !byCode.has(code))) continue
  assert.ok(r.longitude && r.latitude, 'Missing coordinates: ' + r.name)
  const zone = timeZones.has(r.timezone) ? r.timezone : find(lat, lon)[0]
  const elevation = r.elevation ? Math.round(+r.elevation / 0.3048) : null
  register(
    entry({
      city,
      country: r.country_code,
      lon,
      lat,
      zone,
      name: r.name,
      elevation,
      place: [r, locality],
    }),
    codes,
  )
}

const geonamesColumns = ['codes', 'name', 'country', 'lon', 'lat', 'tz', 'elevation']
const geonames = geonamesPath ? [...records(geonamesPath, geonamesColumns)] : []
if (geonames.length) {
  const metroCodes = new Set(
    places
      .filter((r) => {
        const servedBy = r.tvl_por_list.split(',')
        return r.location_type === 'C' && servedBy.length > 1 && !servedBy.includes(r.iata_code)
      })
      .map((r) => r.iata_code),
  )
  for (const r of geonames) {
    if (!r.codes || (r.kind && r.kind !== 'airport')) continue
    const codes = r.codes.split(' ').filter((code) => !metroCodes.has(code) && code !== 'XXX')
    if (r.name === 'Mystery Flight Airport') continue
    for (const code of codes) {
      claim('GeoNames', iataCode.test(code) && code, icaoCode.test(code) && code)
    }
    if (codes.every((code) => byCode.has(code))) continue
    const lon = +r.lon
    const lat = +r.lat
    const match = nearby(codes, lon, lat)
    if (match) {
      register(match, codes)
      continue
    }
    const [city] = servedCity({
      city_detail_list: '',
      name: r.name,
      country_code: r.country,
      latitude: r.lat,
      longitude: r.lon,
    })
    const zone = r.tz || find(lat, lon)[0]
    const elevation = r.elevation ? +r.elevation : null
    register(entry({ city, country: r.country, lon, lat, zone, name: r.name, elevation }), codes)
  }
}

// The New Zealand AIP lists two separate facilities at Fox Glacier.
// https://www.aip.net.nz/assets/AIP/Aerodrome-Charts/Fox2Glacier-NZFO/NZFO_51.1_52.1.pdf
const fox = nearby(['NZFH', 'FGL'], 170.003889, -43.471944)
if (fox?.country === 'NZ' && fox.name.includes('Fox')) {
  claim('New Zealand AIP', '', 'NZFH')
  claim('New Zealand AIP', '', 'NZFO')
  register(fox, ['NZFH'], true)
  register(
    entry({
      city: 'Fox Glacier',
      country: 'NZ',
      lon: 170.018889,
      lat: -43.461944,
      zone: fox.zone,
      name: 'Fox Glacier Aerodrome',
      elevation: 570,
    }),
    ['NZFO'],
    true,
  )
}

if (officialPath) {
  const official = [...records(officialPath, airportColumns)]
  for (const r of official) {
    const codes = [r.iata, r.icao]
    assert.ok(
      codes.some(Boolean) &&
        (!r.iata || iataCode.test(r.iata)) &&
        (!r.icao || icaoCode.test(r.icao)),
      'Invalid official code: ' + codes.join('/'),
    )
    const previous = claimed.get('Official exports')
    assert.ok(
      !previous?.iata.has(r.iata) && !previous?.icao.has(r.icao),
      'Duplicate official code: ' + codes.join('/'),
    )
    claim('Official exports', r.iata, r.icao)
  }
  const { iata, icao } = claimed.get('Official exports')
  for (const r of official) {
    const codes = [r.iata, r.icao]
    assert.ok(r.lon && r.lat, 'Missing coordinates: ' + r.name)
    const lon = +r.lon
    const lat = +r.lat
    const match = nearby(codes, lon, lat)
    const airport = entry({
      city: r.city || match?.city || '',
      country: r.country,
      lon,
      lat,
      zone: r.tz || find(lat, lon)[0],
      name: r.name,
      elevation: r.elevation ? +r.elevation : null,
      place: match?.place,
    })
    const historical = [...(match?.codes || [])].filter(
      (code) => !iata.has(code) && !icao.has(code),
    )
    register(airport, [...codes, ...historical], true)
  }
}

const airports = new Map()
const cities = new Map()
const localized = []
const localizedPlace = geonamesLookup(geonames)
for (const airport of new Set(byCode.values())) {
  const { city, country, lon, lat, zone, name, elevation, codes, place } = airport
  const allCodes = [...codes]
  const icao = allCodes.find((code) => knownIcao.has(code))
  const key = allCodes.find((code) => iataCode.test(code)) || icao || allCodes[0]
  const aliases = allCodes.filter((code) => code !== key && code !== icao)
  const record = [country, lon, lat, zone, icao || '', elevation]
  if (aliases.length) record.push(aliases)
  airports.set(key, record)
  const labels = [city.replace(/ Airport$/, ''), name.replace(/ Airport Airport$/, ' Airport')]
  for (const code of codes) cities.set(code, labels)
  const [geoAirport, geoCity] = localizedPlace(labels, country, lon, lat, allCodes)
  if (place || geoAirport || geoCity) {
    localized.push([key, [place?.[0], geoAirport], [place?.[1], geoCity], labels])
  }
}

function writeDirectory(name, entries) {
  const lines = [...entries.keys()]
    .sort()
    .map((code) => `  ${JSON.stringify(code)}: ${JSON.stringify(entries.get(code))}`)
  writeFileSync(`src/data/${name}.json`, '{\n' + lines.join(',\n') + '\n}\n')
}

for (const [source, { iata, icao }] of claimed) {
  for (const code of [...iata, ...icao]) assert.ok(cities.get(code)?.[1], source + ': ' + code)
  console.log(source + ': ' + iata.size + ' IATA and ' + icao.size + ' ICAO codes covered')
}
const assignedIata = new Set([...claimed.values()].flatMap(({ iata }) => [...iata]))
console.log(`${assignedIata.size} IATA and ${knownIcao.size} ICAO codes across sources`)
console.log(`${cities.size} mapped codes including local aliases, ${airports.size} records`)
writeDirectory('airport-names', retainAirportNames(airports, airportNames(localized)))
writeDirectory('airports', airports)
writeDirectory('cities', cities)
