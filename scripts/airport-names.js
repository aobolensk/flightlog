import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { angle } from '../src/core/geometry.js'

const locales = { de: ['de'], ru: ['ru'], zh: ['zh-CN', 'zh-Hans', 'zh'] }
const scripts = { de: /[a-z]/i, ru: /\p{Script=Cyrillic}/u, zh: /\p{Script=Han}/u }

function translation(row, lang) {
  if (!row?.alt_name_section) return ''
  const names = row.alt_name_section.split('=').map((value) => value.split('|'))
  for (const tag of locales[lang]) {
    const choices = names.filter(
      ([code, name, flags]) =>
        code === tag && name && !/[hc]/.test(flags) && scripts[lang].test(name),
    )
    const preferred = choices.find(([, , flags]) => flags?.includes('p')) || choices[0]
    if (preferred) return preferred[1].trim()
  }
  return ''
}

const nameKey = (name, country) =>
  country + '/' + name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

function addToIndex(index, key, row) {
  const rows = index.get(key)
  if (rows) rows.push(row)
  else index.set(key, [row])
}

const soleMatch = (rows) => (rows.length === 1 ? rows[0] : undefined)

const facilityNames = new Map([
  ['Airport', ['Flughafen {0}', 'Аэропорт {0}', '{0}机场']],
  [
    'International Airport',
    ['Internationaler Flughafen {0}', 'Международный аэропорт {0}', '{0}国际机场'],
  ],
  ['Regional Airport', ['Regionalflughafen {0}', 'Региональный аэропорт {0}', '{0}地区机场']],
  ['Aerodrome', ['Flugplatz {0}', 'Аэродром {0}', '{0}机场']],
  ['Airfield', ['Flugplatz {0}', 'Аэродром {0}', '{0}机场']],
  ['Airstrip', ['Flugplatz {0}', 'Посадочная площадка {0}', '{0}简易机场']],
  ['Heliport', ['Hubschrauberlandeplatz {0}', 'Вертодром {0}', '{0}直升机场']],
  ['Seaplane Base', ['Wasserflugplatz {0}', 'Гидроаэродром {0}', '{0}水上飞机基地']],
])

function genericName(lang, place, [city, name]) {
  if (!place || !city || !name.startsWith(city + ' ')) return ''
  const templates = facilityNames.get(name.slice(city.length + 1))
  const index = { de: 0, ru: 1, zh: 2 }[lang]
  return templates?.[index].replace('{0}', () => place) || ''
}

export function readPlaces(path) {
  const [header, ...lines] = readFileSync(path, 'utf8').trimEnd().split('\n')
  const keys = [
    'iata_code',
    'icao_code',
    'faa_code',
    'geoname_id',
    'name',
    'asciiname',
    'latitude',
    'longitude',
    'fclass',
    'fcode',
    'date_until',
    'country_code',
    'elevation',
    'timezone',
    'city_detail_list',
    'location_type',
    'tvl_por_list',
    'alt_name_section',
  ]
  const columns = header.split('^')
  const indices = keys.map((key) => columns.indexOf(key))
  assert.ok(lines.length && indices.every((index) => index >= 0), 'Unexpected OpenTravelData file')
  return lines.map((line) => {
    const fields = line.split('^')
    return Object.fromEntries(keys.map((key, index) => [key, fields[indices[index]]]))
  })
}

export function placeLookup(places) {
  const cities = new Map()
  const byName = new Map()
  for (const row of places) {
    if (row.location_type !== 'C' || (row.fclass !== 'P' && row.fcode !== 'ISL')) continue
    cities.set(row.geoname_id, row)
    if (!row.latitude || !row.longitude) continue
    addToIndex(byName, nameKey(row.asciiname || row.name, row.country_code), row)
  }
  return (row) => {
    const destinations = row.city_detail_list.split('=').map((value) => value.split('|'))
    const [, id, name] = destinations.find(([iata]) => iata === row.iata_code) || destinations[0]
    if (name && !/airport|airfield|airstrip/i.test(name)) return [name, cities.get(id)]
    // ICAO-only entries often have a same-named populated place and no served-city field.
    const candidate = (row.asciiname || row.name).replace(
      / (?:International |Regional )?(?:Airport|Airfield|Airstrip|Heliport)$| International$/i,
      '',
    )
    const locality = soleMatch(
      (byName.get(nameKey(candidate, row.country_code)) || []).filter(
        (city) =>
          angle([+row.longitude, +row.latitude], [+city.longitude, +city.latitude]) * 6371 < 15,
      ),
    )
    return [locality?.name ?? '', locality]
  }
}

