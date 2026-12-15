import { airline, airlineDirectory } from '../core/airlines.js'
import { esc } from '../escape.js'
import { locale, num, tr } from '../i18n.js'
import { state } from '../state.js'
import { $, btn, logo } from '../ui/controls.js'
import { icon } from '../ui/icons.js'
import { modal } from '../ui/modal.js'

function row({ id, icao, iata, name, from, until }, count) {
  const years = until && from ? from.slice(0, 4) + ' - ' + until.slice(0, 4) : ''
  const codes = [iata && 'IATA ' + iata, icao && 'ICAO ' + icao, years].filter(Boolean).join(' / ')
  const label = `${logo(id, true)}<span class="grow">${esc(name)}<small>${esc(codes)}</small></span>`
  if (!count) return `<div class="airline-row">${label}</div>`
  return btn(
    'airline:' + encodeURIComponent(id),
    label + `<b>${num(count)}</b>` + icon('right', 15),
    'airline-row',
  )
}

export function airlines() {
  const counts = new Map()
  const entries = airlineDirectory.slice()
  for (const f of state.flights) {
    const id = f.code || '?'
    if (!counts.has(id) && !airline(id)) entries.push({ id, name: f.company })
    counts.set(id, (counts.get(id) || 0) + 1)
  }
  const collator = new Intl.Collator(locale, { sensitivity: 'base' })
  entries.sort(
    (a, b) => (counts.get(b.id) || 0) - (counts.get(a.id) || 0) || collator.compare(a.name, b.name),
  )

  modal(
    tr('allAirlines'),
    `
    <div class="between">
      <label class="search grow">${icon('search')}<input type="search" id="airlineQuery" aria-label="${tr('search')}" placeholder="${tr('search')} / IATA, ICAO"></label>
      <small id="airlineCount" aria-live="polite"></small>
    </div>
    <div id="airlineResults"><div id="airlineRows"></div><button type="button" class="btn" id="moreAirlines">${tr('more')}</button></div>`,
  )
  const input = $('airlineQuery')
  const list = $('airlineResults')
  const rows = $('airlineRows')
  const more = $('moreAirlines')
  let matches, offset
  function append() {
    const page = matches.slice(offset, offset + 100)
    rows.insertAdjacentHTML('beforeend', page.map((r) => row(r, counts.get(r.id))).join(''))
    offset += page.length
    more.hidden = offset === matches.length
  }
  function search() {
    const query = input.value.trim().toUpperCase()
    const exact = (r) => Number(r.icao === query || r.iata === query)
    const terms = query.split(/\s+/)
    matches = query
      ? entries
          .filter((r) => {
            const text = [r.icao, r.iata, r.name].join(' ').toUpperCase()
            return terms.every((term) => text.includes(term))
          })
          .sort((a, b) => exact(b) - exact(a))
      : entries
    $('airlineCount').textContent = num(matches.length)
    rows.textContent = matches.length ? '' : tr('noData')
    list.scrollTop = 0
    offset = 0
    append()
  }
  input.oninput = search
  more.onclick = append
  list.onscroll = () => {
    if (!more.hidden && list.scrollTop + list.clientHeight >= list.scrollHeight - 200) append()
  }
  search()
}
