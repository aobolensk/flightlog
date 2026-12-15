const timeFormats = new Map()

export function utc(s, zone) {
  if (!s) return null
  if (/[zZ]|[+-]\d\d:?\d\d$/.test(s)) return Date.parse(s)
  if (!zone) return null
  try {
    if (!timeFormats.has(zone))
      timeFormats.set(
        zone,
        new Intl.DateTimeFormat('sv-SE', {
          timeZone: zone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23',
        }),
      )
    const fmt = timeFormats.get(zone),
      target = Date.parse(s + 'Z')
    let value = target
    for (let i = 0; i < 3; i++) {
      const parts = Object.fromEntries(fmt.formatToParts(value).map((p) => [p.type, p.value]))
      const local = Date.UTC(
        parts.year,
        parts.month - 1,
        parts.day,
        parts.hour,
        parts.minute,
        parts.second,
      )
      const error = Math.floor(target / 1000) * 1000 - local
      if (!error) return value
      value += error
    }
  } catch {}
  return null
}
export const mins = (a, b) =>
  a == null || b == null || !Number.isFinite(b - a) ? null : Math.round((b - a) / 60000)
export const elapsed = (a, b) => (a != null && b != null && b >= a ? (b - a) / 60000 : null)
