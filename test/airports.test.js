import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import airports from '../src/data/airports.json' with { type: 'json' }
import cities from '../src/data/cities.json' with { type: 'json' }
import { airport, airportCode, airportLabel } from '../src/core/directory.js'
import { matches } from '../src/core/filter.js'
import { flight, keyOf } from '../src/core/flights.js'
import { prepareImport } from '../src/core/merge.js'
import { airportTitle, countOf, dimLabel } from '../src/core/statistics.js'
import { layover } from '../src/core/upcoming.js'
import { cityNames, languages, localAirport, localCity, setLanguage } from '../src/i18n.js'
import { blank, state } from '../src/state.js'
import { flightList } from '../src/ui/flight-list.js'
import { scheduledRoute } from '../src/ui/schedule.js'

const row = { Date: '2026-02-01', Airline: 'BAW', Flight: '9001', From: 'EGLL', To: 'KJFK' }

test('cities includes a city and airport name for every airport code and alias', () => {
  const codes = new Set()
  for (const [key, [, , , , icao, , aliases]] of Object.entries(airports)) {
    const record = airport(key)
    const [city, name] = cities[key]
    assert.ok(name, key)
    assert.ok(airportLabel(key).includes(name), key)
    for (const code of [key, icao, ...(aliases || [])].filter(Boolean)) {
      codes.add(code)
      assert.deepEqual(cities[code], [city, name], code)
      assert.equal(airportCode(code), key)
      assert.equal(airport(code), record)
    }
  }
  assert.equal(Object.keys(cities).length, codes.size)
  const source = readFileSync(new URL('../src/data/cities.json', import.meta.url), 'utf8')
  const keys = [...source.matchAll(/^  "([^"]+)":/gm)].map((match) => match[1])
  assert.deepEqual(keys, [...codes].sort())
})

test('city translations and directory names cover ICAO-only and IATA-only airports', (t) => {
  t.after(() => setLanguage('en'))
  assert.equal(airport('TAPB'), airport('BBQ'))
  assert.equal(airport('BBQ')[4], 'America/Antigua')
  for (const language of Object.keys(languages)) {
    setLanguage(language)
    assert.equal(localCity('UUEE'), localCity('SVO'))
    assert.equal(airportLabel('UUEE'), airportLabel('SVO'))
    assert.ok(airportLabel('UUEE').includes(localAirport('SVO')))
    assert.ok(airportLabel('EDAZ').includes(localAirport('EDAZ')))
    assert.equal(
      airportLabel('BCW'),
      language === 'zh' ? '本盖鲁阿岛机场' : 'Benguera Island Airport',
    )
    assert.equal(airportLabel('KPM'), 'Kompiam Airport')
    assert.equal(airportLabel('ZZZZ'), 'ZZZZ')
  }
})

test('airport and locality translations resolve through either code', (t) => {
  t.after(() => setLanguage('en'))
  const names = {
    de: ['Tokio', 'Flughafen Tokio-Haneda'],
    ru: ['Токио', 'Аэропорт Токио-Ханэда'],
    zh: ['东京', '东京羽田机场'],
  }
  for (const [language, [city, name]] of Object.entries(names)) {
    setLanguage(language)
    assert.equal(localCity('HND'), city)
    assert.equal(localAirport('RJTT'), name)
    assert.ok(cityNames('RJTT').includes(name))
  }
})

test('public airport supplements preserve valid codes and current assignments', () => {
  assert.deepEqual(cities.ADN, ['Andes', 'Andes Airport'])
  assert.equal(airport('ADN'), airport('SKAN'))
  assert.deepEqual(cities.AGGD, ['Mbambanakira', 'Babanakira Airport'])
  assert.equal(airport('HET'), airport('ZBHH'))
  assert.equal(airportLabel('HET'), 'Hohhot Shengle International Airport')
  assert.deepEqual(cities.AEI, ['Algeciras', 'Algeciras Heliport'])
  assert.equal(airport('AEI'), airport('LEAG'))
  assert.notEqual(airport('NZFH'), airport('NZFO'))
  assert.deepEqual(cities.NZFO, ['Fox Glacier', 'Fox Glacier Aerodrome'])
  assert.equal(airport('SPK'), undefined)
})

