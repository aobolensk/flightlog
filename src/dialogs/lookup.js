import { closeModal, modal, notify } from '../ui/modal.js'
import { tr } from '../i18n.js'
import { archiveSource, btn } from '../ui/controls.js'
import { icon } from '../ui/icons.js'
import { state } from '../state.js'
import { eligible, fetchBatch, matchTrack } from '../io/archive.js'
import { flight, keyOf, registration } from '../core/flights.js'
import { commit } from '../logbook.js'
import { render } from '../render.js'
import { details } from './details.js'

export function lookupDialog(list) {
  modal(
    tr('findTracks'),
    `<b>${tr('eligible')} (${list.length})</b><p>${tr('lookupInfo')}</p><small>${archiveSource}</small>
    ${btn('fetchTracks:' + (list.length === 1 ? list[0].i : 'all'), icon('download', 16) + tr('findTracks') + ' (' + list.length + ')', 'btn primary')}`,
  )
}

export async function lookupTracks(list, detailIndex) {
  if (!list.length) return
  const detailKey = list.find((f) => f.i === detailIndex)?.key
  modal(
    tr('findTracks'),
    `<p>${tr('lookingUp')}</p><progress id="lookupProgress"></progress>
    <small>${archiveSource}</small>${btn('close', tr('cancel'), 'btn')}`,
  )
  const controller = (state.activeLookup = new AbortController())
  const matches = new Map()
  let failed = false
  try {
    for (let i = 0; i < list.length; i += 75) {
      const batch = list.slice(i, i + 75)

      const groups = await fetchBatch(batch, controller)

      for (const f of batch) {
        const match = matchTrack(f, groups.get(registration(f)) || [])
        if (match) matches.set(f.key, { flight: f, track: match })
      }
    }
  } catch {
    failed = true
  }
  if (controller !== state.activeLookup) return
  let found = 0
  if (matches.size) {
    const saved = await commit((log) => {
      if (controller !== state.activeLookup) return null
      const tracks = { ...log.tracks }
      for (const [i, row] of log.rows.entries()) {
        const match = matches.get(keyOf(row))
        if (!match) continue
        const current = flight(row, i, log)
        if (!eligible(current) || !sameFlight(current, match.flight)) continue
        tracks[current.key] = match.track
        found++
      }
      return found ? { ...log, tracks } : null
    })
    if (saved) render()
    if (controller !== state.activeLookup) return
    if (!saved && found) {
      closeModal()
      return
    }
  }
  state.activeLookup = null
  const detail = state.flights.find((f) => f.key === detailKey)
  if (detail) details(detail.i)
  else closeModal()
  notify(tr('foundTracks', found, list.length) + (failed ? ' ' + tr('archiveError') : ''))
}

function sameFlight(current, previous) {
  const sameAirport = (a, b) => a[2] === b[2] && a[3] === b[3]
  return (
    current.from === previous.from &&
    current.to === previous.to &&
    registration(current) === registration(previous) &&
    current.t[1] === previous.t[1] &&
    current.t[2] === previous.t[2] &&
    sameAirport(current.a, previous.a) &&
    sameAirport(current.b, previous.b)
  )
}