export function geonamesLookup(places) {
  const cities = new Map()
  const airports = new Map()
  const byCode = new Map()
  for (const row of places) {
    if (!row.alt_name_section || !row.lat || !row.lon || !row.country) continue
    const map = row.kind === 'city' ? cities : airports
    for (const name of new Set(
      [row.name, row.asciiname].filter(Boolean).map((name) => nameKey(name, row.country)),
    ))
      addToIndex(map, name, row)
    if (row.kind === 'airport') {
      for (const code of row.codes.split(' ').filter(Boolean)) addToIndex(byCode, code, row)
    }
  }
  return ([city, airport], country, lon, lat, codes) => {
    const nearby = (rows, maxDistance) =>
      rows.filter(
        (row) =>
          row.country === country && angle([lon, lat], [+row.lon, +row.lat]) * 6371 < maxDistance,
      )
    const cityMatch = city
      ? soleMatch(nearby(cities.get(nameKey(city, country)) || [], 60))
      : undefined
    let airportMatch = soleMatch(nearby(airports.get(nameKey(airport, country)) || [], 5))
    if (!airportMatch) {
      const candidates = [...new Set(codes.flatMap((code) => byCode.get(code) || []))]
      airportMatch = soleMatch(nearby(candidates, 5))
    }
    return [airportMatch, cityMatch]
  }
}

export function airportNames(airports) {
  const names = new Map()
  for (const [code, [optdAirport, geoAirport], [optdCity, geoCity], labels] of airports) {
    const entry = {}
    for (const lang of Object.keys(locales)) {
      const place = translation(optdCity, lang) || translation(geoCity, lang)
      const localizedAirport = (row) => {
        const name = translation(row, lang)
        return name !== place && name !== labels[0] ? name : ''
      }
      const name =
        localizedAirport(optdAirport) ||
        genericName(lang, place, labels) ||
        localizedAirport(geoAirport)
      if (place || name) entry[lang] = [place, name]
    }
    if (Object.keys(entry).length) names.set(code, entry)
  }
  const input = JSON.stringify([...names])
  const simplified = execFileSync('uconv', ['-x', 'Traditional-Simplified'], {
    input,
    maxBuffer: 8e6,
  })
  return new Map(JSON.parse(simplified))
}

export function retainAirportNames(airports, names) {
  const paths = ['src/data/airports.json', 'src/data/airport-names.json']
  if (!paths.every(existsSync)) return names
  const [previousAirports, previousNames] = paths.map((path) =>
    JSON.parse(readFileSync(path, 'utf8')),
  )

  const byCode = new Map()
  for (const [key, [country, lon, lat, , icao, , aliases = []]] of Object.entries(
    previousAirports,
  )) {
    if (!previousNames[key]) continue
    const airport = { country, coordinates: [lon, lat], labels: previousNames[key] }
    for (const code of [key, icao, ...aliases].filter(Boolean)) byCode.set(code, airport)
  }
  for (const [key, [country, lon, lat, , icao, , aliases = []]] of airports) {
    const previous = [key, icao, ...aliases]
      .map((code) => byCode.get(code))
      .find(
        (airport) =>
          airport?.country === country && angle(airport.coordinates, [lon, lat]) * 6371 < 5,
      )
    if (!previous) continue
    const entry = names.get(key) || {}
    for (const [lang, [city, name, ...alternates]] of Object.entries(previous.labels)) {
      const [generatedCity = '', generatedName = ''] = entry[lang] || []
      entry[lang] = [city || generatedCity, name || generatedName, ...alternates]
    }
    names.set(key, entry)
  }
  return names
}
