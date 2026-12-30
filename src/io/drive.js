const files = 'https://www.googleapis.com/drive/v3/files'
const uploads = 'https://www.googleapis.com/upload/drive/v3/files'
const name = 'flightlog.json'

export function drive(accessToken, signal) {
  async function request(url, options = {}) {
    signal.throwIfAborted()
    const response = await fetch(url, {
      ...options,
      headers: { Authorization: 'Bearer ' + accessToken, ...options.headers },
      signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
    })
    if (response.ok || (options.method === 'DELETE' && response.status === 404)) return response
    if (response.status === 401) throw Error('syncExpired')
    if (response.status === 403) throw Error('syncForbidden')
    throw Error('syncError')
  }

  async function list() {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      q: `name = '${name}' and trashed = false`,
      fields: 'nextPageToken,incompleteSearch,files(id,modifiedTime)',
      orderBy: 'modifiedTime desc',
    })
    const found = []
    while (true) {
      const response = await request(files + '?' + params)
      const page = await response.json()
      if (page.incompleteSearch || !Array.isArray(page.files) || page.files.some((f) => !f.id))
        throw Error('syncError')
      found.push(...page.files)
      if (!page.nextPageToken) return found
      params.set('pageToken', page.nextPageToken)
    }
  }

  async function read(id) {
    const response = await request(files + '/' + encodeURIComponent(id) + '?alt=media')
    return response.json()
  }

  async function create(data) {
    const headers = { 'Content-Type': 'application/json' }
    const session = await request(uploads + '?uploadType=resumable', {
      method: 'POST',
      headers: { ...headers, 'X-Upload-Content-Type': 'application/json' },
      body: JSON.stringify({ name, parents: ['appDataFolder'], mimeType: 'application/json' }),
    })
    const url = session.headers.get('Location')
    if (!url?.startsWith(uploads + '?')) throw Error('syncError')
    const response = await request(url, { method: 'PUT', headers, body: data })
    const { id } = await response.json()
    if (typeof id !== 'string' || !id) throw Error('syncError')
    return id
  }

  const remove = (id) => request(files + '/' + encodeURIComponent(id), { method: 'DELETE' })
  return { list, read, create, remove }
}