test('city and airport translations are searchable in any language', (t) => {
  t.after(() => setLanguage('en'))
  assert.equal(localCity('KEWR'), 'New York')
  assert.ok(cityNames('LFPG').includes('Париж — Шарль-де-Голль'))
  const f = flight({ ...row, Airline: 'AFR', From: 'CDG', To: 'EHAM' }, 0, blank())
  assert.ok(matches(f, { q: '巴黎戴高乐机场 Schiphol Амстердам' }))
  setLanguage('zh')
  assert.equal(localCity('LFPG'), '巴黎')
  assert.equal(airportLabel('CDG'), '巴黎戴高乐机场')
  assert.equal(localCity('AMS'), '阿姆斯特丹')
  assert.equal(airportLabel('EHAM'), '阿姆斯特丹史基浦机场')
  assert.match(flightList([f]), /title="阿姆斯特丹史基浦机场">阿姆斯特丹<\/span>/)
  assert.match(scheduledRoute(f), /class="schedule-city">阿姆斯特丹<\/span>/)
  assert.match(scheduledRoute(f, true), /class="schedule-city">阿姆斯特丹史基浦机场<\/span>/)
  setLanguage('de')
  assert.equal(airportLabel('CDG'), 'Flughafen Paris-Charles-de-Gaulle')
  setLanguage('ru')
  assert.equal(airportLabel('CDG'), 'Аэропорт Париж-Шарль-де-Голль')
})

test('both codes, the city and the airport name find a flight without splitting totals', () => {
  const first = flight(row, 0, blank())
  const second = flight({ ...row, From: 'LHR', To: 'JFK' }, 1, blank())
  assert.ok(first.km > 5000)
  assert.equal(first.route, second.route)
  assert.equal(countOf([first, second], 'airport'), 2)
  assert.equal(countOf([first, second], 'route'), 1)
  assert.equal(dimLabel('airport', first.from), 'LHR / London')
  assert.equal(dimLabel('to', first.to), 'JFK / New York')
  assert.equal(airportTitle('airport', first.from), 'LHR / London Heathrow Airport')
  assert.match(airportTitle('to', first.to), /New York.*Kennedy/)
  for (const f of [first, second]) {
    assert.ok(matches(f, { q: 'egll Heathrow KJFK New York Kennedy' }))
    assert.ok(matches(f, { airport: 'KJFK', from: 'EGLL', to: 'JFK' }))
    assert.ok(!matches(f, { q: 'LaGuardia' }))
  }
})

test('mixed codes resolve layovers and retain notes and tracks across reimports', () => {
  const log = blank()
  log.rows.push(row)
  const key = keyOf(row)
  const note = 'Synthetic note'
  log.notes[key] = note
  log.tracks[key] = [
    [
      [-0.4, 51.4],
      [-73.7, 40.6],
    ],
  ]
  const next = { ...row, From: 'LHR', To: 'JFK' }
  const { merge, added } = prepareImport(log, [next])
  assert.equal(added, 0)
  assert.deepEqual(merge.rows, [next])
  assert.equal(merge.notes[keyOf(next)], note)
  assert.equal(merge.tracks[keyOf(next)], log.tracks[key])
  const inbound = flight({ ...row, 'Gate Arrival (Scheduled)': '2026-02-01T10:00' }, 0, log)
  const outbound = flight(
    { ...row, From: 'JFK', To: 'BOS', 'Gate Departure (Scheduled)': '2026-02-01T12:00' },
    1,
    log,
  )
  assert.equal(layover(inbound, outbound), 120)
})

test('saved coordinates under an ICAO code keep their city and gain the airport name', (t) => {
  const log = state.log
  t.after(() => {
    state.log = log
  })
  state.log = blank()
  state.log.custom.EGLL = ['Custom city', 'GB', -0.5, 51.4, 'Europe/London']
  assert.equal(airport('LHR')[2], -0.5)
  assert.equal(airportLabel('LHR'), 'Custom city, London Heathrow Airport')
})
