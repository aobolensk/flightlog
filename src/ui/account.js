import { loadGoogle, googleSignIn } from '../io/google.js'
import { drive } from '../io/drive.js'
import { syncDrive } from '../sync.js'
import { watchSaves } from '../logbook.js'
import { locale, tr } from '../i18n.js'
import { esc } from '../escape.js'
import { storeGoogleEmail, watchGoogleEmail } from '../io/storage.js'
import { notify } from './modal.js'
import { $, btn } from './controls.js'

const signInErrors = ['googleBlocked', 'googleClosed', 'googleDenied', 'syncDenied', 'syncAccount']
const syncErrors = ['syncExpired', 'syncForbidden', 'syncChanged', 'syncInvalid', 'saveError']

let clientId, email, pending, error, expiryTimer, session
let expiresAt = 0
let loading = false
let ready = false

export function setupAccount() {
  const id = document.querySelector('meta[name="google-client-id"]')?.content.trim()
  if (!id || id === '$GOOGLE_CLIENT_ID' || location.protocol === 'file:') return
  if (!clientId) {
    clientId = id
    email = watchGoogleEmail((value) => {
      email = value
      disconnectGoogle(false)
    })
    watchSaves(scheduleSync)
    window.addEventListener('online', scheduleSync)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) scheduleSync()
    })
  }
  $('googleAccount').hidden = false
  if (!ready && !loading && !error) connectGoogle()
  else renderAccount()
}

function conflictControls({ local, copies }) {
  const remote = copies.map(({ modifiedTime, count }, i) => {
    const date = new Date(modifiedTime).toLocaleString(locale)
    return btn('syncKeep:' + i, tr('syncRemote', count, esc(date)), 'btn')
  })
  return `<p>${tr(copies.length ? 'syncConflict' : 'syncNew')}</p>
    ${local ? btn('syncKeep:local', tr('syncLocal', local), 'btn') : ''}
    ${remote.join('')}`
}

function syncControls({ busy, conflict, last, empty }) {
  if (busy) return `<small>${tr('syncBusy')}</small>`
  if (conflict) return conflictControls(conflict)
  let status = ''
  if (empty) status = tr('syncEmpty')
  else if (last) status = tr('syncLast', last.toLocaleTimeString(locale))
  return `${status ? `<small>${status}</small>` : ''}${btn('syncNow', tr('syncNow'), 'btn')}`
}

function accountControls() {
  if (loading) return `<small>${tr('googleLoading')}</small>`
  if (pending)
    return `<div class="between"><small>${tr('googleSigningIn')}</small>${btn('googleCancel', tr('cancel'), 'link')}</div>`
  if (session) return syncControls(session) + btn('syncStop', tr('syncStop'), 'link')

  let action = ''
  if (Date.now() >= expiresAt) {
    const label = !ready ? 'googleRetry' : email ? 'googleReconnect' : 'googleSignIn'
    action = btn('googleConnect', tr(label), 'btn')
  }
  if (email && ready) action += btn('syncStart', tr('syncStart'), 'btn primary')
  return action
}

function renderAccount() {
  const panel = $('googleAccount')
  if (!panel) return
  panel.innerHTML = `
    ${email ? `<div class="between"><b class="note">${esc(email)}</b>${btn('googleSignOut', tr('signOut'), 'link')}</div>` : ''}
    ${error ? `<small class="bad">${tr(error)}</small>` : ''}
    ${accountControls()}
    ${session?.conflict ? '' : `<small>${tr(session ? 'syncInfo' : 'googleLocal')}</small>`}
    <div class="divider"></div>`
}

function rememberEmail(value) {
  email = value
  try {
    storeGoogleEmail(value)
  } catch {
    notify(tr('prefsError'))
  }
}

function scheduleSync() {
  if (!session || session.conflict) return
  clearTimeout(session.timer)
  session.timer = setTimeout(() => syncNow(), 1000)
}

export async function syncNow(keep) {
  const current = session
  if (!current) return
  if (current.busy) {
    current.queued = true
    return
  }
  let resolution
  if (current.conflict) {
    if (keep == null) return
    const choice = keep === 'local' ? keep : current.conflict.copies[+keep]?.id
    resolution = { ...current.conflict, choice }
    current.conflict = null
  }
  const signal = current.controller.signal
  const canRestore = () => !$('modal').open || !!$('googleAccount')
  current.busy = true
  error = ''
  renderAccount()
  try {
    const result = await syncDrive(current.drive, current.sub, signal, {
      canRestore,
      onRestore: current.onRestore,
      resolution,
    })
    if (current !== session) return
    current.conflict = result.conflict
    current.empty = result.empty
    if (result.conflict) {
      if (!$('modal').open || !$('googleAccount')) notify(tr('syncReview'))
    } else current.last = new Date()
  } catch (e) {
    if (current !== session) return
    if (e.message === 'syncExpired') disconnectGoogle(false)
    error = syncErrors.includes(e.message) ? e.message : 'syncError'
  } finally {
    current.busy = false
    if (session === current && current.queued) {
      current.queued = false
      scheduleSync()
    }
    renderAccount()
  }
}

export async function connectGoogle(sync = false, onRestore) {
  if (!clientId || pending || loading || session || (!sync && Date.now() < expiresAt)) return
  error = ''
  if (!ready) {
    loading = true
    renderAccount()
    try {
      await loadGoogle()
      ready = true
    } catch {
      error = 'googleLoadError'
    }
    loading = false
    renderAccount()
    return
  }

  const controller = (pending = new AbortController())
  renderAccount()
  try {
    const account = await googleSignIn(clientId, email, controller.signal, sync)
    if (pending !== controller) return
    rememberEmail(account.email)
    expiresAt = account.expiresAt
    clearTimeout(expiryTimer)
    expiryTimer = setTimeout(() => {
      if (sync) {
        disconnectGoogle(false)
        error = 'syncExpired'
        if (!$('modal').open || !$('googleAccount')) notify(tr(error))
      }
      expiresAt = 0
      renderAccount()
    }, expiresAt - Date.now())
    if (sync) {
      session = {
        controller,
        sub: account.sub,
        drive: drive(account.accessToken, controller.signal),
        onRestore,
        poll: setInterval(() => {
          if (!document.hidden) syncNow()
        }, 60000),
      }
    }
  } catch (e) {
    if (pending !== controller) return
    error = signInErrors.includes(e.message) ? e.message : 'googleError'
  }
  pending = null
  renderAccount()
  if (session) await syncNow()
}

export function disconnectGoogle(signOut) {
  pending?.abort()
  pending = null
  session?.controller.abort()
  clearInterval(session?.poll)
  clearTimeout(session?.timer)
  session = null
  error = ''
  clearTimeout(expiryTimer)
  expiresAt = 0
  if (signOut) rememberEmail('')
  renderAccount()
}
