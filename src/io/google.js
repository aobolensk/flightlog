const emailScope = 'https://www.googleapis.com/auth/userinfo.email'
const driveScope = 'https://www.googleapis.com/auth/drive.appdata'
const identity = () => window.google?.accounts?.oauth2

export function loadGoogle() {
  if (identity()?.initTokenClient) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    const fail = () => {
      clearTimeout(timer)
      script.remove()
      reject(Error('googleLoadError'))
    }
    const timer = setTimeout(fail, 15000)
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timer)
      if (identity()?.initTokenClient) resolve()
      else fail()
    }
    document.head.append(script)
  })
}

function requestToken(clientId, hint, scopes) {
  return new Promise((resolve, reject) => {
    const client = identity().initTokenClient({
      client_id: clientId,
      scope: scopes.join(' '),
      include_granted_scopes: false,
      callback: resolve,
      error_callback(error) {
        if (error?.type === 'popup_failed_to_open') reject(Error('googleBlocked'))
        else if (error?.type === 'popup_closed') reject(Error('googleClosed'))
        else reject(Error('googleError'))
      },
    })
    client.requestAccessToken({ prompt: hint ? '' : 'select_account', login_hint: hint })
  })
}

export async function googleSignIn(clientId, hint, signal, sync = false) {
  const scopes = ['openid', emailScope]
  if (sync) scopes.push(driveScope)
  const token = await requestToken(clientId, hint, scopes)
  signal.throwIfAborted()
  if (token.error && token.error !== 'access_denied') throw Error('googleError')
  if (
    token.error ||
    !token.access_token ||
    !identity().hasGrantedAllScopes(token, ...scopes)
  )
    throw Error(sync ? 'syncDenied' : 'googleDenied')

  const expiresAt = Date.now() + Number(token.expires_in) * 1000
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw Error('googleError')
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + token.access_token },
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    redirect: 'error',
    cache: 'no-store',
  })
  if (!response.ok) throw Error('googleError')
  const { sub, email, email_verified } = await response.json()
  if (
    typeof sub !== 'string' ||
    !sub ||
    typeof email !== 'string' ||
    !email ||
    email_verified !== true ||
    expiresAt <= Date.now()
  )
    throw Error('googleError')
  if (!sync) return { email, expiresAt }
  if (!hint || email !== hint) throw Error('syncAccount')
  return { email, expiresAt, sub, accessToken: token.access_token }
}
