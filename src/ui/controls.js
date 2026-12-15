import { esc } from '../escape.js'
import { icon } from './icons.js'
import { carrier } from '../core/directory.js'

export const $ = (id) => document.getElementById(id)

export const btn = (act, body, cls = '', tip = '') =>
  `<button type="button" class="${cls}" data-action="${esc(act)}" ${tip ? `title="${esc(tip)}" aria-label="${esc(tip)}"` : ''}>${body}</button>`
export const circle = (act, k, label, cls = '') => btn(act, icon(k), 'circle ' + cls, label)
const options = (pairs, sel = '') =>
  Object.entries(pairs)
    .sort(([a], [b]) => Number(b === '' || b === 'all') - Number(a === '' || a === 'all'))
    .map(
      ([v, l]) =>
        `<option value="${esc(v)}" ${v === String(sel) ? 'selected' : ''}>${esc(l)}</option>`,
    )
    .join('')
export const drop = (name, pairs, sel, label, k) =>
  `<label class="drop">${k ? icon(k, 16) : ''}<span>${esc(pairs[sel])}</span>${icon('down', 15)}<select aria-label="${label}" data-set="${name}">${options(pairs, sel)}</select></label>`
export const tabs = (name, pairs, sel) =>
  `<div class="tabs">${Object.entries(pairs)
    .map(([k, v]) => btn(name + ':' + k, esc(v), sel === k ? 'active' : ''))
    .join('')}</div>`

export function selectField(k, label, choices, value) {
  return `<label class="field">${label}<select name="${k}">${options(choices, value)}</select></label>`
}

export const prop = (label, v) => `<div><small>${esc(label)}</small><b>${esc(v ?? '-')}</b></div>`

export const logo = (code, sm = false) => {
  const [iata, name, bg, src] = carrier(code)
  return `<span class="airlogo ${sm ? 'sm' : ''}" style="--color:${bg}" title="${esc(name)}">${src ? `<img alt="" src="${src}">` : esc(iata || '?')}</span>`
}

export const archiveSource = `<a href="https://www.adsb.lol/docs/open-data/historical" rel="noreferrer" target="_blank">adsb.lol</a> / <a href="https://github.com/ClickHouse/adsb.exposed" rel="noreferrer" target="_blank">adsb.exposed</a> / <a href="https://opendatacommons.org/licenses/odbl/1-0/" rel="noreferrer" target="_blank">ODbL 1.0</a>`
