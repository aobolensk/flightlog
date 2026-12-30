import { prefs, routeColors, state } from '../state.js'
import { eligible } from '../io/archive.js'
import { modal } from '../ui/modal.js'
import { setupAccount } from '../ui/account.js'
import { languages, metrics, tr } from '../i18n.js'
import { $, archiveSource, btn, drop, selectField, tabs } from '../ui/controls.js'
import { icon } from '../ui/icons.js'
import { unique } from '../core/aggregate.js'

export function settings() {
  const missingTracks = state.flights.filter(eligible).length
  modal(
    tr('settings'),
    `<div id="googleAccount" class="stack" aria-live="polite" hidden></div>
    <div class="between"><b>${tr('language')}</b>${drop('language', languages, prefs.language, tr('language'))}</div>
    <div class="between"><b>${tr('appearance')}</b>${tabs('theme', { dark: tr('dark'), light: tr('light') }, prefs.theme)}</div>
    <div class="stack"><b>${tr('accent')}</b><div class="row wrap">${routeColors.map((c) => `<button class="swatch ${prefs.accent === c ? 'selected' : ''}" data-action="accent:${c}" aria-label="${tr('color')} ${c}" style="--color:${c}">${prefs.accent === c ? icon('check') : ''}</button>`).join('')}</div></div>
    <div class="between"><b>${tr('threshold')}</b>${drop('threshold', Object.fromEntries([5, 10, 15, 30].map((n) => [n, n + ' ' + tr('minute')])), prefs.threshold, tr('threshold'))}</div>
    <div class="between"><b>${tr('distance')}</b>${drop('unit', { km: tr('kilometers'), mi: tr('miles'), nm: tr('nautical') }, prefs.unit, tr('units'))}</div>
    ${btn('metrics', icon('overview') + ' ' + tr('metrics') + ' ' + icon('right', 16), 'choice')}
    ${btn('layers', icon('layers') + ' ' + tr('layers') + ' ' + icon('right', 16), 'choice')}
    ${btn('airlines', icon('airline') + ' ' + tr('allAirlines') + ' ' + icon('right', 16), 'choice')}
    <div class="divider"></div>
    <div class="between"><h3>${tr('log')}</h3><small>${state.demo ? tr('demo') : tr('inBrowser') + ' / ' + state.flights.length}</small></div>
    ${btn('import', icon('import') + ' ' + tr('importCSV'), 'btn primary')}
    ${btn('export', icon('download') + ' ' + tr('exportSelection'), 'btn')}
    ${!state.demo && missingTracks ? btn('lookupAll', icon('download', 16) + ' ' + tr('findTracks') + ' (' + missingTracks + ')', 'btn') : ''}
    ${state.demo ? '' : btn('clearData', tr('deleteLog'), 'link danger')}
    <small>${tr('storageInfo')}</small>
    <details><summary>${tr('sources')}</summary><div class="stack small">
      <p>${tr('method')}</p>
      <p>${tr('adsb')} / ${archiveSource}</p>
      <p>${tr('mapInfo')}</p>
      <p>${tr('map')} <a target="_blank" rel="noreferrer" href="https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/">NASA Earth Observatory, Black Marble 2016</a>, <a target="_blank" rel="noreferrer" href="https://github.com/topojson/world-atlas">Natural Earth</a>.</p>
      <p>${tr('directories')} <a target="_blank" rel="noreferrer" href="https://github.com/mborsetti/airportsdata">airportsdata</a>, <a target="_blank" rel="noreferrer" href="https://soaringsymbols.org/">Soaring Symbols</a> ${tr('and')} <a target="_blank" rel="noreferrer" href="https://simpleicons.org/">Simple Icons</a>. ${tr('trademarks')}</p>
      <p>${tr('airlines')} / <a target="_blank" rel="noreferrer" href="https://www.faa.gov/air_traffic/publications/atpubs/cnt_html/chap3_section_3.html">FAA</a>, <a target="_blank" rel="noreferrer" href="https://github.com/opentraveldata/opentraveldata">OpenTravelData</a> (<a target="_blank" rel="noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), <a target="_blank" rel="noreferrer" href="https://openflights.org/data.php">OpenFlights</a> / <a target="_blank" rel="noreferrer" href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a></p>
      <p><a target="_blank" rel="noreferrer" href="https://www.topografix.com/GPX/1/1/">GPX 1.1</a></p>
    </div></details>`,
  )
  setupAccount()
}

export function layers() {
  const controls = { lights: tr('night'), borders: tr('borders'), labels: tr('labels') }
  modal(
    tr('layers'),
    `${selectField('mapFlights', tr('mapFlights'), { both: tr('mapBoth'), past: tr('mapPast'), upcoming: tr('mapFuture') }, prefs.mapFlights)}
    ${selectField('color', tr('routeColors'), { single: tr('accent'), code: tr('byAirline'), delay: tr('byArrivalDelay'), density: tr('density') }, prefs.color)}
    ${Object.entries(controls)
      .map(
        ([k, v]) =>
          `<label class="between">${v}<input type="checkbox" data-map="${k}" ${prefs[k] ? 'checked' : ''}></label>`,
      )
      .join('')}
    <small>${tr('lineInfo')}</small>
    ${btn('close', tr('done'), 'btn primary')}`,
  )
  for (const field of $('modal').querySelectorAll('select')) field.dataset.set = field.name
}

export function metricMenu() {
  const keys = unique([...prefs.metrics, ...Object.keys(metrics)])
  modal(
    tr('metrics'),
    `<small>${tr('metricHelp')}</small>
    ${keys.map((k) => `<label class="between">${metrics[k]}<input type="checkbox" data-metric="${k}" ${prefs.metrics.includes(k) ? 'checked' : ''}></label>`).join('')}
    <div class="between">${btn('standard', tr('default'), 'btn') + btn('close', tr('done'), 'btn primary')}</div>`,
  )
}
