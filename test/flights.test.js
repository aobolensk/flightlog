import assert from 'node:assert/strict'
import test from 'node:test'
import { flight } from '../src/core/flights.js'
import { countOf, onTime } from '../src/core/statistics.js'
import { gpx } from '../src/io/gpx.js'
import { readTrack } from '../src/io/tracks.js'
import { blank } from '../src/state.js'

const row = {
  Date: '2024-12-01',
  Airline: 'ANA',
  Flight: '9001',
  From: 'LAX',
  To: 'HND',
  'Take off (Actual)': '2024-12-01T22:00',
  'Landing (Actual)': '2024-12-03T02:00',
}

test('air time uses the local time zone at each end of a flight', () => {
  const f = flight(row, 0, blank())
  assert.equal(f.air, 660)
  assert.equal(f.status, 'flown')
  assert.equal(f.block, null)
})

test('statistics deduplicate airports and ignore unknown arrival delays', () => {
  const items = [
    { from: 'ORD', to: 'JFK', delay: 14 },
    { from: 'JFK', to: 'ORD', delay: 15 },
    { from: 'ORD', to: 'MIA', delay: null },
  ]
  assert.equal(countOf(items, 'airport'), 3)
  assert.equal(countOf(items, 'pair'), 2)
  assert.equal(onTime(items), 50)
  assert.equal(onTime([items[2]]), null)
})

test('GPX skips estimated routes and preserves ADS-B credit', () => {
  const log = blank()
  const estimated = flight(row, 0, log)
  assert.equal(gpx([estimated]), null)

  log.tracks[estimated.key] = { source: 'adsb', segments: [[[1, 2], [3, 4]]] }
  const recorded = flight(row, 0, log)
  const xml = gpx([estimated, recorded])
  assert.equal(xml, gpx([recorded]))
  assert.match(xml, /ADS-B observations from adsb\.lol/)
})

test('GPX exports uploaded tracks and converts feet to meters', () => {
  const f = flight(row, 0, blank())
  const csv = 'Timestamp,Position,Altitude\n100,"51.46,-0.46",10000\n115,"51.45,-0.47",12000'
  const track = readTrack(csv, 'track.csv')
  const xml = gpx([{ ...f, track }])
  assert.match(xml, /Imported track/)
  assert.match(xml, /lat="51.4600000" lon="-0.4600000"><ele>3048.000<\/ele>/)
  assert.match(xml, /1970-01-01T00:01:40.000Z/)
})

test('GPX rounds antimeridian longitudes into the valid range', () => {
  const track = [
    [
      [179.99999997, 52],
      [179.9999998, 52],
    ],
  ]
  const xml = gpx([{ ...flight(row, 0, blank()), track }])
  assert.match(xml, /lon="-180\.0000000"/)
  assert.match(xml, /lon="179\.9999998"/)
  assert.doesNotMatch(xml, /lon="180\./)
})
