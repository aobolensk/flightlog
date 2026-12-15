import { modal, notify } from '../ui/modal.js'
import { statuses, tr } from '../i18n.js'
import { esc } from '../escape.js'
import { icon } from '../ui/icons.js'
import { parseCSV } from '../io/csv.js'
import { blank, initial, state } from '../state.js'
import { prepareImport } from '../core/merge.js'
import { flight, keyOf } from '../core/flights.js'
import { eligible } from '../io/archive.js'
import { unique } from '../core/aggregate.js'
import { airport } from '../core/directory.js'
import { $, btn, prop } from '../ui/controls.js'
import { commit } from '../logbook.js'
import { landingView, navigate, render } from '../render.js'
import { isUpcoming } from '../core/upcoming.js'
import { lookupTracks } from './lookup.js'

let latestRead = 0

export function importMenu(error = '') {
  modal(
    tr('importTitle'),
    `${error ? `<p class="bad">${esc(error)}</p>` : ''}
    <button class="dropzone" data-action="choose">${icon('import', 34)}<b>${tr('choose')}</b><small>${tr('drag')}</small></button>
    <p>${tr('importHelp')}</p>
    <small>${tr('importPrivacy')}</small>`,
  )
}

export async function loadFile(file) {
  if (!file) return
  const read = ++latestRead
  state.staged = null
  try {
    if (!/\.csv$/i.test(file.name)) throw Error(tr('extension'))
    const text = await file.text()
    if (read !== latestRead) return
    const rows = parseCSV(text)
    const { replace, merge, added, updated, canMerge } = prepareImport(
      state.demo ? blank() : state.log,
      rows,
    )
    state.staged = { rows, canMerge, lookup: false }
    const data = replace.rows.map((row, i) => flight(row, i, replace))
    const available = data.filter(eligible).length
    const missing = unique(data.flatMap((f) => [f.from, f.to]).filter((a) => !airport(a)))
    const now = Date.now()
    const totals = new Map()
    for (const f of data) {
      const key = isUpcoming(f, now) ? 'upcoming' : f.status
      totals.set(key, (totals.get(key) || 0) + 1)
    }
    const counts = Object.entries({ ...statuses, upcoming: tr('upcomingFlights') })
      .filter(([k]) => totals.has(k))
      .map(([k, v]) => [v, totals.get(k)])
    modal(
      tr('preview'),
      `<p class="note">${esc(file.name)}</p><div class="props">
      ${prop(tr('newFlights'), added) + prop(tr('matches'), updated) + counts.map(([k, n]) => prop(k, n)).join('')}
      </div>${rows.length > data.length ? `<small>${tr('duplicates', rows.length - data.length)}</small>` : ''}
      ${missing.length ? `<small class="bad">${tr('missing', missing.join(', '))}</small>` : ''}
      <small>${tr('importFilter')}</small>
      ${available ? `<label class="row"><input type="checkbox" id="lookupOnImport"><b>${tr('findTracks')} (${available})</b></label><small>${tr('lookupInfo')}</small>` : ''}
      ${
        canMerge
          ? `<p>${tr('mergeInfo')}</p>
        ${btn('apply:merge', tr('merge') + ' (' + merge.rows.length + ')', 'btn primary')}
        ${btn('replace', tr('replace') + ' (' + replace.rows.length + ')', 'btn')}`
          : btn('apply:replace', tr('import') + ' (' + data.length + ')', 'btn primary')
      }
      ${btn('choose', tr('otherFile'), 'link')}`,
    )
  } catch (e) {
    if (read === latestRead) importMenu(e.message)
  }
}

export async function applyImport(mode) {
  const staged = state.staged
  if (!staged) return
  const { rows, canMerge, lookup } = staged
  const dialog = $('modal').firstElementChild
  let imported
  if (
    await commit((log) => {
      if (state.staged !== staged) return null
      const { replace, merge } = prepareImport(log, rows)
      imported = new Set(replace.rows.map(keyOf))
      return mode === 'replace' && canMerge ? replace : merge
    })
  ) {
    const samePreview =
      state.staged === staged && $('modal').open && $('modal').firstElementChild === dialog
    if (state.staged === staged) state.staged = null
    if (samePreview) {
      const { page, status } = landingView()
      state.filter = { ...initial(), status }
      state.scheduleFilter = {}
      state.sort = 'new'
      navigate(page)
    } else render()
    notify(tr('saved') + ' ' + state.flights.length)
    if (samePreview && lookup)
      await lookupTracks(state.flights.filter((f) => imported.has(f.key) && eligible(f)))
  }
}
