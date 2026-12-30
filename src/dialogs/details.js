import { esc } from '../escape.js'
import {
  countryName,
  dateLabel,
  deltaLabel,
  distance,
  duration,
  locale,
  num,
  stageNames,
  statuses,
  timeLabel,
  tr,
  translate,
} from '../i18n.js'
import { airport, airportLabel, customCode } from '../core/directory.js'
import { $, archiveSource, btn, logo, prop } from '../ui/controls.js'
import { prefs, state } from '../state.js'
import { flight, keyOf } from '../core/flights.js'
import { isUpcoming } from '../core/upcoming.js'
import { departureLabel, scheduledRoute } from '../ui/schedule.js'
import { mins } from '../core/time.js'
import { unique } from '../core/aggregate.js'
import { modal, notify } from '../ui/modal.js'
import { icon } from '../ui/icons.js'
import { canvasHTML } from '../ui/map.js'
import { eligible } from '../io/archive.js'
import { dimLabel } from '../core/statistics.js'
import { mapView } from '../map/canvas.js'
import { mapData } from '../map/routes.js'
import { commit, rebuild } from '../logbook.js'
import { render } from '../render.js'

function slotTime(s, f) {
  if (!s) return '-'
  const days = (Date.parse(s.slice(0, 10)) - Date.parse(f.date)) / 86400000
  return esc(timeLabel(s)) + (days ? `<sup>${days > 0 ? '+' : ''}${days}</sup>` : '')
}

function airportInfo(code) {
  const a = airport(code)
  if (!a) return btn('coords:' + code, tr('addCoords') + ' ' + code, 'btn')
  const saved = customCode(code)
  return `<details><summary>${code} / ${esc(airportLabel(code))}</summary><div class="props">
    ${prop(tr('country'), countryName(a[1])) + prop('ICAO', a[5] || '-') + prop(tr('zone'), a[4]) + prop(tr('elevation'), a[7] == null ? '-' : num(a[7] * 0.3048) + ' ' + tr('meter')) + prop(tr('lat'), a[3]) + prop(tr('lon'), a[2])}
    </div>${state.log.custom[saved] ? btn('coords:' + saved, tr('edit'), 'link') : ''}</details>`
}

function elevationProfile(segments) {
  const values = []
  for (const seg of segments) for (const p of seg) if (p[2] != null) values.push(p[2])
  if (values.length < 2) return ''
  let low = Infinity,
    high = -Infinity
  for (const ele of values) {
    low = Math.min(low, ele)
    high = Math.max(high, ele)
  }
  const step = Math.ceil(values.length / 480)
  let path = ''
  for (let i = 0; i < values.length; i += step) {
    const x = (i / (values.length - 1)) * 400,
      y = 72 - ((values[i] - low) / Math.max(1, high - low)) * 66
    path += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
  }
  return `<div class="stack elevation"><div class="between"><b>${tr('profile')}</b><small>${num(low)} / ${num(high)} ${tr('meter')}</small></div>
    <svg viewBox="0 0 400 78" role="img" aria-label="${tr('profileHint')}"><path d="${path} L400 78H0Z" fill="currentColor" opacity=".14"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="2"/></svg></div>`
}

function scheduleHeader(f) {
  return `<div class="schedule-details">
    <div class="between"><b>${esc(f.company)}</b>${departureLabel(f)}</div>
    ${scheduledRoute(f, true)}
    <small>${tr('scheduleInfo')}</small>
  </div>`
}

function scheduleTicket(f, seat) {
  const fields = [
    ['model', f.type],
    ['tail', f.tail],
    ['seat', seat],
    ['cabin', f.cabin && translate(f.cabin)],
    ['purpose', f.reason && dimLabel('reason', f.reason)],
    ['carrier', f.r.Airline],
  ]
  const props = fields.filter(([, value]) => value).map(([key, value]) => prop(tr(key), value))
  return props.length
    ? `<div class="divider"></div><h3>${tr('ticket')}</h3>
    <div class="props">${props.join('')}</div>`
    : ''
}

