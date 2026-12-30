import { drill, landingView, metric, navigate, render, renderItinerary } from './render.js'
import { closeModal, confirmAction, notify } from './ui/modal.js'
import { layers, metricMenu, settings } from './dialogs/settings.js'
import { airlines } from './dialogs/airlines.js'
import { applyImport, importMenu, loadFile } from './dialogs/import.js'
import { $ } from './ui/controls.js'
import { lookupDialog, lookupTracks } from './dialogs/lookup.js'
import { blank, defaultMetrics, initial, prefs, state } from './state.js'
import { eligible } from './io/archive.js'
import { tr } from './i18n.js'
import { commit, rebuild, savePrefs } from './logbook.js'
import { coords, details, setTrack } from './dialogs/details.js'
import { exportMenu, exportRows, gpxFile, tableCSV } from './dialogs/export.js'
import { filters } from './dialogs/filters.js'
import { pivots } from './core/statistics.js'
import { results } from './views/journal.js'
import { readTrack } from './io/tracks.js'
import { applyLanguage } from './ui/language.js'
import { connectGoogle, disconnectGoogle, syncNow } from './ui/account.js'
import { matches } from './core/filter.js'
import { keyOf } from './core/flights.js'

function resetFilters() {
  state.filter = initial()
  state.scheduleFilter = {}
  state.shown = 50
  render()
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.repeat || e.isComposing || $('modal').open)
    return
  e.preventDefault()
  resetFilters()
})

