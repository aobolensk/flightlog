import { csvTable } from './csv.js'
import { tr } from '../i18n.js'

export function readTrack(text, filename) {
  if (/\.gpx$/i.test(filename)) return parseGPX(text)
  let segments = []
  if (/\.csv$/i.test(filename)) {
    const [names, ...rows] = csvTable(text)
    if (!names?.includes('Position') || !names.includes('Timestamp')) throw Error(tr('trackFormat'))
    const seg = rows.map((row) => {
      const [lat, lon] = (row[names.indexOf('Position')] || '').split(',').map(parseFloat)
      const feet = parseFloat(row[names.indexOf('Altitude')])
      const seconds = parseFloat(row[names.indexOf('Timestamp')])
      return [
        lon,
        lat,
        Number.isFinite(feet) ? feet * 0.3048 : null,
        Number.isFinite(seconds) ? seconds * 1000 : null,
      ]
    })
    segments = [seg]
  } else if (/\.kml$/i.test(filename)) {
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    const elements = (el, name) => Array.from(el.getElementsByTagNameNS('*', name))
    for (const path of elements(doc, 'Track')) {
      const when = elements(path, 'when')
      segments.push(
        elements(path, 'coord').map((p, i) => {
          const [x, y, z] = p.textContent.trim().split(/\s+/).map(Number)
          const stamp = Date.parse(when[i]?.textContent)
          return [x, y, z ?? null, Number.isFinite(stamp) ? stamp : null]
        }),
      )
    }
    if (!segments.length)
      for (const path of elements(doc, 'LineString')) {
        for (const coords of elements(path, 'coordinates')) {
          segments.push(
            coords.textContent
              .trim()
              .split(/\s+/)
              .map((p) => {
                const [x, y, z] = p.split(',').map(Number)
                return [x, y, z ?? null, null]
              }),
          )
        }
      }
  }
  if (!validTrack(segments)) throw Error(tr('trackFormat'))
  return segments
}

function validPoint(point) {
  if (!Array.isArray(point)) return false
  const [x, y, z, time] = point
  return (
    Number.isFinite(x) &&
    Math.abs(x) <= 180 &&
    Number.isFinite(y) &&
    Math.abs(y) <= 90 &&
    (z == null || Number.isFinite(z)) &&
    (time == null || (Number.isFinite(time) && Number.isFinite(new Date(time).getTime())))
  )
}

export function validTrack(segments) {
  return (
    Array.isArray(segments) &&
    segments.length > 0 &&
    segments.every((seg) => Array.isArray(seg) && seg.length >= 2 && seg.every(validPoint))
  )
}

function parseGPX(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelectorAll('trk').length > 1) throw Error(tr('gpxSingle'))
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'gpx')
    throw Error(tr('gpxFormat'))
  const segs = [...doc.querySelectorAll('trkseg, rte')]
    .map((seg) =>
      [...seg.querySelectorAll('trkpt, rtept')].map((p) => {
        const lon = parseFloat(p.getAttribute('lon')),
          lat = parseFloat(p.getAttribute('lat'))
        if (
          !Number.isFinite(lon) ||
          !Number.isFinite(lat) ||
          Math.abs(lon) > 180 ||
          Math.abs(lat) > 90
        )
          throw Error(tr('gpxCoords'))
        const ele = parseFloat(p.querySelector('ele')?.textContent),
          t = Date.parse(p.querySelector('time')?.textContent)
        return [lon, lat, Number.isFinite(ele) ? ele : null, Number.isFinite(t) ? t : null]
      }),
    )
    .filter((s) => s.length > 1)
  if (!segs.length) throw Error(tr('gpxEmpty'))
  return segs
}
