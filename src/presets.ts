import { normalizeHidden, normalizeOrder, type Key } from './columns.ts'
import { rangeKeys, rangeParam } from './marketView.ts'

const params = [
  'server', 'category', 'q', 'sold', 'skills', 'role', 'sort', 'dir', 'sortMode',
  ...rangeKeys.flatMap((key) => [rangeParam(key, 'min'), rangeParam(key, 'max')]),
]

export type MarketView = {
  search: string
  multi: boolean
  hidden: Key[]
  columnOrder: Key[]
}
export type Preset = MarketView & { name: string; pinned: boolean }

// Missing filters must clear the previous view without changing crafting paths.
export function presetValues(search: string): Record<string, string | null> {
  const query = new URLSearchParams(search)
  return Object.fromEntries(params.map((key) => [key, query.get(key)]))
}

export function presetSearch(search: string) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(presetValues(search))) {
    if (value) query.set(key, value)
  }
  return query.toString()
}

export function parsePresets(raw: string): Preset[] {
  const saved: unknown = JSON.parse(raw)
  if (!Array.isArray(saved)) return []
  const presets: Preset[] = []
  for (const item of saved) {
    if (typeof item?.name !== 'string' || !item.name.trim() ||
        typeof item.search !== 'string' || typeof item.multi !== 'boolean' ||
        !Array.isArray(item.hidden) || !Array.isArray(item.columnOrder)) continue
    presets.push({
      name: item.name.trim(),
      pinned: item.pinned === true,
      search: presetSearch(item.search),
      multi: item.multi,
      hidden: normalizeHidden(item.hidden),
      columnOrder: normalizeOrder(item.columnOrder),
    })
  }
  return presets
}
