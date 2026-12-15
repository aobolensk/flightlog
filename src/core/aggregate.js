export const unique = (array) => [...new Set(array.filter(Boolean))]

export const total = (list, key) => list.reduce((n, f) => n + (f[key] || 0), 0)
export const average = (list, key) => {
  const values = list.filter((f) => f[key] != null)
  return values.length ? Math.round(total(values, key) / values.length) : null
}
