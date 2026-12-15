import { locale, setLanguage, tr } from '../i18n.js'
import { $ } from './controls.js'

export function applyLanguage(code) {
  setLanguage(code)

  document.documentElement.lang = locale
  document.body.dataset.import = tr('importCSV')
  $('toast').hidden = true
}
