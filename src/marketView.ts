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
  'buyMaxUnit',
  'buyMaxHour',
  'ownMaxUnit',
  'ownMaxHour',
  'soloSeconds',
  'crewSeconds',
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
function compareColumn(a: TradeItem, b: TradeItem, { key, direction }: Order) {
  const x = a[key], y = b[key]
  if (x === y || (x == null && y == null)) return 0
  if (x == null) return 1
  if (y == null) return -1
  const diff =
    typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))
  return direction === 'ascending' ? diff : -diff
}
function compareId(a: TradeItem, b: TradeItem) {
  return a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0
}
export function compareRows(order: Order[]) {
  return (a: TradeItem, b: TradeItem) => {
    for (const column of order) {
      const diff = compareColumn(a, b, column)
      if (diff) return diff
    }
    return compareId(a, b)
  }
}
export function sortEqualWeight(rows: TradeItem[], order: Order[]) {
  const ranked = rows.map((row) => ({ row, total: 0 }))
  for (const column of order) {
    ranked.sort((a, b) => compareColumn(a.row, b.row, column))
    let start = 0
    while (start < ranked.length) {
      const first = ranked[start].row
      let end = start + 1
      while (end < ranked.length && compareColumn(first, ranked[end].row, column) === 0) end++
      // The group occupies places start + 1 through end, inclusive.
      const rank = first[column.key] == null ? ranked.length : (start + 1 + end) / 2
      for (let i = start; i < end; i++) ranked[i].total += rank
      start = end
    }
  }
  // Every row has the same divisor, so rank sums give the same order as means.
  ranked.sort((a, b) => a.total - b.total || compareId(a.row, b.row))
  return ranked.map(({ row }) => row)
}
export function professions(
  product: Product,
  index: ReturnType<typeof indexCrew>,
  skills: Data['crew']['skills'],
  levels?: Levels,
  unlocked?: Record<string, number>,
) {
  const acquired = new Set<string>()
  const used = new Set<string>()
  const displayed = new Set<string>()
  if (product.skillId) displayed.add(product.skillId)
  for (const group of [index.outputs.get(product.id), index.drops.get(product.id), index.suggestions?.get(product.id), index.gathering?.get(product.id)]) {
    for (const source of group ?? []) {
      if ('deprecated' in source && source.deprecated) continue
      displayed.add(source.skillId)
      if ('unlockable' in source && source.unlockable && !unlocked?.[source.id]) continue
      if (meetsLevel(source, levels)) acquired.add(source.skillId)
    }
  }
  for (const recipe of index.inputs.get(product.id) ?? []) {
    if (recipe.deprecated) continue
    displayed.add(recipe.skillId)
    if (meetsLevel(recipe, levels)) used.add(recipe.skillId)
  }
  const names = skills.filter((s) => s.name === product.sub || displayed.has(s.id)).map((s) => s.name)
  return {
    acquired: [...acquired],
    used: [...used],
    related: [...new Set([...acquired, ...used])],
    profession: names.join(', ') || null,
  }
}
// Preserve old links and presets as an editable sales range.
export function marketParams(search: string) {
  const params = new URLSearchParams(search)
  if (params.get('sold') === '1' && !(Number(params.get('sold7dMin')) >= 1))
    params.set('sold7dMin', '1')
  params.delete('sold')
  return params
}
export function filters(search: string, single: boolean, skills: string[]) {
  const params = marketParams(search)
  const list = (key: string, valid: string[]) => [
    ...new Set((params.get(key) ?? '').split(',').filter((x) => valid.includes(x))),
  ]
  const related = list('skills', skills)
  const mode = params.get('role')
  const role = mode === 'acquired' || mode === 'used' ? mode : 'related'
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
    if (related.length && !related.some((s) => row[role].includes(s))) return false
    return active.every(({ key, min, max }) => {
      const value = row[key]
      return value != null && (min == null || value >= min) && (max == null || value <= max)
    })
  }
  return { related, role, ranges, count, matches }
}
