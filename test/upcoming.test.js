import test from 'node:test'
import assert from 'node:assert/strict'
import { flight } from '../src/core/flights.js'
import { prepareImport } from '../src/core/merge.js'
import { isUpcoming, layover, scheduledMinutes, upcomingFlights } from '../src/core/upcoming.js'
import { parseCSV } from '../src/io/csv.js'
import { blank } from '../src/state.js'

const now = Date.parse('2026-01-03T08:00:00Z')
const row = {
  Date: '2026-01-03',
  From: 'CDG',
  To: 'HND',
  Airline: 'AFR',
  Flight: '9001',
  'Gate Departure (Scheduled)': '2026-01-03T13:00',
  'Gate Arrival (Scheduled)': '2026-01-04T09:00',
}

function example(changes = {}) {
  return flight({ ...row, ...changes }, 0, blank())
}

test('a schedule report cannot overwrite the original Flighty data', () => {
  const report =
    'Date,Airline,Flight,From,To,Distance km,Scheduled min\n2026-01-03,AFR,9001,CDG,HND,9700,720'
  assert.throws(() => parseCSV(report), /analysis report/)
})

test('upcoming ends at scheduled departure, preserving unconfirmed status', () => {
  const f = example()
  assert.equal(isUpcoming(f, Date.parse('2026-01-03T11:59Z')), true)
  assert.equal(isUpcoming(f, Date.parse('2026-01-03T12:00Z')), false)
  assert.equal(f.status, 'scheduled')
})

test('canceled, departed and completed flights never enter the schedule', () => {
  const flights = [
    example({ Canceled: 'true' }),
    example({ 'Take off (Actual)': '2026-01-03T08:20' }),
    example({ 'Landing (Actual)': '2026-01-04T08:15' }),
  ]
  assert.deepEqual(upcomingFlights(flights, now), [])
})

test('order by departure instant even if local times appear reversed', () => {
  const later = example()
  const earlier = example({
    From: 'HND',
    To: 'CDG',
    'Gate Departure (Scheduled)': '2026-01-03T19:00',
  })
  assert.deepEqual(upcomingFlights([later, earlier], now), [earlier, later])
})

test('date-only flights remain visible through the departure airport day', () => {
  const f = example({ From: 'LAX', 'Gate Departure (Scheduled)': '' })
  assert.equal(isUpcoming(f, Date.parse('2026-01-04T07:59Z')), true)
  assert.equal(isUpcoming(f, Date.parse('2026-01-04T08:00Z')), false)
  assert.equal(scheduledMinutes(f), null)
})

test('scheduled duration and layover use airport clocks across midnight', () => {
  const first = example()
  const second = example({
    Date: '2026-01-04',
    From: 'HND',
    To: 'ICN',
    'Gate Departure (Scheduled)': '2026-01-04T11:30',
    'Gate Arrival (Scheduled)': '2026-01-04T14:00',
  })
  assert.equal(scheduledMinutes(first), 720)
  assert.equal(layover(first, second), 150)
  assert.equal(layover(first, { ...second, from: 'NRT' }), null)
  assert.equal(layover(first, { ...second, p: [first.p[3] + 86400000] }), null)
  assert.equal(layover(first, { ...second, p: [first.p[3] - 60000] }), null)
})

test('a later export moves the same flight to completed without losing notes', () => {
  const log = prepareImport(blank(), [row]).replace
  const note = 'Synthetic note'
  log.notes[example().key] = note
  const { merge } = prepareImport(log, [{ ...row, 'Gate Arrival (Actual)': '2026-01-04T09:01' }])
  assert.equal(merge.rows.length, 1)
  const updated = flight(merge.rows[0], 0, merge)
  assert.equal(merge.notes[updated.key], note)
  assert.equal(updated.status, 'flown')
  assert.equal(isUpcoming(updated, now), false)
})
