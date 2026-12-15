import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { carrier } from '../src/core/directory.js'
import { airline, airlineDirectory } from '../src/core/airlines.js'
import { matches } from '../src/core/filter.js'
import { flight, keyOf } from '../src/core/flights.js'
import { prepareImport } from '../src/core/merge.js'
import { countOf } from '../src/core/statistics.js'
import brands from '../src/data/airline-brands.json' with { type: 'json' }
import { blank } from '../src/state.js'
import { logo as badge } from '../src/ui/controls.js'

test('only airlines with branding request a generated logo', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'flightlog-'))
  t.after(() => rmSync(cwd, { recursive: true }))
  const script = fileURLToPath(new URL('../scripts/airline-logos.js', import.meta.url))
  execFileSync(process.execPath, [script], { cwd })

  const logo = (code) => readFileSync(join(cwd, carrier(code)[3]), 'utf8')
  for (const code of Object.keys(brands)) assert.match(logo(code), /^<svg\b/, code)
  for (const entry of airlineDirectory) {
    assert.equal(airline(entry.id), entry)
    if (entry.card[3]) assert.ok(brands[entry.icao], entry.name)
    else assert.doesNotMatch(badge(entry.id), /<img/, entry.name)
  }
  assert.match(logo('SU'), /<title>Aeroflot<\/title>/)
  assert.match(logo('PIC'), /<title>Jetstar Pacific<\/title>/)
  assert.equal(logo('WMT'), logo('WZZ'))
  assert.equal(logo('LHX'), logo('DLH'))
})

test('airlines with one code, both codes or no assigned codes are listed', () => {
  assert.equal(airline('DP'), airline('PBD'))
  assert.equal(airline('DP').name, 'Pobeda')
  assert.equal(airline('LZ').name, 'Air Link')
  assert.equal(airline('SJL').name, 'SKYJET')
  assert.equal(airline('SJL').iata, '')
  assert.match(airline('AAA').name, /AVICON/)
  assert.equal(airline('GNL').name, '135 Airways')
  assert.ok(airlineDirectory.some((r) => !r.icao && !r.iata && r.name === 'Sita Air'))
  assert.match(badge('QXZ'), />QXZ</)
  assert.doesNotMatch(badge('QXZ'), /<img/)
})

test('reused airline codes resolve by date and keep separate operators', () => {
  assert.equal(airline('AZ', '2018-01-01').name, 'Alitalia')
  assert.equal(airline('AZ', '2026-01-01').name, 'ITA Airways')
  assert.equal(airline('KM', '2024-03-30').icao, 'AMC')
  assert.equal(airline('KM', '2024-03-31').icao, 'KMM')
  assert.equal(airline('5N', '2016-01-01'), airline('AUL', '2016-01-01'))
  assert.notEqual(airline('5N', '2016-01-01'), airline('AUL', '2026-01-01'))
  assert.equal(airline('LH').icao, 'DLH')
  assert.equal(airline('GEC').name, 'Lufthansa Cargo')
  assert.equal(airline('AAH', '2005-01-01').name, 'Aloha Airlines')
  assert.equal(airline('AAH', '2026-01-01').name, 'Aloha Air Cargo')
  assert.ok(airlineDirectory.some((r) => r.icao === 'THY' && r.name === 'Turkish Cargo'))
})

test('IATA and ICAO imports share search, totals and saved notes', () => {
  const row = { Date: '2025-01-01', Airline: 'AF', Flight: '9001', From: 'CDG', To: 'JFK' }
  const updated = { ...row, Airline: 'AFR' }
  const note = 'Synthetic note'
  const log = blank()
  log.rows.push(row)
  log.notes[keyOf(row)] = note
  const flights = [row, updated].map((r, i) => flight(r, i, log))
  assert.equal(countOf(flights, 'code'), 1)
  for (const f of flights) {
    assert.equal(f.company, 'Air France')
    assert.ok(matches(f, { q: 'AF9001 AFR9001 Air France' }))
    assert.ok(matches(f, { code: 'AF' }))
  }
  const { merge } = prepareImport(log, [updated])
  assert.deepEqual(merge.rows, [updated])
  assert.equal(merge.notes[keyOf(updated)], note)
})
