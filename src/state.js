export const defaultMetrics = ['flights', 'distance', 'time', 'airport', 'country', 'airline']
export const defaults = {
  language: 'en',
  threshold: 15,
  accent: '#ffac33',
  unit: 'km',
  theme: 'dark',
  labels: true,
  borders: true,
  lights: true,
  color: 'single',
  mapFlights: 'both',
  metrics: defaultMetrics,
  chart: 'month',
  rank: 'code',
  presets: {},
}
export const blank = () => ({ rows: [], tracks: {}, notes: {}, custom: {} })
export const initial = () => ({ status: 'flown', year: 'all' })

export const routeColors = [
  '#ffac33',
  '#69c3ff',
  '#61d9aa',
  '#ff8889',
  '#b89aff',
  '#f8da6e',
  '#82a2ff',
  '#ff84ce',
]

export const prefs = { ...defaults }

export const state = {
  log: blank(),
  demo: true,
  flights: [],
  upcoming: [],
  scheduleFilter: {},
  scheduleMapOpen: false,
  view: [],
  airlineColors: new Map(),
  filter: initial(),
  page: 'overview',
  sort: 'new',
  shown: 50,
  group: 'code',
  secondary: '',
  order: 'count',
  descending: true,
  chartKey: 'count',
  column: 'count',
  current: null,
  staged: null,
  mainMap: null,
  detailMap: null,
  activeLookup: null,
}
