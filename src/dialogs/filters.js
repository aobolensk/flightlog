import { grouped } from '../core/statistics.js'
import { prefs, state } from '../state.js'
import { dimensions, filterNames, locale, statuses, tr } from '../i18n.js'
import { $, btn, selectField } from '../ui/controls.js'
import { esc } from '../escape.js'
import { closeModal, modal, notify } from '../ui/modal.js'
import { icon } from '../ui/icons.js'
import { savePrefs } from '../logbook.js'
import { render } from '../render.js'

export function filters() {
  const pairs = (k) =>
    Object.fromEntries(
      grouped(state.flights, k)
        .sort((a, b) => a.label.localeCompare(b.label, locale))
        .map((g) => [g.value, g.label]),
    )
  const dimensionsUI = [
    'code',
    'airport',
    'country',
    'type',
    'tail',
    'seat',
    'reason',
    'cabin',
    'punctuality',
    'route',
    'month',
    'weekday',
    'hour',
    'from',
    'to',
    'range',
    'pair',
  ]
  const choices = (k) =>
    selectField(k, dimensions[k], { '': tr('all'), ...pairs(k) }, state.filter[k])
  const field = (k, type) =>
    `<label class="field">${filterNames[k]}<input name="${k}" type="${type}" ${type === 'number' ? 'min="0"' : ''} value="${esc(state.filter[k] || '')}"></label>`
  modal(
    tr('filters'),
    `<form id="filters" class="stack">
    ${
      Object.keys(prefs.presets).length
        ? `<div class="row wrap">${Object.keys(prefs.presets)
            .map(
              (name, i) =>
                `<span class="chip">${btn('preset:' + i, esc(name))}${btn('removePreset:' + i, icon('close', 14), '', tr('removePreset'))}</span>`,
            )
            .join('')}</div>`
        : ''
    }
    <div class="cols">${selectField('status', tr('status'), statuses, state.filter.status) + selectField('year', tr('year'), { all: tr('allTime'), ...pairs('year') }, state.filter.year)}
    ${field('start', 'date') + field('end', 'date')}</div>
    ${field('q', 'search')}
    <div class="cols">${dimensionsUI.slice(0, 6).map(choices).join('')}</div>
    <details ${dimensionsUI.slice(6).some((k) => state.filter[k]) || state.filter.minAir || state.filter.maxAir ? 'open' : ''}><summary>${tr('conditions')}</summary>
      <div class="cols">${field('minAir', 'number') + field('maxAir', 'number') + dimensionsUI.slice(6).map(choices).join('')}</div></details>
    <label class="field">${tr('savePreset')}<input name="preset" placeholder="${tr('presetHint')}" maxlength="40"></label>
    <div class="between">${btn('reset', tr('reset'), 'btn')}<button class="btn primary">${tr('apply')}</button></div></form>`,
  )
  $('filters').onsubmit = (e) => {
    e.preventDefault()
    const { preset, ...vals } = Object.fromEntries(new FormData(e.target))
    if (
      (vals.start && vals.end && vals.start > vals.end) ||
      (vals.minAir && vals.maxAir && +vals.minAir > +vals.maxAir)
    ) {
      notify(tr('rangeError'))
      return
    }
    state.filter = Object.fromEntries(Object.entries(vals).filter(([, v]) => v))
    if (preset.trim()) {
      prefs.presets = { ...prefs.presets, [preset.trim()]: { ...state.filter } }
      savePrefs()
    }
    closeModal()
    state.shown = 50
    render()
  }
}
