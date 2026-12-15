import { daysUntil, departure, isUpcoming, scheduledMinutes } from '../core/upcoming.js'
import { airportLabel } from '../core/directory.js'
import { esc } from '../escape.js'
import {
  dateLabel,
  distance,
  duration,
  localCity,
  locale,
  shortDays,
  timeLabel,
  tr,
} from '../i18n.js'
import { state } from '../state.js'
import { btn, logo } from './controls.js'
import { icon } from './icons.js'

function countdown(f, now) {
  if (!isUpcoming(f, now)) return tr('scheduled')
  const remaining = departure(f) - now
  if (remaining < 86400000) return tr('departsIn', duration(Math.ceil(remaining / 60000)))
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(daysUntil(f, now), 'day')
}

export function departureLabel(f) {
  return `<span class="departure-label accent" data-countdown="${f.i}">${countdown(f, Date.now())}</span>`
}

export function refreshCountdowns(now) {
  const labels = document.querySelectorAll('[data-countdown]')
  if (!labels.length) return
  const byIndex = new Map(state.upcoming.map((f) => [f.i, f]))
  for (const label of labels) {
    const f = byIndex.get(+label.dataset.countdown)
    label.textContent = f ? countdown(f, now) : tr('scheduled')
  }
}

function endpoint(f, inbound, expanded) {
  const code = inbound ? f.to : f.from
  const stamp = inbound ? f.plan[3] || f.plan[2] : f.plan[0] || f.plan[1]
  const date = stamp.slice(0, 10) || (inbound ? '' : f.date)
  const days = (Date.parse(date) - Date.parse(f.date)) / 86400000
  const offset = days ? `<sup class="accent">${days > 0 ? '+' : ''}${days}</sup>` : ''
  const prefix = inbound ? 'Arr' : 'Dep'
  const terminal = f.r[prefix + ' Terminal']
  const gate = f.r[prefix + ' Gate']
  const location = [terminal && tr('terminal', terminal), gate && tr('gate', gate)]
    .filter(Boolean)
    .join(' / ')
  const label = airportLabel(code)
  return `<span class="endpoint ${inbound ? 'right' : ''}" title="${esc(label)}">
    <span class="schedule-time">${esc(timeLabel(stamp))}${offset}</span>
    <b>${code}</b> <span class="schedule-city">${esc(expanded ? label : localCity(code))}</span>
    ${expanded && Number.isFinite(days) ? `<small>${dateLabel(date)}</small>` : ''}
    ${location ? `<small>${esc(location)}</small>` : ''}
  </span>`
}

export function scheduledRoute(f, expanded = false) {
  const minutes = scheduledMinutes(f)
  return `<span class="scheduled-route">
    ${endpoint(f, false, expanded)}
    <span class="schedule-path">
      ${minutes == null ? '' : duration(minutes)}
      <span class="route-line"></span>
      <small>${f.km == null ? '' : distance(f.km)}</small>
    </span>
    ${endpoint(f, true, expanded)}
  </span>`
}

export function scheduledRow(f) {
  const weekday = shortDays[new Date(f.date).getUTCDay()]
  const carrier = `<span class="scheduled-airline">
    <b>${esc(f.no)}</b><small>${esc(f.company)}</small>
  </span>`
  return btn(
    'detail:' + f.i,
    `<span class="schedule-header">
      ${logo(f.code, true)}${carrier}
      ${f.type ? `<small class="schedule-model">${esc(f.type)}</small>` : ''}
      <span class="schedule-date right">
        ${departureLabel(f)}<small>${weekday}, ${dateLabel(f.date)}</small>
      </span>
      ${icon('right', 17)}
    </span>
    ${scheduledRoute(f)}`,
    'scheduled-row',
  )
}

export function nextFlight() {
  const [next] = state.upcoming
  if (!next) return ''
  const link = tr('upcoming') + ' (' + state.upcoming.length + ')' + icon('right', 15)
  return `<section class="card next-flight">
    <div class="between cardhead">
      <h2>${tr('nextFlight')}</h2>${btn('showUpcoming', link, 'link')}
    </div>
    ${scheduledRow(next)}
  </section>`
}
