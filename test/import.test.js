import assert from 'node:assert/strict'
import test from 'node:test'
import { idKey, keyOf } from '../src/core/flights.js'
import { prepareImport } from '../src/core/merge.js'
import { parseCSV } from '../src/io/csv.js'
import { blank } from '../src/state.js'

const header = 'Date,Airline,Flight,From,To,Notes'
const row = { Date: '2025-01-21', Airline: 'AFR', Flight: '9001', From: 'CDG', To: 'FCO' }

test('Flighty CSV preserves multiline notes, quotes and leading zeros', () => {
  const csv = '\uFEFF' + header + '\r\n2025-01-21,afr,001,cdg,fco,"a, b\n""c"""'
  const [record] = parseCSV(csv)
  assert.equal(record.Notes, 'a, b\n"c"')
  assert.equal(record.Flight, '001')
  assert.equal(record.From, 'CDG')
  assert.equal(record.Airline, 'AFR')
})

test('invalid dates, duplicate headers and broken quotes fail before import', () => {
  assert.throws(() => parseCSV(header + '\n2025-02-29,AFR,9001,CDG,FCO,'))
  assert.throws(() => parseCSV(header + ',Date\n2025-01-21,AFR,9001,CDG,FCO,,'))
  assert.throws(() => parseCSV(header + '\n2025-01-21,AFR,9001,CDG,FCO,"'))
})

test('first import deduplicates rows and offers merge only on reimport', () => {
  const first = prepareImport(blank(), [row, row])
  assert.equal(first.canMerge, false)
  assert.equal(first.added, 1)
  const next = prepareImport(first.replace, [row])
  assert.equal(next.canMerge, true)
  assert.equal(next.added, 0)
  assert.equal(next.updated, 1)
  assert.equal(next.merge.rows.length, 1)
})

test('a new Flighty ID keeps attached tracks and notes in both import modes', () => {
  const previous = blank()
  previous.rows.push(row, { ...row, Flight: '9002' })
  const id = 'test-flight-01'
  const note = 'Synthetic note'
  const track = [
    [
      [2, 49],
      [12, 42],
    ],
  ]
  previous.notes[keyOf(row)] = note
  previous.tracks[keyOf(row)] = track
  const updated = { ...row, [idKey]: id }
  const { merge, replace } = prepareImport(previous, [updated])
  assert.equal(merge.rows.length, 2)
  assert.deepEqual(replace.rows, [updated])
  for (const log of [merge, replace]) {
    assert.deepEqual(log.notes, { [id]: note })
    assert.deepEqual(log.tracks, { [id]: track })
  }
})

test('an import without an ID keeps the saved ID and notes', () => {
  const id = 'test-flight-01'
  const previous = {
    ...blank(),
    rows: [{ ...row, [idKey]: id }],
    notes: { [id]: 'Synthetic note' },
  }
  const updated = { ...row, Notes: 'Updated synthetic CSV note' }
  const { merge, replace } = prepareImport(previous, [updated])
  for (const log of [merge, replace]) {
    assert.deepEqual(log.rows, [{ ...updated, [idKey]: id }])
    assert.deepEqual(log.notes, previous.notes)
  }
})

test('ambiguous routes preserve separately identified flights and their notes', () => {
  const first = { ...row, [idKey]: 'test-flight-01' }
  const second = { ...row, [idKey]: 'test-flight-02' }
  const previous = {
    ...blank(),
    rows: [first, second],
    notes: { [keyOf(first)]: 'Synthetic note A', [keyOf(second)]: 'Synthetic note B' },
  }
  const { merge } = prepareImport(previous, [row])
  assert.deepEqual(merge.rows, [first, second, row])
  assert.deepEqual(merge.notes, previous.notes)
  assert.deepEqual(prepareImport(merge, [row]).merge, merge)
  assert.deepEqual(prepareImport(blank(), [first, row, second]).replace.rows, [first, row, second])
})
