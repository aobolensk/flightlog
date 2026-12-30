import assert from 'node:assert/strict'
import test from 'node:test'
import { googleSignIn, loadGoogle } from '../src/io/google.js'

const scope = 'openid https://www.googleapis.com/auth/userinfo.email'
const token = { access_token: 'test-token', expires_in: 3600, scope }
const user = { sub: '123', email: 'pilot@example.com', email_verified: true }

function google(t) {
  const requests = []
  const oauth2 = {
    initTokenClient(config) {
      return { requestAccessToken: (options) => requests.push({ ...config, ...options }) }
    },
    hasGrantedAllScopes: (token, ...scopes) =>
      scopes.every((s) => token.scope.split(' ').includes(s)),
  }
  globalThis.window = { google: { accounts: { oauth2 } } }
  t.after(() => delete globalThis.window)
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(user))
  return { requests, fetch }
}

test('Google sign-in requests email only and returns no token', async (t) => {
  const { requests, fetch } = google(t)
  const before = Date.now()
  const login = googleSignIn('client', '', new AbortController().signal)
  const [request] = requests
  assert.equal(request.client_id, 'client')
  assert.equal(request.scope, scope)
  assert.equal(request.include_granted_scopes, false)
  assert.equal(request.prompt, 'select_account')
  request.callback(token)
  const account = await login
  assert.deepEqual(account, { email: user.email, expiresAt: account.expiresAt })
  assert.ok(account.expiresAt >= before + 3600000 && account.expiresAt <= Date.now() + 3600000)
  const [url, options] = fetch.mock.calls[0].arguments
  assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo')
  assert.equal(options.headers.Authorization, 'Bearer test-token')
  assert.equal(options.cache, 'no-store')
  assert.equal(options.redirect, 'error')
})

test('sync requires app data access and the signed-in account', async (t) => {
  const { requests, fetch } = google(t)
  const syncScope = scope + ' https://www.googleapis.com/auth/drive.appdata'
  function grant(scopes) {
    const login = googleSignIn('client', user.email, new AbortController().signal, true)
    const request = requests.pop()
    assert.equal(request.scope, syncScope)
    assert.equal(request.include_granted_scopes, false)
    request.callback({ ...token, scope: scopes })
    return login
  }
  await assert.rejects(grant(scope), /syncDenied/)
  assert.equal(fetch.mock.callCount(), 0)
  fetch.mock.mockImplementationOnce(async () => Response.json({ ...user, email: 'other@example.com' }))
  await assert.rejects(grant(syncScope), /syncAccount/)
  const account = await grant(syncScope)
  assert.equal(account.sub, user.sub)
  assert.equal(account.accessToken, token.access_token)
})

test('reconnect uses the saved hint and ignores a late grant after cancellation', async (t) => {
  const { requests, fetch } = google(t)
  const controller = new AbortController()
  const login = googleSignIn('client', user.email, controller.signal)
  assert.equal(requests[0].prompt, '')
  assert.equal(requests[0].login_hint, user.email)
  controller.abort()
  requests[0].callback(token)
  await assert.rejects(login, { name: 'AbortError' })
  assert.equal(fetch.mock.callCount(), 0)
})

test('blocked, closed, denied and expired grants never request user info', async (t) => {
  const { requests, fetch } = google(t)
  for (const [type, message] of [
    ['popup_failed_to_open', 'googleBlocked'],
    ['popup_closed', 'googleClosed'],
  ]) {
    const login = googleSignIn('client', '', new AbortController().signal)
    requests.pop().error_callback({ type })
    await assert.rejects(login, { message })
  }
  for (const change of [
    { error: 'access_denied' },
    { access_token: '' },
    { scope: 'openid' },
    { expires_in: 0 },
    { expires_in: 'invalid' },
  ]) {
    const login = googleSignIn('client', '', new AbortController().signal)
    requests.pop().callback({ ...token, ...change })
    await assert.rejects(login)
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('account lookup must succeed and identify a verified email', async (t) => {
  const { requests, fetch } = google(t)
  for (const response of [
    new Response(null, { status: 401 }),
    Response.json({ ...user, email_verified: false }),
    Response.json({ ...user, email_verified: 'false' }),
    Response.json({ ...user, email: '' }),
    Response.json({ ...user, sub: '' }),
  ]) {
    fetch.mock.mockImplementationOnce(async () => response)
    const login = googleSignIn('client', '', new AbortController().signal)
    requests.pop().callback(token)
    await assert.rejects(login, /googleError/)
  }
})

test('a blocked Google script can be retried', async (t) => {
  google(t)
  const api = window.google
  delete window.google
  const scripts = []
  globalThis.document = {
    createElement: () => ({ remove: t.mock.fn() }),
    head: { append: (script) => scripts.push(script) },
  }
  t.after(() => delete globalThis.document)
  const first = loadGoogle()
  scripts[0].onerror()
  await assert.rejects(first, /googleLoadError/)
  assert.equal(scripts[0].remove.mock.callCount(), 1)
  const retry = loadGoogle()
  window.google = api
  scripts[1].onload()
  await retry
  await loadGoogle()
  assert.equal(scripts.length, 2)
})
