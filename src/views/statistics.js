import { prefs, state } from '../state.js'
import { deltaLabel, dimensions, distance, duration, tableColumns, tr } from '../i18n.js'
import { onTime, pivots } from '../core/statistics.js'
import { btn, drop, logo, prop } from '../ui/controls.js'
import { average, total } from '../core/aggregate.js'
import { icon } from '../ui/icons.js'
import { esc } from '../escape.js'
import { chips, heading } from '../ui/navigation.js'
import { activity, records, summary, topList } from '../ui/dashboard.js'
import { empty } from '../ui/flight-list.js'

function punctuality() {
  const arrivals = state.view.filter((f) => f.delay != null),
    delayed = arrivals.filter((f) => f.delay >= prefs.threshold)
  return `<section class="card stack"><div class="between"><h2>${tr('punctuality')}</h2><b class="good">${arrivals.length ? onTime(state.view) + '%' : '-'}</b></div>
    <div class="track punctuality"><i style="--width:${onTime(state.view) || 0}%"></i></div>
    <div class="props">
      ${prop(tr('onTime'), arrivals.length - delayed.length) + prop(tr('delayedBy', prefs.threshold), delayed.length)}
      ${prop(tr('avgDep'), deltaLabel(average(state.view, 'late'))) + prop(tr('avgArr'), deltaLabel(average(state.view, 'delay')))}
      ${
        prop(
          tr('totalDelayed'),
          arrivals.length
            ? duration(
                total(
                  arrivals.filter((f) => f.delay > 0),
                  'delay',
                ),
              )
            : '-',
        ) +
        prop(
          tr('timeSaved'),
          arrivals.length
            ? duration(
                -total(
                  arrivals.filter((f) => f.delay < 0),
                  'delay',
                ),
              )
            : '-',
        )
      }
    </div><small>${tr('thresholdInfo', prefs.threshold, arrivals.length, state.view.length)}</small>
  </section>`
}

function clockStats() {
  const known = state.view.filter((f) => f.air != null),
    block = state.view.filter((f) => f.block != null)
  const speed = known.filter((f) => f.km != null && f.air > 0)
  return `<section class="card stack"><h2>${tr('timeDist')}</h2>
    <div class="props">
      ${prop(tr('airTime') + ' (' + known.length + ')', known.length ? duration(total(known, 'air')) : '-') + prop(tr('gateToGate') + ' (' + block.length + ')', block.length ? duration(total(block, 'block')) : '-')}
      ${prop(tr('avgAir'), duration(average(state.view, 'air'))) + prop(tr('avgDistance'), distance(average(state.view, 'km')))}
      ${prop(tr('avgOut'), duration(average(state.view, 'taxiOut'))) + prop(tr('avgIn'), duration(average(state.view, 'taxiIn')))}
      ${prop(tr('speed'), speed.length ? distance((total(speed, 'km') * 60) / total(speed, 'air')) + tr('perHour') : '-') + prop(tr('planGate'), duration(total(state.view, 'planned')))}
    </div><small>${tr('distanceInfo')}</small></section>`
}

function pivotTable() {
  const rows = pivots()
  const secondaryDims = { '': tr('noBreakdown'), ...dimensions }
  delete secondaryDims[state.group]
  return `<section class="card stack pivot"><div class="between wrap"><h2>${tr('pivot')}</h2>${btn('tablecsv', icon('download', 16) + ' CSV', 'btn')}</div>
    <div class="toolbar">${drop('group', dimensions, state.group, tr('groupBy'))} ${drop('secondary', secondaryDims, state.secondary, tr('breakdown'))}
    <div class="table-display"><small>${tr('measure')}</small>${drop('column', Object.fromEntries(Object.entries(tableColumns).slice(1)), state.column, tr('column'))}</div></div>
    <div class="tablewrap"><table><thead><tr>${Object.entries(tableColumns)
      .map(
        ([k, v]) =>
          `<th class="${k === state.column ? 'visible' : ''}">${btn('order:' + k, v + (k === state.order ? `<span class="${state.descending ? '' : 'ascending'}">${icon('down', 14)}</span>` : ''))}</th>`,
      )
      .join('')}</tr></thead>
    <tbody>${rows
      .map(
        (g, i) =>
          `<tr class="table-row" data-action="pivot:${i}"><td>${btn('pivot:' + i, (state.group === 'code' ? logo(g.value, true) : '') + esc(g.label), '', g.title)}</td>${Object.entries(
            {
              count: g.count,
              km: g.items.some((f) => f.km != null) ? distance(g.km) : '-',
              air: g.items.some((f) => f.air != null) ? duration(g.air) : '-',
              delay: deltaLabel(g.delay),
              onTime: g.onTime == null ? '-' : g.onTime + '%',
            },
          )
            .map(([k, v]) => `<td class="${k === state.column ? 'visible' : ''}">${v}</td>`)
            .join('')}</tr>`,
      )
      .join('')}</tbody></table></div>
    <small>${tr('pivotInfo')}</small></section>`
}

export function statistics() {
  return `<div class="wrapbox">${heading(tr('stats'))}<div class="stack stats">
    ${chips() || state.filter.q ? `<div class="row wrap">${chips()}${state.filter.q ? btn('clear:q', esc(state.filter.q) + icon('close', 15), 'chip') : ''}${btn('reset', tr('resetAll'), 'link')}</div>` : ''}
    ${summary()}${state.view.length ? pivotTable() + `<div class="cols">${activity() + punctuality() + clockStats() + topList() + records()}</div>` : empty()}</div></div>`
}
