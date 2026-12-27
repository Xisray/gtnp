import { meetsLevel, type Levels } from './paths.ts'
import { keys, labels, type Key, type TradeItem } from './columns.ts'
import type { Data, Product, indexCrew } from './data'
export type Order = { key: Key; direction: 'ascending' | 'descending' }
export const rangeKeys = [
  'lowest',
  'market',
  'ratio',
  'median7d',
  'median30d',
  'lastMedian',
  'grade',
  'units',
  'sold7d',
  'sold30d',
  'buyUnit',
  'buyBatch',
  'buyHour',
  'ownUnit',
  'ownBatch',
  'ownHour',
] as const
export type RangeKey = (typeof rangeKeys)[number]
export function rangeParam(key: RangeKey, side: 'min' | 'max') {
  return key + (side === 'min' ? 'Min' : 'Max')
}
export function readSort(sort: string, dir: string, single: boolean): Order[] {
  const available = keys(single)
  const dirs = dir.split(',')
  const order: Order[] = []
  sort.split(',').forEach((value, i) => {
    const key = available.find((k) => k === value)
    if (key && !order.some((o) => o.key === key))
      order.push({ key, direction: dirs[i] === 'asc' ? 'ascending' : 'descending' })
  })
  return order.length ? order : [{ key: 'sold30d', direction: 'descending' }]
}
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
export function compareRows(order: Order[]) {
  return (a: TradeItem, b: TradeItem) => {
    for (const { key, direction } of order) {
      const x = a[key],
        y = b[key]
      if (x === y || (x == null && y == null)) continue
      if (x == null) return 1
      if (y == null) return -1
      const diff =
        typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
      if (diff) return direction === 'ascending' ? diff : -diff
    }
    return a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0
  }
}
export function professions(
  product: Product,
  index: ReturnType<typeof indexCrew>,
  skills: Data['crew']['skills'],
  levels?: Levels,
) {
  const acquired = new Set<string>()
  const used = new Set<string>()
  if (product.skillId) acquired.add(product.skillId)
  const available = new Set<string>()
  for (const group of [index.outputs.get(product.id), index.drops.get(product.id), index.gathering?.get(product.id)]) {
    for (const source of group ?? []) {
      if ('deprecated' in source && source.deprecated) continue
      acquired.add(source.skillId)
      if (meetsLevel(source, levels)) available.add(source.skillId)
    }
  }
  for (const r of index.inputs.get(product.id) ?? []) if (!r.deprecated) used.add(r.skillId)
  const categorySkill = skills.find((s) => s.name === product.sub)
  const related = skills.filter((s) => s === categorySkill || acquired.has(s.id) || used.has(s.id))
  return {
    acquired: [...acquired],
    used: [...used],
    available: [...available],
    related: related.map((s) => s.id),
    profession: related.map((s) => s.name).join(', ') || null,
  }
}
export function filters(search: string, single: boolean, skills: string[]) {
  const params = new URLSearchParams(search)
  const list = (key: string, valid: string[]) => [
    ...new Set((params.get(key) ?? '').split(',').filter((x) => valid.includes(x))),
  ]
  const related = list('skills', skills)
  const mode = params.get('role')
  const role = mode === 'acquired' || mode === 'used' ? mode : 'related'
  const obtainable = params.get('obtainable') === '1'
  const available = keys(single)
  const ranges = rangeKeys
    .filter((k) => available.includes(k))
    .map((key) => {
      function read(side: 'min' | 'max') {
        const value = params.get(rangeParam(key, side)) ?? ''
        const signed = key === 'ratio' || /^(buy|own)/.test(key)
        return /^-?\d+(\.\d+)?$/.test(value) && Number.isFinite(+value) && (signed || +value >= 0)
          ? +value
          : null
      }
      return {
        key,
        label: key === 'lowest' ? 'Price (Lowest)' : key === 'ratio' ? 'VS Market (%)' : labels[key],
        min: read('min'),
        max: read('max'),
      }
    })
  const active = ranges.filter((r) => r.min != null || r.max != null)
  const count = active.length
  function matches(row: TradeItem) {
    if (obtainable && !row.available.length) return false
    const relevant = obtainable && role === 'acquired' ? row.available : row[role]
    if (role !== 'related' && !relevant.length) return false
    if (related.length && !related.some((s) => relevant.includes(s))) return false
    return active.every(({ key, min, max }) => {
      const value = row[key]
      return value != null && (min == null || value >= min) && (max == null || value <= max)
    })
  }
  return { related, role, obtainable, ranges, count, matches }
}
