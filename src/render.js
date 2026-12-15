import { prefs, state } from './state.js'
import { matches } from './core/filter.js'
import { upcomingFlights } from './core/upcoming.js'
import { tr } from './i18n.js'
import { $, btn, circle } from './ui/controls.js'
import { icon } from './ui/icons.js'
import { overview } from './views/overview.js'
import { mapHTML } from './ui/map.js'
import { journal } from './views/journal.js'
import { upcoming, itinerary } from './views/upcoming.js'
import { refreshCountdowns } from './ui/schedule.js'
import { statistics } from './views/statistics.js'
import { mapView } from './map/canvas.js'
import { mapData, mapFlights } from './map/routes.js'
import { closeModal } from './ui/modal.js'

export function landingView() {
  if (state.flights.some((flight) => flight.status === 'flown'))
    return { page: 'overview', status: 'flown' }
  if (upcomingFlights(state.flights).length) return { page: 'upcoming', status: 'flown' }
  return { page: 'overview', status: state.flights.length ? 'all' : 'flown' }
}

export function renderItinerary() {
  state.view = state.upcoming.filter((f) => matches(f, state.scheduleFilter))
  state.mainMap?.destroy()
  state.mainMap = null
  if (!$('itinerary')) return
  $('itinerary').innerHTML = itinerary()
  const map = $('itinerary').querySelector('.map')
  if (map) state.mainMap = mapView(map, mapData(state.view))
}

export function refreshSchedule() {
  if (document.hidden) return
  const now = Date.now()
  const flights = upcomingFlights(state.flights, now)
  if (flights.length !== state.upcoming.length) {
    const filter = state.scheduleFilter
    for (const key of ['year', 'code', 'airport']) {
      if (filter[key] && !flights.some((f) => matches(f, { [key]: filter[key] })))
        delete filter[key]
    }
    if (['overview', 'upcoming', 'map'].includes(state.page)) {
      const search = document.activeElement?.id === 'scheduleQuery'
      render()
      if (search) $('scheduleQuery')?.focus({ preventScroll: true })
    } else {
      state.upcoming = flights
    }
  }
  refreshCountdowns(now)
}

export function render() {
  document.documentElement.style.setProperty('--accent', prefs.accent)
  document.documentElement.classList.toggle('light', prefs.theme === 'light')
  state.mainMap?.destroy()
  state.mainMap = null
  state.upcoming = upcomingFlights(state.flights)
  const nav = {
    overview: tr('overview'),
    flights: tr('flights'),
    upcoming: tr('upcoming'),
    stats: tr('stats'),
    map: tr('map'),
  }
  $('header').innerHTML =
    btn('page:overview', `<span class="mark">${icon('plane', 27)}</span>Flightlog`, 'brand') +
    `<nav class="nav">${Object.entries(nav)
      .map(([k, v]) =>
        btn(
          'page:' + k,
          icon(k === 'upcoming' ? 'calendar' : k) + v,
          state.page === k ? 'active' : '',
        ),
      )
      .join('')}</nav>
    <div class="actions">${btn('import', icon('import', 18) + tr('importCSV'), 'btn') + circle('settings', 'gear', tr('settings'))}</div>`
  if (state.page === 'upcoming') {
    $('app').innerHTML = upcoming()
    renderItinerary()
    return
  }
  state.view = state.flights.filter((f) => matches(f))
  if (state.page === 'overview' || state.page === 'map') {
    const flights = mapFlights(state.view, state.upcoming, state.filter, prefs.mapFlights)
    const data = mapData(flights)
    const full = state.page === 'map'
    if (full) state.view = flights
    $('app').innerHTML = full ? mapHTML(data, true) : overview(data)
    state.mainMap = mapView(document.querySelector('.hero .map'), data, (k, v, planned) => {
      if (planned || prefs.mapFlights === 'upcoming') state.filter.status = 'scheduled'
      else if (k === 'airport' && flights.some((f) => [f.from, f.to].includes(v) && !matches(f)))
        state.filter.status = 'all'
      drill(k, v)
    })
  } else {
    $('app').innerHTML = state.page === 'flights' ? journal() : statistics()
  }
}

export function navigate(target) {
  closeModal()
  state.page = target
  state.shown = 50
  render()
  window.scrollTo(0, 0)
}

export function drill(k, v) {
  state.filter[k] = v
  navigate('flights')
}

export function metric(k) {
  if (k === 'flights') {
    navigate('flights')
    return
  }
  state.group =
    {
      airline: 'code',
      aircraft: 'tail',
      routes: 'route',
      distance: 'route',
      time: 'type',
      clock: 'code',
    }[k] || k
  state.secondary = ''
  state.column = state.order = k === 'time' ? 'air' : k === 'distance' ? 'km' : 'count'
  state.descending = true
  navigate('stats')
}
