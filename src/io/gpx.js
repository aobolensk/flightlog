import { esc } from '../escape.js'
import { arc, point, wrapLon } from '../core/geometry.js'
import { adsbCredit } from './archive.js'

function gpxTrack(f) {
  const name = esc(f.date + ' ' + f.no + ' ' + f.route)
  const timed = f.air != null && f.status === 'flown'
  const segments = f.track || [
    arc(point(f.a), point(f.b)).map(([x, y], j, pts) => [
      x,
      y,
      null,
      timed ? f.t[1] + ((f.t[2] - f.t[1]) * j) / (pts.length - 1) : null,
    ]),
  ]
  const desc = f.adsb
    ? adsbCredit
    : f.track
      ? 'Imported track'
      : 'Estimated great-circle route. Not an observed track.' +
        (timed ? ' Times interpolated between takeoff and landing.' : '')
  const track = segments.map((segment) => {
    const points = segment.map(gpxPoint).join('\n')
    return `<trkseg>${points}</trkseg>`
  })
  return `<trk><name>${name}</name><desc>${desc}</desc>${track.join('\n')}</trk>`
}

function gpxPoint([x, y, elevation, time]) {
  const lat = y.toFixed(7)
  const roundedLon = wrapLon(x).toFixed(7)
  const lon = roundedLon === '180.0000000' ? '-180.0000000' : roundedLon
  const altitude = elevation == null ? '' : `<ele>${elevation.toFixed(3)}</ele>`
  const timestamp = time == null ? '' : `<time>${new Date(time).toISOString()}</time>`
  return `<trkpt lat="${lat}" lon="${lon}">${altitude}${timestamp}</trkpt>`
}

export function gpx(items) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Flightlog" xmlns="http://www.topografix.com/GPX/1/1">${items.map(gpxTrack).join('\n')}</gpx>`
}
