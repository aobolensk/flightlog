import { tr } from '../i18n.js'

export function csvTable(input) {
  const text = input.replace(/^\uFEFF/, '').trimEnd()
  const delim = text.split(/[\r\n]/, 1)[0].includes(';') ? ';' : ','
  const table = []
  let row = [],
    cell = '',
    quote = false
  for (let i = 0; i <= text.length; i++) {
    const c = text[i]
    if (c === '"') {
      if (quote && text[i + 1] === '"') {
        cell += '"'
        i++
      } else quote = !quote
    } else if (!quote && (c === delim || c === '\n' || c === '\r' || c === undefined)) {
      row.push(cell.trim())
      cell = ''
      if (c !== delim) {
        if (row.some(Boolean)) table.push(row)
        row = []
        if (c === '\r' && text[i + 1] === '\n') i++
      }
    } else cell += c
  }
  if (quote) throw Error(tr('csvQuote'))
  return table
}

export function validFlightRow(r) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(r.Date) &&
    Number.isFinite(Date.parse(r.Date)) &&
    new Date(r.Date).toISOString().slice(0, 10) === r.Date &&
    [r.From, r.To, r['Diverted To'] || r.To].every((v) => /^[A-Z0-9]{3,4}$/.test(v))
  )
}

export function parseCSV(input) {
  const table = csvTable(input)
  const names = table.shift() || []
  if (
    !['Date', 'Airline', 'Flight', 'From', 'To'].every((k) => names.includes(k)) ||
    new Set(names).size !== names.length
  )
    throw Error(tr('csvFormat'))
  if (!table.length) throw Error(tr('csvEmpty'))
  if (
    names.includes('Distance km') &&
    (names.includes('Air min') || names.includes('Scheduled min')) &&
    !names.includes('Landing (Actual)')
  )
    throw Error(tr('csvReport'))
  return table.map((values, i) => {
    const r = Object.fromEntries(names.map((k, j) => [k, values[j] || '']))
    for (const k of ['Airline', 'From', 'To', 'Diverted To']) r[k] = (r[k] || '').toUpperCase()
    if (values.length !== names.length || !validFlightRow(r)) throw Error(tr('csvRow', i + 1))
    return r
  })
}

export function encodeCSV(rows) {
  const escapeCell = (v) => {
    if (typeof v === 'number') v = Math.round(v * 100) / 100
    const text = String(v ?? '')
    return (
      '"' +
      (/^[=+@\-\t\r]/.test(text) && typeof v !== 'number' ? "'" : '') +
      text.replaceAll('"', '""') +
      '"'
    )
  }
  return '\uFEFF' + rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')
}
