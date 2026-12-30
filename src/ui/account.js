import { loadGoogle, googleSignIn } from '../io/google.js'
import { tr } from '../i18n.js'
import { esc } from '../escape.js'
import { storeGoogleEmail, watchGoogleEmail } from '../io/storage.js'
import { notify } from './modal.js'
import { $, btn } from './controls.js'

let clientId, email, pending, error, expiryTimer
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
  }
  $('googleAccount').hidden = false
  if (!ready && !loading && !error) connectGoogle()
  else renderAccount()
}

function renderAccount() {
  const panel = $('googleAccount')
  if (!panel) return
  let action = ''
  if (loading) action = `<small>${tr('googleLoading')}</small>`
  else if (pending)
    action = `<div class="between"><small>${tr('googleSigningIn')}</small>${btn('googleCancel', tr('cancel'), 'link')}</div>`
  else if (Date.now() >= expiresAt) {
    const label = !ready ? 'googleRetry' : email ? 'googleReconnect' : 'googleSignIn'
    action = btn('googleConnect', tr(label), 'btn')
  }
  panel.innerHTML = `
    ${email ? `<div class="between"><b class="note">${esc(email)}</b>${btn('googleSignOut', tr('signOut'), 'link')}</div>` : ''}
    ${error ? `<small class="bad">${tr(error)}</small>` : ''}
    ${action}
    <small>${tr('googleLocal')}</small>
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

export async function connectGoogle() {
  if (!clientId || pending || loading || Date.now() < expiresAt) return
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
    const account = await googleSignIn(clientId, email, controller.signal)
    if (pending !== controller) return
    rememberEmail(account.email)
    expiresAt = account.expiresAt
    expiryTimer = setTimeout(() => {
      expiresAt = 0
      renderAccount()
    }, expiresAt - Date.now())
  } catch (e) {
    if (pending !== controller) return
    error = ['googleBlocked', 'googleClosed', 'googleDenied'].includes(e.message)
      ? e.message
      : 'googleError'
  }
  pending = null
  renderAccount()
}

export function disconnectGoogle(signOut) {
  pending?.abort()
  pending = null
  error = ''
  clearTimeout(expiryTimer)
  expiresAt = 0
  if (signOut) rememberEmail('')
  renderAccount()
}
