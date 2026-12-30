import { distance, num, tr } from '../i18n.js'
import { densityScale } from '../map/routes.js'
import { periods } from './navigation.js'
import { prefs, state } from '../state.js'
import { btn, circle } from './controls.js'
import { icon } from './icons.js'
import { total } from '../core/aggregate.js'

export const canvasHTML = () =>
  `<div class="map"><canvas aria-label="${tr('mapLabel')}"></canvas><div class="maplabel" hidden></div></div>`

function legend({ max, upcoming }, full) {
  const planned = upcoming
    ? `<span class="planned-key">${tr('upcoming')} ${num(upcoming)}</span>`
    : ''
  const density =
    prefs.color === 'density' && max
      ? `<span class="density-key">${tr('perDirection')}
      <span class="density-scale">1
        <i style="background:${max === 1 ? densityScale[0] : 'linear-gradient(to right,' + densityScale.join(',') + ')'}"></i>
        ${max > 1 ? num(max) : ''}</span></span>`
      : ''
  if (!full) return planned || density ? `<div class="key">${planned}${density}</div>` : ''
  const delay =
    prefs.color === 'delay'
      ? `<span class="good">${tr('under', prefs.threshold)}</span>
       <span class="bad">${tr('atLeast', prefs.threshold)}</span><span>${tr('gray')}</span>`
      : ''
  return `<div class="key">${icon('flights', 17)} ${tr('flightTotal')} ${state.view.length}
    <b>${distance(total(state.view, 'km'))}</b>${planned}${density}${delay}
    ${btn('export', icon('download', 16) + ' ' + tr('export'), 'link')}
  </div>`
}

export function mapHTML(data, full = false) {
  const sizeToggle = full
    ? circle('page:overview', 'close', tr('closeMap'))
    : circle('page:map', 'expand', tr('expand'))
  return `<section class="hero ${full ? 'fullmap' : ''}">
    ${canvasHTML()}
    <div class="wrapbox mapbar">
      <div>
        <h1>${full ? tr('flightMap') : tr('myFlights')}</h1>
        <div class="row period">${periods()}</div>
        ${state.demo ? btn('import', tr('demo'), 'demo', tr('upload')) : ''}
      </div>
      <div class="controls">
        ${sizeToggle}
        ${circle('layers', 'layers', tr('layers'))}
        <div class="group">
          ${btn('zoom:in', icon('plus'), '', tr('zoomIn'))}
          ${btn('zoom:out', icon('minus'), '', tr('zoomOut'))}
        </div>
        ${circle('fit', 'locate', tr('fit'), 'recenter')}
      </div>
    </div>
    ${legend(data, full)}
  </section>`
}
