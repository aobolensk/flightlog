import assert from 'node:assert/strict'
import test from 'node:test'
import { blank, defaults, prefs, state } from '../src/state.js'
import { storage, storePrefs } from '../src/io/storage.js'
import { drive } from '../src/io/drive.js'
import { syncDrive } from '../src/sync.js'

function snapshot(note) {
  const log = blank()
  log.rows.push({
    Date: '2025-01-21',
    Airline: 'SIA',
    Flight: '9001',
    From: 'SIN',
    To: 'SYD',
    'Flight Flighty ID': 'f1',
  })
  log.notes.f1 = note
  log.tracks.f1 = [
    [
      [1, 2],
      [3, 4],
    ],
  ]
  log.custom.SIN = ['Singapore', 'SG', 104, 1, 'Asia/Singapore', '', 'Changi']
  return {
    version: 1,
    log,
    prefs: { ...defaults, theme: 'light', presets: { Home: { from: 'SIN' } } },
  }
}

function setup(t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const original = { ...state }
  const savedPrefs = { ...prefs }
  const saved = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => saved.get(key) ?? null,
      setItem: (key, value) => saved.set(key, value),
    },
  })
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
    Object.assign(state, original)
    Object.assign(prefs, savedPrefs)
  })
  const files = new Map()
  let counter = 0
  const remote = {
    list: async () => Array.from(files.keys(), (id) => ({ id })),
    read: async (id) => structuredClone(files.get(id)),
    create: async (text) => {
      const id = 'file' + ++counter
      files.set(id, JSON.parse(text))
      return id
    },
    remove: async (id) => files.delete(id),
  }
  const controller = new AbortController()
  const onRestore = t.mock.fn()
  const sync = (resolution, sub = '123') =>
    syncDrive(remote, sub, controller.signal, { canRestore: () => true, onRestore, resolution })
  return { files, remote, sync, controller, onRestore }
}

test('sync ignores demo data and restores the log and preferences from Drive', async (t) => {
  const { files, sync, onRestore } = setup(t)
  state.log = snapshot('demo').log
  assert.ok((await sync()).empty)
  assert.equal(files.size, 0)
  const copy = snapshot('remote')
  files.set('first', copy)
  await sync()
  assert.equal(onRestore.mock.callCount(), 1)
  assert.deepEqual(await storage(), copy.log)
  assert.deepEqual(prefs, copy.prefs)
  assert.equal(state.demo, false)
  assert.equal(state.flights[0].key, 'f1')
  await sync()
  assert.deepEqual([...files.keys()], ['first'])
  storePrefs({ ...prefs, language: 'de' })
  await sync()
  assert.equal(files.size, 1)
  assert.equal(files.get('file1').prefs.language, 'de')
})

test('offline edits pause sync and stale conflict choices cannot overwrite newer data', async (t) => {
  const { files, sync } = setup(t)
  await storage(() => snapshot('original').log)
  await sync()
  assert.equal(files.get('file1').log.notes.f1, 'original')
  await storage(() => snapshot('offline').log)
  files.clear()
  files.set('second', snapshot('elsewhere'))
  const { conflict } = await sync()
  assert.equal(conflict.local, 1)
  assert.equal((await storage()).notes.f1, 'offline')
  assert.equal(files.get('second').log.notes.f1, 'elsewhere')
  files.set('third', snapshot('newer'))
  await assert.rejects(sync({ ...conflict, choice: 'local' }), /syncChanged/)
  const fresh = await sync()
  assert.equal(fresh.conflict.copies.length, 2)
  await sync({ ...fresh.conflict, choice: 'third' })
  assert.equal((await storage()).notes.f1, 'newer')
  assert.deepEqual([...files.keys()], ['third'])
})

test('new accounts require a choice before reusing a previously synced log', async (t) => {
  const { files, sync } = setup(t)
  await storage(() => snapshot('private').log)
  await sync()
  files.clear()
  const { conflict } = await sync(undefined, '456')
  assert.ok(conflict)
  assert.equal(files.size, 0)
  await sync({ ...conflict, choice: 'local' }, '456')
  assert.equal(files.size, 1)
})

test('failed and simultaneous uploads leave other copies intact', async (t) => {
  const { files, remote, sync } = setup(t)
  await storage(() => snapshot('old').log)
  await sync()
  await storage(() => snapshot('new').log)
  const create = remote.create
  remote.create = async () => {
    throw Error('offline')
  }
  await assert.rejects(sync(), /offline/)
  assert.equal(files.get('file1').log.notes.f1, 'old')
  remote.create = async (data) => {
    files.set('parallel', snapshot('concurrent'))
    return create(data)
  }
  await sync()
  assert.equal(files.get('parallel').log.notes.f1, 'concurrent')
  assert.equal(files.get('file2').log.notes.f1, 'new')
  assert.ok((await sync()).conflict)
})

test('sync checks for edits during download and stops on sign-out', async (t) => {
  const { files, remote, sync, controller } = setup(t)
  files.set('first', snapshot('remote'))
  remote.read = async () => {
    await storage(() => snapshot('new local').log)
    return files.get('first')
  }
  await assert.rejects(sync(), /syncChanged/)
  assert.equal((await storage()).notes.f1, 'new local')
  remote.read = async () => {
    controller.abort()
    return files.get('first')
  }
  await assert.rejects(sync(), { name: 'AbortError' })
  assert.equal((await storage()).notes.f1, 'new local')
})

test('invalid Drive data never replaces a saved log', async (t) => {
  const { files, sync } = setup(t)
  await storage(() => snapshot('safe').log)
  await sync()
  files.clear()
  for (const change of [
    (s) => (s.version = 2),
    (s) => (s.log.rows[0].From = '<tag>'),
    (s) => (s.log.tracks.f1[0][0][0] = 500),
    (s) => (s.prefs.unit = 'bad'),
    (s) => (s.log.notes = null),
  ]) {
    const data = snapshot('broken')
    change(data)
    files.set('bad', data)
    await assert.rejects(sync(), /syncInvalid/)
    assert.equal((await storage()).notes.f1, 'safe')
  }
})

test('Drive scopes requests to app data and rejects unexpected upload destinations', async (t) => {
  const api = drive('example', new AbortController().signal)
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ files: [] }))
  await api.list()
  const [url, options] = fetch.mock.calls[0].arguments
  assert.equal(new URL(url).searchParams.get('spaces'), 'appDataFolder')
  assert.equal(options.headers.Authorization, 'Bearer example')
  assert.equal(options.redirect, 'error')
  fetch.mock.mockImplementationOnce(
    async () => new Response(null, { headers: { Location: 'https://other.example/upload' } }),
  )
  await assert.rejects(api.create('private'), /syncError/)
  assert.equal(fetch.mock.callCount(), 2)
  assert.deepEqual(JSON.parse(fetch.mock.calls[1].arguments[1].body).parents, ['appDataFolder'])
  fetch.mock.mockImplementationOnce(async () => new Response(null, { status: 401 }))
  await assert.rejects(api.list(), /syncExpired/)
})