document.addEventListener('click', async (e) => {
  const button = e.target.closest('[data-action]')
  if (!button) return
  const [action, k, v] = button.dataset.action.split(':')
  switch (action) {
    case 'page':
      navigate(k)
      break
    case 'showUpcoming':
      state.scheduleFilter = {}
      navigate('upcoming')
      break
    case 'scheduleMap':
      state.scheduleMapOpen = !state.scheduleMapOpen
      button.setAttribute('aria-expanded', String(state.scheduleMapOpen))
      break
    case 'close':
      closeModal()
      break
    case 'settings':
      settings()
      break
    case 'googleConnect':
      await connectGoogle()
      break
    case 'syncStart':
      await connectGoogle(true, (firstLog) => {
        applyLanguage(prefs.language)
        if (firstLog) {
          const { page, status } = landingView()
          state.filter = { ...initial(), status }
          state.scheduleFilter = {}
          state.page = page
          state.shown = 50
        }
        render()
        if ($('modal').open && $('googleAccount')) settings()
      })
      break
    case 'syncNow':
    case 'syncKeep':
      await syncNow(k)
      break
    case 'syncStop':
    case 'googleCancel':
    case 'googleSignOut':
      disconnectGoogle(action === 'googleSignOut')
      break
    case 'airlines':
      airlines()
      break
    case 'airline':
      state.filter = { ...initial(), status: 'all', code: decodeURIComponent(k) }
      navigate('flights')
      break
    case 'import':
      importMenu()
      break
    case 'choose':
      $('csvInput').click()
      break
    case 'lookupOne':
      lookupDialog([state.current])
      break
    case 'lookupAll':
      lookupDialog(state.flights.filter(eligible))
      break
    case 'fetchTracks':
      await lookupTracks(
        k === 'all' ? state.flights.filter(eligible) : [state.flights.find((f) => f.i === +k)],
        k === 'all' ? null : +k,
      )
      break
    case 'apply':
      await applyImport(k)
      break
    case 'replace':
      confirmAction(tr('replaceTitle'), tr('replaceWarning'), 'apply:replace', tr('replaceAction'))
      break
    case 'clearData':
      confirmAction(tr('eraseTitle'), tr('eraseWarning'), 'erase', tr('delete'))
      break
    case 'erase':
      disconnectGoogle(true)
      if (await commit(blank)) {
        state.filter = initial()
        state.scheduleFilter = {}
        prefs.presets = {}
        savePrefs()
        navigate('overview')
      }
      break
    case 'detail':
      details(+k)
      break
    case 'coords':
      coords(k)
      break
    case 'saveNote': {
      const key = state.current.key
      const note = $('notes').value
      if (
        await commit((log) => {
          if (!log.rows.some((row) => keyOf(row) === key)) return null
          return { ...log, notes: { ...log.notes, [key]: note } }
        })
      ) {
        render()
        notify(tr('noteSaved'))
      }
      break
    }
    case 'track':
      $('gpxInput').click()
      break
    case 'dropTrack':
      confirmAction(tr('removeTitle'), tr('removeInfo'), 'clearTrack', tr('remove'))
      break
    case 'clearTrack':
      await setTrack(null)
      break
    case 'gpx': {
      const f = state.current
      gpxFile(`${f.date}-${f.from}-${f.to}`, [f])
      break
    }
    case 'gpxLog':
    case 'gpxAll':
      gpxFile('Flightlog', action === 'gpxLog' ? state.flights : state.view)
      break
    case 'export':
      exportMenu()
      break
    case 'csvOut':
      exportRows()
      break
    case 'tablecsv':
      tableCSV()
      break
    case 'fit':
      state.mainMap.fit()
      break
    case 'zoom':
      state.mainMap.zoom(k === 'in' ? 1.5 : 1 / 1.5)
      break
    case 'layers':
      layers()
      break
    case 'filters':
      filters()
      break
    case 'anyStatus':
      state.filter.status = 'all'
      render()
      break
    case 'reset':
      closeModal()
      resetFilters()
      break
    case 'clear':
      if (k === 'status') state.filter.status = 'flown'
      else delete state.filter[k]
      render()
      break
    case 'drill':
      drill(k, decodeURIComponent(v))
      break
    case 'pivot': {
      const row = pivots()[+k]
      if (state.secondary) state.filter[state.secondary] = row.second
      drill(state.group, row.value)
      break
    }
    case 'order':
      state.descending = k === state.order ? !state.descending : k !== 'label'
      state.order = k
      render()
      break
    case 'more':
      state.shown += 50
      $('results').innerHTML = results()
      break
    case 'preset':
      state.filter = { ...Object.values(prefs.presets)[+k] }
      closeModal()
      render()
      break
    case 'removePreset':
      delete prefs.presets[Object.keys(prefs.presets)[+k]]
      savePrefs()
      filters()
      break
    case 'theme':
    case 'accent':
      prefs[action] = k
      savePrefs()
      render()
      settings()
      break
    case 'metrics':
      metricMenu()
      break
    case 'standard':
      prefs.metrics = defaultMetrics.slice()
      savePrefs()
      metricMenu()
      render()
      break
    case 'metric':
      metric(k)
      break
  }
})
document.addEventListener('change', async (e) => {
  const el = e.target,
    { set, map, metric } = el.dataset
  if (el.id === 'lookupOnImport') {
    if (state.staged) state.staged.lookup = el.checked
    return
  }
  if (el.id === 'csvInput' || el.id === 'gpxInput') {
    const file = el.files[0]
    el.value = ''
    if (!file) return
    if (el.id === 'csvInput') await loadFile(file)
    else {
      const key = state.current?.key
      if (!key) return
      const dialog = $('modal').firstElementChild
      const demo = state.demo
      try {
        const text = await file.text()
        if (state.demo === demo) await setTrack(readTrack(text, file.name), key, dialog)
      } catch (err) {
        notify(err.message)
      }
    }
    return
  }
  if (set) {
    if (set.startsWith('schedule-')) {
      const field = set.slice('schedule-'.length)
      state.scheduleFilter[field] = field === 'year' ? el.value.replace(/^y/, '') : el.value
      render()
      return
    }
    switch (set) {
      case 'language':
        applyLanguage(el.value)
        savePrefs()
        rebuild()
        render()
        settings()
        return
      case 'year':
        state.filter.year = el.value.replace(/^y/, '')
        break
      case 'status':
        state.filter.status = el.value
        break
      case 'sort':
        state.sort = el.value
        break
      case 'group':
        state.group = el.value
        if (state.secondary === state.group) state.secondary = ''
        break
      case 'secondary':
        state.secondary = el.value
        break
      case 'column':
        state.column = state.order = el.value
        state.descending = true
        break
      case 'chartKey':
        state.chartKey = el.value
        break
      default:
        prefs[set] = el.value
        savePrefs()
    }
    state.shown = 50
    render()
    if (set === 'unit' || set === 'threshold') settings()
  } else if (map) {
    prefs[map] = el.checked
    savePrefs()
    render()
  } else if (metric) {
    const arr = el.checked ? [...prefs.metrics, metric] : prefs.metrics.filter((k) => k !== metric)
    prefs.metrics = arr
    savePrefs()
    render()
  }
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'scheduleQuery') {
    state.scheduleFilter.q = e.target.value
    renderItinerary()
    return
  }
  if (e.target.id !== 'query') return
  state.filter.q = e.target.value
  state.view = state.flights.filter((f) => matches(f))
  state.shown = 50
  $('results').innerHTML = results()
})
$('modal').addEventListener('cancel', (e) => {
  e.preventDefault()
  closeModal()
})
$('modal').addEventListener('click', (e) => {
  if (e.target !== $('modal')) return
  const b = e.target.getBoundingClientRect()
  if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
    closeModal()
})
document.addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('Files')) return
  e.preventDefault()
  document.body.classList.add('drag')
})
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('drag')
})
document.addEventListener('drop', (e) => {
  e.preventDefault()
  document.body.classList.remove('drag')
  loadFile(e.dataTransfer.files[0])
})
