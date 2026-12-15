import { state } from '../state.js'
import { tr } from '../i18n.js'
import { btn } from '../ui/controls.js'
import { icon } from '../ui/icons.js'
import { empty, flightList } from '../ui/flight-list.js'
import { mapHTML } from '../ui/map.js'
import { activity, records, summary, topList } from '../ui/dashboard.js'
import { nextFlight } from '../ui/schedule.js'

function recent() {
  const title = state.filter.status === 'flown' ? tr('recent') : tr('flights')
  const all = btn('page:flights', tr('allFlights') + ' ' + icon('right', 15), 'link')
  return `<section class="card recent">
    <div class="between cardhead"><h2>${title}</h2>${all}</div>
    ${flightList(state.view.slice(0, 5))}
  </section>`
}

export function overview(map) {
  const dashboard = state.view.length
    ? `<div class="dashboard">
        <div class="stack">${nextFlight() + recent() + records()}</div>
        <div class="stack">${activity() + topList()}</div>
      </div>`
    : nextFlight() + empty()
  return mapHTML(map) + `<div class="wrapbox overview">${summary()}${dashboard}</div>`
}
