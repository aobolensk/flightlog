import { commit } from './logbook.js'
import { prefs } from './state.js'
import { checkSnapshot } from './io/snapshot.js'
import { readPrefs, storage, storePrefs } from './io/storage.js'

const syncKey = 'flightlog.sync'

async function fingerprint(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function snapshot(log, prefs) {
  return log?.rows.length ? { version: 1, log, prefs } : null
}

async function restore(data, expected, signal, canRestore) {
  let changed = false
  let previous
  const saved = await commit((log) => {
    const current = readPrefs()
    if (signal.aborted || !canRestore() || JSON.stringify(snapshot(log, current)) !== expected) {
      changed = true
      return null
    }
    storePrefs(data.prefs)
    previous = current
    return data.log
  })
  if (!saved) {
    if (previous && JSON.stringify(readPrefs()) === JSON.stringify(data.prefs)) storePrefs(previous)
    throw Error(changed ? 'syncChanged' : 'saveError')
  }
  Object.assign(prefs, readPrefs())
}

export async function syncDrive(drive, sub, signal, { canRestore, onRestore, resolution }) {
  const base = JSON.parse(localStorage.getItem(syncKey))
  const files = await drive.list()
  const local = snapshot(await storage(), readPrefs())
  if (!local && !files.length) return { empty: true }
  if (local) checkSnapshot(local)
  const text = JSON.stringify(local)
  const hash = await fingerprint(text)
  const ids = files.map((f) => f.id)
  const single = ids.length === 1
  const sameAccount = base?.sub === sub
  const sameRemote = sameAccount && single && ids[0] === base.id
  const sameLocal = sameAccount && hash === base.hash
  signal.throwIfAborted()
  if (sameRemote && sameLocal) return {}

  if (
    resolution &&
    (resolution.hash !== hash || JSON.stringify(resolution.ids) !== JSON.stringify(ids))
  )
    throw Error('syncChanged')

  async function finish(id, syncedHash) {
    signal.throwIfAborted()
    localStorage.setItem(syncKey, JSON.stringify({ sub, id, hash: syncedHash }))
    // Only remove versions we saw. Concurrent uploads survive.
    for (const old of ids) if (old !== id) await drive.remove(old)
    return {}
  }

  const upload = resolution ? resolution.choice === 'local' : sameRemote || (!ids.length && !base)
  if (local && upload) {
    const id = await drive.create(text)
    return finish(id, hash)
  }

  const selected = resolution?.choice ?? (single && (!local || sameLocal) ? ids[0] : null)
  const copies = []
  for (const file of files) {
    if (selected && file.id !== selected) continue
    const data = checkSnapshot(await drive.read(file.id))
    signal.throwIfAborted()
    const remote = JSON.stringify(data)
    if (!selected && (!single || remote !== text)) {
      copies.push({ ...file, count: data.log.rows.length })
      continue
    }
    if (remote === text) return finish(file.id, hash)
    const remoteHash = await fingerprint(remote)
    await restore(data, text, signal, canRestore)
    onRestore(!local)
    return finish(file.id, remoteHash)
  }
  return { conflict: { hash, ids, local: local?.log.rows.length, copies } }
}
