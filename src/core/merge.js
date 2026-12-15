import { flight, idKey, keyOf, rawKey, registration } from './flights.js'
import { airportCode } from './directory.js'
import { airlineId } from './airlines.js'

// Keep saved note and track keys in the original CSV spelling.
const routeKey = (r) => rawKey(r, airportCode(r.From), airportCode(r.To), airlineId(r))

export function prepareImport(previousLog, rows) {
  const routeIds = new Map()
  for (const r of [...previousLog.rows, ...rows]) {
    const id = r[idKey]
    if (!id) continue
    const key = routeKey(r)
    if (!routeIds.has(key)) routeIds.set(key, id)
    else if (routeIds.get(key) !== id) routeIds.set(key, null)
  }
  const merge = combine(previousLog, rows, routeIds, false)
  const replace = combine(previousLog, rows, routeIds, true)
  const added = merge.rows.length - previousLog.rows.length
  const updated = replace.rows.length - added
  return { merge, replace, added, updated, canMerge: previousLog.rows.length > 0 }
}

function combine(previousLog, rows, routeIds, replace) {
  const previous = previousLog.rows
  const merged = previous.slice(),
    byId = new Map(),
    byRoute = new Map(),
    used = new Set()
  function index(r, i) {
    if (r[idKey]) byId.set(r[idKey], i)
    const key = routeKey(r)
    if (!byRoute.has(key)) byRoute.set(key, new Set())
    byRoute.get(key).add(i)
  }
  merged.forEach(index)
  for (const r of rows) {
    const id = r[idKey]
    let idx = byId.get(id)
    if (idx === undefined) {
      const key = routeKey(r)
      const candidates = [...(byRoute.get(key) || [])]
      const withoutId = candidates.filter((i) => !merged[i][idKey])
      if (withoutId.length === 1 && (!id || routeIds.get(key) !== null)) idx = withoutId[0]
      else if (!id && candidates.length === 1 && routeIds.get(key) !== null) idx = candidates[0]
    }
    if (idx === undefined) idx = merged.length
    const old = merged[idx]
    if (old) byRoute.get(routeKey(old)).delete(idx)
    // Keep an established identity when a later export omits the Flighty ID.
    const updated = !id && old?.[idKey] ? { ...r, [idKey]: old[idKey] } : r
    merged[idx] = updated
    used.add(idx)
    index(updated, idx)
  }
  const result = { rows: [], tracks: {}, notes: {}, custom: previousLog.custom }
  merged.forEach((r, i) => {
    if (replace && !used.has(i)) return
    result.rows.push(r)
    if (!previous[i]) return
    for (const field of ['tracks', 'notes']) {
      const old = previousLog[field][keyOf(previous[i])]
      if (old?.source === 'adsb') {
        const f = flight(r, i, previousLog)
        if (
          old.tail !== registration(f) ||
          old.start !== f.t[1] ||
          old.end !== f.t[2] ||
          airportCode(previous[i].From) !== f.from ||
          airportCode(previous[i]['Diverted To'] || previous[i].To) !== f.to
        )
          continue
      }
      if (old) result[field][keyOf(r)] = old
    }
  })
  return result
}