function routeHeader(f) {
  const r = f.r
  const endpoint = (code) => `<strong>${code}</strong><p>${esc(airportLabel(code))}</p>`
  return `<div class="between"><b>${esc(f.company)}</b><small>${dateLabel(f.date, true)}</small></div>
    <div class="pair"><div>${endpoint(f.from)}</div>${icon('plane', 26)}<div class="right">${endpoint(f.to)}</div></div>
    ${r['Diverted To'] ? `<b class="accent">${tr('divertedFrom')} ${r.To}</b>` : ''}
    ${f.status !== 'flown' ? `<small>${statuses[f.status]}${f.status === 'scheduled' ? ' ' + tr('noActual') : ''}</small>` : ''}`
}

function flightTimeline(f, seat) {
  const r = f.r
  const events = stageNames
    .map((name, j) => {
      const delta = mins(f.p[j], f.t[j])
      return `<b>${name}</b><span class="muted">${slotTime(f.plan[j], f)}</span><b>${slotTime(f.real[j], f)}</b><span class="${delta == null ? 'muted' : delta >= prefs.threshold ? 'bad' : delta <= 0 ? 'good' : ''}">${f.r['Diverted To'] && j > 1 ? '-' : deltaLabel(delta)}</span>`
    })
    .join('')
  const speed = f.air && f.km != null ? distance((f.km * 60) / f.air) + tr('perHour') : '-'
  const gate = (k) => [r[k + ' Terminal'] || '-', r[k + ' Gate'] || '-'].join(' / ')
  return `<div class="divider"></div>
    <div class="between"><h3>${tr('timeline')}</h3><small>${tr('localTime')}</small></div>
    <div class="timeline"><small>${tr('event')}</small><small>${tr('plan')}</small><small>${tr('actual')}</small><small>${tr('difference')}</small>${events}</div>
    <div class="props">
      ${prop(tr('airTime'), duration(f.air)) + prop(tr('gateToGate'), duration(f.block)) + prop(tr('taxiOut'), duration(f.taxiOut)) + prop(tr('taxiIn'), duration(f.taxiIn))}
      ${prop(tr('depGate'), gate('Dep')) + prop(tr('arrGate'), gate('Arr'))}
    </div>
    <div class="divider"></div><h3>${tr('ticket')}</h3>
    <div class="props">
      ${prop(tr('model'), f.type || '-') + prop(tr('tail'), f.tail || '-') + prop(tr('speed'), speed) + prop(tr('plannedTime'), duration(f.planned))}
      ${prop(tr('seat'), seat || '-') + prop(tr('cabin'), translate(f.cabin)) + prop(tr('purpose'), dimLabel('reason', f.reason || '?')) + prop(tr('carrier'), f.r.Airline)}
    </div>`
}

function trackDetails(f) {
  const summary = (source, action) => `<div class="between wrap">
    <div><b>${distance(f.km)}</b><small class="track-source">${tr(source)}</small></div>
    ${action}
  </div>
  ${state.demo ? `<small>${tr('demoTrack')}</small>` : ''}`
  const upload = (label, cls) =>
    btn('track', icon('import', 16) + tr(label) + ' (GPX, CSV, KML)', cls)

  if (!f.track) {
    const source = f.status === 'flown' ? 'estimate' : 'unconfirmed'
    const lookup =
      !state.demo && eligible(f)
        ? btn('lookupOne', icon('download', 16) + tr('findTracks'), 'btn')
        : ''
    return summary(source, upload('attachFile', 'btn primary')) + lookup
  }

  const download = btn('gpx', icon('download', 16) + ' GPX', 'btn primary')
  const points = f.track.reduce((sum, segment) => sum + segment.length, 0)
  return `${summary(f.adsb ? 'adsb' : 'uploaded', download)}
    ${elevationProfile(f.track)}
    <div class="between"><small>${tr('pointCount')} ${num(points)}</small>${btn('dropTrack', tr('removeTrack'), 'link danger')}</div>
    ${f.adsb ? `<small>${archiveSource}</small>` : ''}
    ${upload('replaceFile', 'btn')}`
}

