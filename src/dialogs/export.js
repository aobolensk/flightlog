import { encodeCSV } from '../io/csv.js'
import { gpx, recordedFlights } from '../io/gpx.js'
import { scheduledMinutes } from '../core/upcoming.js'
import { dimensions, tr } from '../i18n.js'
import { state } from '../state.js'
import { pivots } from '../core/statistics.js'
import { modal } from '../ui/modal.js'
import { btn } from '../ui/controls.js'
import { icon } from '../ui/icons.js'

function download(name, data, type) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}

function csvFile(name, rows) {
  download(name + '.csv', encodeCSV(rows), 'text/csv;charset=utf-8')
}

export function gpxFile(name, flights) {
  const xml = gpx(flights)
  if (xml) download(name + '.gpx', xml, 'application/gpx+xml')
}

export function tableCSV() {
  csvFile('Flightlog-Stats', [
    [
      dimensions[state.group] + (state.secondary ? ' / ' + dimensions[state.secondary] : ''),
      tr('flights'),
      tr('kilometer'),
      tr('csvAir'),
      tr('csvDiff'),
      tr('csvOnTime'),
    ],
    ...pivots().map((g) => [
      g.title || g.label,
      g.count,
      g.items.some((f) => f.km != null) ? Math.round(g.km) : '',
      g.items.some((f) => f.air != null) ? g.air : '',
      g.delay,
      g.onTime,
    ]),
  ])
}

export function exportMenu() {
  const selected = recordedFlights(state.view).length,
    all = recordedFlights(state.flights).length,
    missing = state.view.filter((f) => f.km == null).length,
    estimated = state.view.length - selected - missing
  const gpxLabel = (key, count) => `${icon('download')} ${tr(key)} (${count})`
  modal(
    tr('exportSelection'),
    `<p>${tr('exportSummary', state.view.length, selected, estimated)}</p>
    ${missing ? `<p class="bad">${tr('missingCoords', missing)}</p>` : ''}
    ${selected ? btn('gpxAll', gpxLabel('gpxSelection', selected), 'btn primary') : ''}
    ${all > selected ? btn('gpxLog', gpxLabel('gpxAll', all), 'btn') : ''}
    <small>${tr('gpxInfo')}</small>
    ${state.view.length ? btn('csvOut', icon('download') + ' ' + tr('flightsCSV'), 'btn') : ''}
    <small>${tr('csvInfo')}</small>`,
  )
}

export function exportRows() {
  if (state.page === 'upcoming') {
    csvFile('Flightlog-Upcoming', [
      [
        'Date',
        'Airline',
        'Flight',
        'From',
        'To',
        'Scheduled departure (local)',
        'Scheduled arrival (local)',
        'Dep Terminal',
        'Dep Gate',
        'Arr Terminal',
        'Arr Gate',
        'Aircraft',
        'Distance km',
        'Scheduled min',
      ],
      ...state.view.map((f) => [
        f.date,
        f.r.Airline,
        f.r.Flight,
        f.from,
        f.to,
        f.plan[0] || f.plan[1],
        f.plan[3] || f.plan[2],
        f.r['Dep Terminal'],
        f.r['Dep Gate'],
        f.r['Arr Terminal'],
        f.r['Arr Gate'],
        f.type,
        f.km == null ? '' : Math.round(f.km),
        scheduledMinutes(f),
      ]),
    ])
    return
  }
  csvFile('Flightlog', [
    [
      ...'Date,Airline,Flight,From,To,Status,Aircraft,Tail,Seat,Distance km,Air min,Block min,Departure delay min,Arrival delay min,Taxi out min,Taxi in min,Track'.split(
        ',',
      ),
    ],
    ...state.view.map((f) => [
      f.date,
      f.r.Airline,
      f.r.Flight,
      f.from,
      f.to,
      f.status,
      f.type,
      f.tail,
      f.r.Seat,
      f.km == null ? '' : Math.round(f.km),
      f.air,
      f.block,
      f.late,
      f.delay,
      f.taxiOut,
      f.taxiIn,
      f.adsb ? 'ADS-B / adsb.lol' : f.track ? 'GPX' : f.km == null ? '' : 'Great circle',
    ]),
  ])
}
