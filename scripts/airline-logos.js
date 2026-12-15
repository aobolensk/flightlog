import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { siAeroflot } from 'simple-icons'
import { getAirline, getAssetPath } from 'soaring-symbols'
import brands from '../src/data/airline-brands.json' with { type: 'json' }

// Two subsidiaries share parent branding. PIC also identifies Pacific Airlines.
const aliases = { WMT: 'WZZ', LHX: 'DLH', PIC: 'jetstar-pacific' }
const monochrome = new Set(['UAE', 'KLM', 'WZZ', 'SAS'])

function logo(code) {
  if (code === 'AFL') {
    return siAeroflot.svg.replace('<svg ', `<svg fill="#${siAeroflot.hex}" `)
  }

  const airline = getAirline(aliases[code] ?? code)
  if (!airline) throw new Error(`Missing airline in Soaring Symbols for ${code}`)
  const type = airline.assets.icon ? 'icon' : 'logo'
  const path = getAssetPath(airline, type, { mono: monochrome.has(airline.icao) })
  if (!path) throw new Error(`Missing ${type} for ${code}`)
  const svg = readFileSync(new URL(import.meta.resolve(path)), 'utf8')
  return svg.replaceAll('currentColor', '#fff')
}

mkdirSync('dist/airlines', { recursive: true })
for (const code of Object.keys(brands)) {
  writeFileSync(`dist/airlines/${code}.svg`, logo(code))
}
