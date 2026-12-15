import { state } from '../state.js'
import { sorts, statuses, tr } from '../i18n.js'
import { btn, drop } from '../ui/controls.js'
import { flightList } from '../ui/flight-list.js'
import { chips, heading, searchField } from '../ui/navigation.js'

export function results() {
  const data = state.view.slice()
  if (state.sort === 'old') data.reverse()
  else if (state.sort !== 'new') {
    const k = { distance: 'km', time: 'air', delay: 'delay' }[state.sort]
    data.sort((a, b) => (b[k] ?? -Infinity) - (a[k] ?? -Infinity))
  }
  return `<div class="between cardhead"><h2>${tr('flights')} (${data.length})</h2>${drop('sort', sorts, state.sort, tr('sort'))}</div>${flightList(data.slice(0, state.shown))}${data.length > state.shown ? btn('more', tr('more'), 'btn') : ''}`
}

export function journal() {
  return `<div class="wrapbox">${heading(tr('journal'))}
    <div class="stack"><div class="toolbar">${searchField('query', state.filter.q)}
    ${drop('status', statuses, state.filter.status, tr('flightStatus'))}</div>
    ${chips() ? `<div class="row wrap">${chips()}${btn('reset', tr('resetAll'), 'link')}</div>` : ''}
    <section class="card wide" id="results">${results()}</section></div></div>`
}
