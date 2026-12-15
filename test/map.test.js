import assert from 'node:assert/strict'
import test from 'node:test'
import { flight } from '../src/core/flights.js'
import { mapData, mapFlights, densityScale } from '../src/map/routes.js'
import { blank, initial, prefs } from '../src/state.js'

const now = Date.parse('2026-04-01T12:00Z')
const row = { Date: '2026-03-10', Airline: 'BAW', Flight: '9001', From: 'LHR', To: 'JFK' }
const completed = flight({ ...row, 'Landing (Actual)': '2026-03-10T10:00' }, 0, blank())
const reverse = flight(
  { ...row, From: 'KJFK', To: 'EGLL', 'Landing (Actual)': '2026-03-10T22:00' },
  1,
  blank(),
)
const future = flight({ ...row, Date: '2026-05-01' }, 2, blank())
const later = flight({ ...row, Date: '2027-01-03', To: 'ORD' }, 3, blank())

test('map modes respect filters without changing the dashboard or double counting', () => {
  const view = [completed]
  const upcoming = [future, later]
  assert.deepEqual(mapFlights(view, upcoming, initial(), 'both'), [completed, future, later])
  assert.deepEqual(mapFlights(view, upcoming, { ...initial(), year: '2026' }, 'both'), [
    completed,
    future,
  ])
  assert.deepEqual(mapFlights(view, upcoming, { ...initial(), airport: 'ORD' }, 'upcoming'), [
    later,
  ])
  const all = [completed, future, later]
  assert.deepEqual(mapFlights(all, upcoming, { status: 'all' }, 'both'), all)
  assert.deepEqual(mapFlights(all, upcoming, { status: 'all' }, 'past'), view)
  assert.deepEqual(mapFlights([], upcoming, { status: 'canceled' }, 'both'), [])
  assert.deepEqual(view, [completed])
})

test('upcoming and completed flights sharing a route stay visible and pins are sorted', () => {
  const { lines, pins, upcoming } = mapData([completed, reverse, future, later], now)
  assert.deepEqual(
    pins.map((pin) => pin.code),
    ['JFK', 'LHR', 'ORD'],
  )
  assert.equal(upcoming, 2)
  assert.equal(lines.length, 3)
  assert.equal(lines[0].planned, false)
  assert.equal(lines[1].planned, true)
  assert.notEqual(lines[0].offset, lines[1].offset)
  assert.equal(mapData([future], Date.parse('2026-06-01')).upcoming, 0)
})

test('density counts directions separately, deduplicates estimates and preserves GPX segments', (t) => {
  const previous = prefs.color
  t.after(() => {
    prefs.color = previous
  })
  prefs.color = 'density'
  const track = [
    [
      [1, 2],
      [3, 4],
    ],
    [
      [5, 6],
      [7, 8],
    ],
  ]
  const { lines, max } = mapData(
    [completed, completed, reverse, future, { ...completed, track }],
    now,
  )
  assert.equal(max, 4)
  assert.deepEqual(
    lines.map((line) => line.count),
    [4, 1, 4, 4, 4],
  )
  assert.equal(lines[0].color, densityScale.at(-1))
  assert.equal(lines[1].color, densityScale[0])
  assert.equal(lines[2].color, lines[0].color)
  assert.deepEqual(
    lines.slice(-2).map((line) => line.points),
    track,
  )
  assert.equal(mapData([reverse], now).lines[0].color, densityScale[0])
})
