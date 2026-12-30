import { esc } from '../escape.js'
import { wrapLon } from '../core/geometry.js'
import { adsbCredit } from './archive.js'

function gpxTrack(f) {
  const name = esc(f.date + ' ' + f.no + ' ' + f.route)
  const desc = f.adsb ? adsbCredit : 'Imported track'
  const track = f.track.map((segment) => {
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

export const recordedFlights = (items) => items.filter((f) => f.track)

export function gpx(items) {
  const tracks = recordedFlights(items).map(gpxTrack).join('\n')
  if (!tracks) return null
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Flightlog" xmlns="http://www.topografix.com/GPX/1/1">${tracks}</gpx>`
}
