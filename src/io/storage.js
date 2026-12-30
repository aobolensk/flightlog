import { defaults, prefs } from '../state.js'
import russian from '../locales/ru.json' with { type: 'json' }

let db
const logStorageKey = 'flightlog.data'
const googleEmailKey = 'flightlog.googleEmail'

export function watchGoogleEmail(onChange) {
  window.addEventListener('storage', (event) => {
    if (event.key === googleEmailKey || event.key === null) onChange(event.newValue || '')
  })
  try {
    return localStorage.getItem(googleEmailKey) || ''
  } catch {
    return ''
  }
}

export function storeGoogleEmail(email) {
  if (email) localStorage.setItem(googleEmailKey, email)
  else localStorage.removeItem(googleEmailKey)
}

export function loadPrefs() {
  try {
    Object.assign(prefs, readPrefs())
  } catch {}
}

export function readPrefs() {
  const saved = { ...defaults, ...JSON.parse(localStorage.getItem('flightlog.prefs')) }
  for (const preset of Object.values(saved.presets)) {
    for (const key of ['early', 'oneHourPlus', 'short', 'medium', 'long', 'veryLong']) {
      const field = key === 'early' || key === 'oneHourPlus' ? 'punctuality' : 'range'
      if (preset[field] === russian.messages[key]) preset[field] = key
    }
  }
  return saved
}

export function storePrefs(value = prefs) {
  localStorage.setItem('flightlog.prefs', JSON.stringify(value))
}

export async function readLog() {
  try {
    db = await new Promise((resolve, reject) => {
      const r = indexedDB.open('Flightlog', 1)
      r.onupgradeneeded = () => r.result.createObjectStore('log')
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
  } catch {
    db = undefined
  }

  const saved = await storage()
  if (!db || saved != null) return saved
  let raw
  try {
    raw = localStorage.getItem(logStorageKey)
  } catch {
    return saved
  }
  const fallback = JSON.parse(raw)
  if (fallback == null) return saved

  let recovered
  try {
    recovered = await storage((current) => current ?? fallback)
  } catch {
    db = undefined
    return fallback
  }
  if (recovered === fallback) {
    try {
      if (localStorage.getItem(logStorageKey) === raw) localStorage.removeItem(logStorageKey)
    } catch {}
  }
  return recovered
}

export async function storage(update) {
  if (!db) {
    const current = JSON.parse(localStorage.getItem(logStorageKey))
    if (!update) return current
    const result = update(current)
    if (result != null && result !== current)
      localStorage.setItem(logStorageKey, JSON.stringify(result))
    return result
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction('log', update ? 'readwrite' : 'readonly')
    const store = tx.objectStore('log')
    const request = store.get('data')
    let result
    let updateError
    request.onsuccess = () => {
      const current = request.result
      try {
        result = update ? update(current) : current
        if (update && result != null && result !== current) store.put(result, 'data')
      } catch (error) {
        updateError = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(updateError ?? tx.error)
  })
}
