import { readLog, storage, storePrefs } from './io/storage.js'
import { notify } from './ui/modal.js'
import { tr } from './i18n.js'
import { blank, routeColors, state } from './state.js'
import { flight } from './core/flights.js'
import { unique } from './core/aggregate.js'
import { demoRows } from './core/demo.js'

let pendingWrite = Promise.resolve()
let onSave

export function watchSaves(handler) {
  onSave = handler
}

export function savePrefs() {
  try {
    storePrefs()
    onSave?.()
  } catch {
    notify(tr('prefsError'))
  }
}

export function commit(update) {
  const write = pendingWrite.then(async () => {
    try {
      const data = await storage((saved) => update(saved ?? blank()))
      if (!data) return false
      state.log = data
      state.demo = false
      rebuild()
      onSave?.()
      return true
    } catch {
      notify(tr('saveError'))
      return false
    }
  })
  pendingWrite = write.catch(() => {})
  return write
}

export function rebuild() {
  state.flights = state.log.rows
    .map((row, i) => flight(row, i, state.log))
    .sort((a, b) => b.date.localeCompare(a.date) || b.plan[0].localeCompare(a.plan[0]))
  state.airlineColors = new Map(
    unique(state.flights.map((f) => f.code)).map((k, i) => [
      k,
      routeColors[i % routeColors.length],
    ]),
  )
}

export async function loadLog() {
  try {
    const saved = await readLog()

    if (saved) {
      state.log = saved
      state.demo = false
    }
  } catch {
    notify(tr('readError'))
  }
  if (state.demo) state.log.rows = demoRows()
  rebuild()
}
