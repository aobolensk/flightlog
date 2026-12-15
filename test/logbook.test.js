import assert from 'node:assert/strict'
import test from 'node:test'
import { idKey } from '../src/core/flights.js'
import { commit } from '../src/logbook.js'
import { blank, state } from '../src/state.js'

test('overlapping log updates are saved together', async (t) => {
  const savedStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const { log, demo, flights, airlineColors } = state
  let stored
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => (stored ? JSON.stringify(stored) : null),
      setItem: (_, value) => (stored = JSON.parse(value)),
    },
  })
  t.after(() => {
    if (savedStorage) Object.defineProperty(globalThis, 'localStorage', savedStorage)
    else delete globalThis.localStorage
    Object.assign(state, { log, demo, flights, airlineColors })
  })
  const id = 'test-flight-01'
  const note = 'Synthetic note'
  const row = {
    Date: '2025-01-21',
    Airline: 'SIA',
    Flight: '9001',
    From: 'SIN',
    To: 'SYD',
    [idKey]: id,
  }
  assert.equal(await commit(() => ({ ...blank(), rows: [row] })), true)
  const track = [
    [
      [0, 0],
      [1, 1],
    ],
  ]
  const writes = [
    commit((log) => ({ ...log, tracks: { ...log.tracks, [id]: track } })),
    commit((log) => ({ ...log, notes: { ...log.notes, [id]: note } })),
  ]
  assert.deepEqual(await Promise.all(writes), [true, true])
  assert.deepEqual(stored.tracks, { [id]: track })
  assert.deepEqual(stored.notes, { [id]: note })
})
