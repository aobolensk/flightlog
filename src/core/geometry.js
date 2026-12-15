export const rad = Math.PI / 180
export const wrapLon = (n) => ((((n + 180) % 360) + 360) % 360) - 180
export const point = (a) => [a[2], a[3]]

export function angle([x, y], [u, v]) {
  const h =
    Math.sin(((v - y) * rad) / 2) ** 2 +
    Math.cos(y * rad) * Math.cos(v * rad) * Math.sin(((u - x) * rad) / 2) ** 2
  return 2 * Math.asin(Math.sqrt(Math.min(1, h)))
}

export function arc(a, b) {
  const [x, y] = a.map((v) => v * rad),
    d = angle(a, b)
  const dx = (b[0] - a[0]) * rad,
    v = b[1] * rad
  const bearing = Math.atan2(
    Math.sin(dx) * Math.cos(v),
    Math.cos(y) * Math.sin(v) - Math.sin(y) * Math.cos(v) * Math.cos(dx),
  )
  const steps = Math.max(32, Math.ceil((d * 6371) / 35))
  return Array.from({ length: steps + 1 }, (_, i) => {
    if (!i) return a
    if (i === steps) return b
    const t = (d * i) / steps
    const lat = Math.asin(Math.sin(y) * Math.cos(t) + Math.cos(y) * Math.sin(t) * Math.cos(bearing))
    const lon =
      x +
      Math.atan2(
        Math.sin(bearing) * Math.sin(t) * Math.cos(y),
        Math.cos(t) - Math.sin(y) * Math.sin(lat),
      )
    return [wrapLon(lon / rad), lat / rad]
  })
}
