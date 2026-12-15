// node scripts/airlines.js optd_airline_best_known_so_far.csv optd_airline_no_longer_valid.csv chap3_section_3.html airlines.dat
import { readFileSync, writeFileSync } from 'node:fs'
import { listAirlines } from 'soaring-symbols'
import brands from '../src/data/airline-brands.json' with { type: 'json' }
import { csvTable } from '../src/io/csv.js'

const read = (file) => readFileSync(file, 'utf8')
const [current, historical, faa, openFlights] = process.argv.slice(2)
const rows = []
for (const file of [current, historical]) {
  for (const line of read(file).trimEnd().split(/\r?\n/).slice(1)) {
    const [id, , from, until, icao, iata, , name, , , , type] = line.split('^')
    if (iata.startsWith('*')) continue
    rows.push({ id, icao, iata, name, from, until, type })
  }
}

for (const [icao, [iata, name]] of Object.entries(brands)) {
  const row = rows.find((r) => r.icao === icao && (r.iata === iata || r.name === name))
  if (row) row.name = name
  else rows.push({ icao, iata, name, id: icao, from: '', until: '' })
}

// Prefer passenger airlines when several operators share a ticket code.
const service = (r) => Number(['C', 'D', 'F', 'G', 'R'].includes(r.type))
rows.sort(
  (a, b) =>
    (b.until || '9999').localeCompare(a.until || '9999') ||
    service(a) - service(b) ||
    b.from.localeCompare(a.from),
)

const directory = new Map()
const known = new Map()
const names = new Set()
const normalized = (name) =>
  name
    .normalize('NFD')
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
function add({ id, icao, iata, name, from, until }) {
  const code = icao || iata
  const identity = [icao, iata, normalized(name)].join('|')
  if (names.has(identity)) return
  names.add(identity)
  const key = !code || known.has(code) ? code + '@' + id : code
  const fields = [iata, name]
  if (from || until) fields.push(from, until)
  directory.set(key, fields)
  for (const alias of [icao, iata].filter(Boolean)) {
    if (!known.has(alias)) known.set(alias, [])
    known.get(alias).push({ icao, iata, name })
  }
}

for (const row of rows) add(row)
for (const { icao, iata, name, slug } of listAirlines()) add({ icao, iata, name, id: slug })
const operators = new Map()
for (const [row] of read(faa).matchAll(/<tr\b[^>]*>.*?<\/tr>/gs)) {
  const [code, name] = [...row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs)].map(([, cell]) =>
    cell
      .replace(/<[^>]+>/g, '')
      .replaceAll('&amp;', '&')
      .trim(),
  )
  if (/^[A-Z]{3}$/.test(code) && name) operators.set(code, name)
}
if (!operators.size) throw Error('Missing FAA operator table')

const older = csvTable(read(openFlights)).map(([id, name, , two, three]) => ({
  id,
  name,
  iata: /^[A-Z0-9]{2}$/.test(two) ? two : '',
  icao: /^[A-Z]{3}$/.test(three) ? three : '',
}))
const byIcao = Map.groupBy(older, (row) => row.icao)
// Use the FAA assignment before adding other names found under a reused code.
for (const [icao, name] of operators) {
  if (known.has(icao)) continue
  const match = byIcao
    .get(icao)
    ?.find((r) => r.iata && normalized(name).includes(normalized(r.name)))
  add(match || { icao, iata: '', name })
}
for (const row of older) {
  const { icao, iata, name } = row
  if (!icao && !iata) continue
  const entries = known.get(icao || iata) || []
  const duplicate = entries.some((r) => {
    if (iata && iata !== r.iata) return false
    const a = normalized(r.name)
    const b = normalized(name)
    return a.startsWith(b) || b.startsWith(a)
  })
  if (!duplicate) add(row)
}

const lines = [...directory].map(
  ([key, fields]) => `  ${JSON.stringify(key)}: ${JSON.stringify(fields)}`,
)
writeFileSync('src/data/airlines.json', '{\n' + lines.join(',\n') + '\n}\n')
