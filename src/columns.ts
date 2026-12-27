import type { Market, Product } from './data'
import type { PotentialColumns } from './potential'
import type { profits } from './profit'
export type TradeItem = Market & PotentialColumns &
  ReturnType<typeof profits> & {
    level: number | null
    grade: number | null
    rating: number | null
    quality: number | null
    profession: string | null
    related: string[]
    acquired: string[]
    used: string[]
    name: string
    category: string
    vendor: number | null
    ratio: number | null
    product: Product
  }
const qualities = ['Cheap', 'Common', 'Standard', 'Premium', 'Prototype', 'Artifact', 'Legendary', 'Custom']

export function qualityName(q: number | null) {
  return q == null ? 'Unknown quality' : (qualities[q] ?? 'Quality ' + q)
}

export function materialParts(item?: Product) {
  return [qualityName(item?.quality ?? null), item?.kind, item?.grade != null && 'Grade ' + item.grade]
    .filter((part): part is string => !!part)
}

export function materialLabel(item?: Product) {
  return materialParts(item).join(' · ')
}
const colors = ['#aaaaaa', '#eeeeee', '#ffffff', '#00fe00', '#1d8cfe', '#bf00fd', '#ffdf5e', '#ff9623']
export function color(q: number | null) {
  return colors[q ?? 2] ?? '#ffffff'
}
const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export function fmt(n: number | null | undefined) {
  return n == null ? '—' : number.format(n).replaceAll(',', ' ')
}
export const labels = {
  name: 'Item',
  category: 'Category',
  units: 'Units',
  lowest: 'Lowest',
  highest: 'Highest',
  changedAt: 'Changed (UTC)',
  market: 'Market',
  vendor: 'Vendor',
  ratio: 'VS Market',
  sold7d: 'Sold 7d',
  median7d: 'Median 7d',
  sold30d: 'Sold 30d',
  median30d: 'Median 30d',
  buyUnit: 'Buy / unit',
  buyBatch: 'Buy / batch',
  buyHour: 'Buy / hour',
  ownUnit: 'Self / unit',
  ownBatch: 'Self / batch',
  ownHour: 'Self / hour',
  buyMaxUnit: 'Buy max / unit',
  buyMaxHour: 'Buy max / hour',
  ownMaxUnit: 'Self max / unit',
  ownMaxHour: 'Self max / hour',
  soloSeconds: 'Total · solo (s)',
  crewSeconds: 'Total · crew (s)',
  profession: 'Professions',
  level: 'Level',
  grade: 'Grade',
  rating: 'Rating',
  quality: 'Quality',
  lastSold: 'Last sold (UTC)',
  lastMedian: 'Last median',
}
export type Key = keyof typeof labels
const defaultOrder = Object.keys(labels) as Key[]
export function keys(single: boolean, order = defaultOrder) {
  return order.filter(
    (k) => single || (k !== 'changedAt' && k !== 'lastSold' && k !== 'lastMedian' && !/^(buy|own)/.test(k)),
  )
}
export function categoryLabel({ category, sub }: Product) {
  return [category, sub].filter((part) => part && part !== '—').join(' › ') || '—'
}

const orderPreference = 'gtnp:column-order'
export function normalizeOrder(saved: unknown[]): Key[] {
  const known = saved.filter((key): key is Key => defaultOrder.includes(key as Key))
  return [...new Set([...known, ...defaultOrder])]
}
export function readColumnOrder(): Key[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(orderPreference) ?? 'null')
    if (Array.isArray(saved)) {
      return normalizeOrder(saved)
    }
  } catch {
    // Storage may be disabled or contain invalid JSON.
  }
  return keys(true)
}

export function saveColumnOrder(order: Key[]) {
  try {
    localStorage.setItem(orderPreference, JSON.stringify(order))
  } catch {
    // Keep the in-memory order when storage is disabled.
  }
}

export function moveColumn(order: Key[], single: boolean, from: Key, to: Key) {
  const available = keys(single, order)
  const start = available.indexOf(from)
  const end = available.indexOf(to)
  if (start < 0 || end < 0 || start === end) return order
  available.splice(start, 1)
  available.splice(end, 0, from)
  // Keep server-only columns in their slots when editing the combined market.
  let index = 0
  return order.map((key) => available.includes(key) ? available[index++] : key)
}

const preference = 'gtnp:hidden-columns'
const extras: Key[] = ['profession', 'level', 'grade', 'rating', 'quality', 'lastSold', 'lastMedian']
export function normalizeHidden(saved: unknown[]) {
  return defaultOrder.filter((k) => k !== 'name' && saved.includes(k))
}
export function readHidden(): Key[] {
  try {
    const raw = localStorage.getItem(preference)
    if (raw == null) return extras
    const saved: unknown = JSON.parse(raw)
    return Array.isArray(saved) ? normalizeHidden(saved) : []
  } catch {
    return extras
  }
}
export function saveHidden(hidden: Key[]) {
  try {
    localStorage.setItem(preference, JSON.stringify(hidden))
  } catch {
    // Keep the in-memory selection when storage is disabled.
  }
}
export function csv(rows: TradeItem[], fields: Key[]) {
  function line(values: unknown[]) {
    return values.map((x) => '"' + String(x ?? '').replaceAll('"', '""') + '"').join(',')
  }
  const text = [
    line(fields.map((k) => labels[k])),
    ...rows.map((r) =>
      line(
        fields.map((k) =>
          (k === 'changedAt' || k === 'lastSold') && r[k] != null ? new Date(r[k]).toISOString() : r[k],
        ),
      ),
    ),
  ].join('\r\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  link.download = 'gtn.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