export function details(i) {
  const f = (state.current = flight(state.log.rows[i], i, state.log)),
    r = f.r
  const upcoming = isUpcoming(f)
  const flightNumber = f.no.toLowerCase().replace(/\s/g, '')
  const seat = unique([r.Seat, r['Seat Type'] ? translate(r['Seat Type']) : '']).join(' / ')
  modal(
    `<span class="inline">${logo(f.code, true)} ${esc(f.no)}</span>`,
    `
    ${upcoming ? scheduleHeader(f) : routeHeader(f)}
    <div class="mini">${canvasHTML()}</div>
    ${trackDetails(f)}
    ${!upcoming && !state.demo && /^[a-z0-9]{2}\d{1,5}[a-z]?$/.test(flightNumber) ? `<small><a href="https://www.flightradar24.com/data/flights/${flightNumber}/" target="_blank" rel="noreferrer">${tr('fr24Info')}</a></small>` : ''}
    ${upcoming ? scheduleTicket(f, seat) : flightTimeline(f, seat)}
    ${r.PNR ? `<details><summary>${tr('showPNR')}</summary><b>${esc(r.PNR)}</b></details>` : ''}
    ${airportInfo(f.from) + airportInfo(f.to)}
    <div class="divider"></div>
    ${r.Notes ? `<div><small>${tr('fromFlighty')}</small><p class="note">${esc(r.Notes)}</p></div>` : ''}
    ${state.demo ? '' : `<label class="field">${tr('notes')}<textarea id="notes" placeholder="${tr('noteHint')}">${esc(state.log.notes[f.key] || '')}</textarea></label>${btn('saveNote', tr('saveNote'), 'btn')}`}
    <details><summary>${tr('allFields')}</summary><div class="stack">${Object.entries(r)
      .filter(([, v]) => v)
      .map(([k, v]) => prop(k, v))
      .join('')}</div></details>`,
  )
  state.detailMap = mapView($('modal').querySelector('.map'), mapData([f]))
}

export function coords(code) {
  const a = airport(code)
  const key = state.current.key
  modal(
    tr('airport') + ' ' + code,
    `<form id="coords" class="stack">
    <label class="field">${tr('city')}<input name="city" value="${esc(a?.[0])}" required></label>
    <label class="field">${tr('airport')}<input name="airport" value="${esc(a?.[6])}"></label>
    <label class="field">${tr('countryCode')}<input name="country" pattern="[a-zA-Z]{2}" value="${esc(a?.[1])}" required></label>
    <div class="cols"><label class="field">${tr('lat')}<input type="number" step="any" name="lat" min="-90" max="90" value="${esc(a?.[3])}" required></label>
    <label class="field">${tr('lon')}<input type="number" step="any" name="lon" min="-180" max="180" value="${esc(a?.[2])}" required></label></div>
    <label class="field">${tr('zone')}<input name="zone" list="zones" placeholder="Europe/Berlin" value="${esc(a?.[4])}" required></label>
    <datalist id="zones">${(Intl.supportedValuesOf?.('timeZone') || []).map((z) => `<option value="${z}"></option>`).join('')}</datalist>
    <button class="btn primary">${tr('save')}</button></form>`,
  )
  const dialog = $('modal').firstElementChild
  $('coords').onsubmit = async (e) => {
    e.preventDefault()
    const { city, airport, country, lon, lat, zone } = Object.fromEntries(new FormData(e.target))
    try {
      new Intl.DateTimeFormat(locale, { timeZone: zone })
    } catch {
      notify(tr('unknownZone'))
      return
    }
    if (
      await commit((log) => {
        if (!log.rows.some((row) => keyOf(row) === key)) return null
        return {
          ...log,
          custom: {
            ...log.custom,
            [code]: [city.trim(), country.toUpperCase(), +lon, +lat, zone, '', airport.trim()],
          },
        }
      })
    ) {
      render()
      refreshDetails(key, dialog)
    }
  }
}

export async function setTrack(
  data,
  key = state.current?.key,
  dialog = $('modal').firstElementChild,
) {
  function update(log) {
    if (!log.rows.some((row) => keyOf(row) === key)) return null
    const tracks = { ...log.tracks }
    if (data) tracks[key] = data
    else delete tracks[key]
    return { ...log, tracks }
  }
  if (state.demo) {
    const log = update(state.log)
    if (!log) return
    state.log = log
    rebuild()
  } else if (!(await commit(update))) return
  render()
  refreshDetails(key, dialog)
}

function refreshDetails(key, dialog) {
  if (!$('modal').open || $('modal').firstElementChild !== dialog) return
  const target = state.flights.find((flight) => flight.key === key)
  if (target) details(target.i)
}
