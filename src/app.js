import './events.js'
import { loadBackground } from './map/background.js'
import { loadPrefs } from './io/storage.js'
import { applyLanguage } from './ui/language.js'
import { prefs, state } from './state.js'
import { loadLog } from './logbook.js'
import { landingView, refreshSchedule, render } from './render.js'

async function start() {
  loadBackground()
  loadPrefs()
  applyLanguage(prefs.language)
  await loadLog()
  const { page, status } = landingView()
  state.page = page
  state.filter.status = status
  render()
  setInterval(refreshSchedule, 30000)
  document.addEventListener('visibilitychange', refreshSchedule)
}

window.addEventListener('DOMContentLoaded', start)
