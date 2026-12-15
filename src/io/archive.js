import { registration } from '../core/flights.js'
import { angle, arc, point, rad } from '../core/geometry.js'

const archiveHost = 'https://kvzqttvc2n.eu-west-1.aws.clickhouse-staging.com/'
export const adsbCredit =
  'ADS-B observations from adsb.lol via adsb.exposed (ClickHouse), ODbL 1.0, https://www.adsb.lol/'

export const eligible = (f) =>
  !f.track &&
  f.status === 'flown' &&
  f.a &&
  f.b &&
  f.air > 0 &&
  f.air < 1440 &&
  /^[A-Z0-9]{3,12}$/.test(registration(f))

function archiveQuery(batch) {
  const dates = new Set(),
    pairs = new Set()
  let west = 180,
    east = -180,
    south = 90,
    north = -90
  for (const f of batch) {
    const tail = registration(f)
    if (!eligible(f)) throw Error()
    for (let i = Math.floor(f.t[1] / 86400000); i <= Math.floor(f.t[2] / 86400000); i++) {
      const date = new Date(i * 86400000).toISOString().slice(0, 10)
      dates.add(`'${date}'`)
      pairs.add(`('${date}','${tail}')`)
    }
    for (const [x, y] of arc(point(f.a), point(f.b))) {
      west = Math.min(west, x)
      east = Math.max(east, x)
      south = Math.min(south, y)
      north = Math.max(north, y)
    }
  }
  const span = 4294967295
  const mx = (x) => Math.round((span * (180 + x)) / 360)
  const my = (y) => Math.round(span * (0.5 - Math.asinh(Math.tan(y * rad)) / (2 * Math.PI)))
  const left = west < -175 ? 0 : mx(Math.floor(west - 5))
  const right = east > 175 ? span : mx(Math.ceil(east + 5))
  const top = north >= 81 ? 0 : my(Math.ceil(north + 4))
  const bottom = south <= -81 ? span : my(Math.floor(south - 4))
  const query = `SELECT replaceAll(r,'-','') AS tail, toUnixTimestamp64Milli(time), lon, lat, altitude
    FROM planes_mercator_sample10
    PREWHERE date IN (${[...dates].join(',')})
    WHERE data_source='adsb.lol' AND (date,tail) IN (${[...pairs].join(',')})
    AND mercator_x BETWEEN ${left} AND ${right} AND mercator_y BETWEEN ${top} AND ${bottom}
    ORDER BY tail,time LIMIT 260000 FORMAT JSONCompact`
  return archiveHost + '?' + new URLSearchParams({ user: 'website', query })
}

export function matchTrack(f, rows) {
  const start = f.t[1],
    end = f.t[2],
    points = []
  for (const [, stamp, x, y, feet] of rows) {
    const time = Number(stamp)
    if (
      !Number.isFinite(time) ||
      time < start ||
      time > end ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      Math.abs(x) > 180 ||
      Math.abs(y) > 90
    )
      continue
    const point = [
      x,
      y,
      Number.isFinite(feet) && feet >= -1500 && feet <= 65000 ? feet * 0.3048 : null,
      time,
    ]
    const prev = points.at(-1)
    if (prev) {
      const seconds = (time - prev[3]) / 1000
      if (seconds <= 0) continue
      if (seconds > 600) return null
      if (angle(prev, point) * 6371 > seconds * 0.39 + 1) continue
    }
    points.push(point)
  }
  if (points.length < 8) return null
  const first = points[0],
    last = points.at(-1)
  if (last[3] - first[3] < (end - start) * 0.8) return null
  const radius = Math.min(60, Math.max(12, f.km * 0.1))
  if (angle(first, point(f.a)) * 6371 > radius || angle(last, point(f.b)) * 6371 > radius)
    return null
  return { source: 'adsb', tail: registration(f), start, end, segments: [points] }
}

export async function fetchBatch(batch, controller) {
  const timer = setTimeout(() => controller.abort('timeout'), 120000)
  let json
  try {
    const res = await fetch(archiveQuery(batch), {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    if (!res.ok) throw Error()
    json = await res.json()
  } finally {
    clearTimeout(timer)
  }
  if (!Array.isArray(json.data) || json.data.length >= 260000) throw Error()
  const groups = new Map()
  for (const row of json.data) {
    if (!groups.has(row[0])) groups.set(row[0], [])
    groups.get(row[0]).push(row)
  }

  return groups
}
