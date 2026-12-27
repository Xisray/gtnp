import { materialDetails, missionMatch, parseMaterial } from './materials'
import type { Item, Server, ServerQuote, AllServersQuote, SalePeriod, Taxonomy } from './models/gtn'
import type { CrewCatalog, Mission, Recipe, MissionSupplement } from './models/crew'

export const base = import.meta.env.BASE_URL
const host = 'https://swtorfiles.jedipedia.net'
const gtn = host + '/observed/gtn'
export async function json<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw Error(response.status + ' ' + url)
  return response.json()
}
export type Meta = Partial<Item> & { skillId?: string }
export type Crew = CrewCatalog & { items: Record<string, Meta>; warnings: string[] }
export type Notes = Record<string, MissionSupplement>
type Names = {
  items: Record<string, [string, string, number, number, number, number, number]>
  taxonomy: string
  fqnFile: string
  categories: [number, string, number[]][]
  subcategories: Taxonomy['subcategories']
}
type Index = { servers: (Server & { slug: string; shard: string; file: string })[] }
type Raw = Omit<ServerQuote, 'listing' | 'serverId' | 'asOf' | 'itemId'> & {
  item: string
  fqn: string
  quantity: number
  price: number
  market: number
  changedAt: number
}
type Snapshot = { asOf: number; listings: Raw[]; sold: Raw[] }
type Summary = [string, string, number, number, string, number, number, number, number, number, number]
export type Market = AllServersQuote & {
  changedAt: number | null
  lastSold: number | null
  lastMedian: number | null
}
export type Product = Item & { category: string; sub: string; skillId?: string; skillName?: string }
export type Book = { server: Server; quotes: Map<string, ServerQuote>; rows: Map<string, Market> }
export function normalize(server: Server, s: Snapshot, fqns: Record<string, string>): Book {
  const quotes = new Map<string, ServerQuote>(),
    rows = new Map<string, Market>()
  for (const x of [...s.sold, ...s.listings]) {
    const { item: itemId, sold7d, median7d, sold30d, median30d, lastSoldAt, lastMedian } = x
    const sales = { sold7d, median7d, sold30d, median30d }
    const listing =
      x.quantity == null
        ? null
        : { units: x.quantity, lowest: x.price, market: x.market, changedAt: x.changedAt }
    quotes.set(itemId, {
      ...sales,
      itemId,
      serverId: server.id,
      asOf: s.asOf,
      listing,
      lastSoldAt,
      lastMedian,
    })
    fqns[itemId] ??= x.fqn
    rows.set(itemId, {
      ...sales,
      itemId,
      fqn: x.fqn,
      units: listing?.units ?? null,
      lowest: listing?.lowest ?? null,
      market: listing?.market ?? null,
      changedAt: listing?.changedAt ?? null,
      highest: null,
      lowestServerId: listing ? server.id : null,
      lastSold: lastSoldAt,
      lastMedian,
    })
  }
  return { server: { ...server, asOf: s.asOf }, quotes, rows }
}
export function indexCrew(crew: Crew, notes: Notes, products?: Map<string, Product>) {
  const outputs = new Map<string, Recipe[]>(),
    inputs = new Map<string, Recipe[]>(),
    drops = new Map<string, Mission[]>()
  function append<T>(map: Map<string, T[]>, id: string, value: T) {
    const group = map.get(id)
    if (group) group.push(value)
    else map.set(id, [value])
  }
  for (const r of crew.recipes) {
    append(outputs, r.output.itemId, r)
    for (const m of r.materials) append(inputs, m.itemId, r)
  }
  for (const m of crew.missions) {
    const ids = new Set((m.drops?.normal ?? []).map((d) => d.itemId))
    for (const run of notes[m.id]?.runs ?? [])
      if (run.outcome === 'normal') for (const r of run.rewards) if (r.quantity > 0) ids.add(r.itemId)
    for (const id of ids) append(drops, id, m)
  }
  const gathering = new Map<string, Crew['locations']>()
  for (const l of crew.locations) if (l.itemId) append(gathering, l.itemId, l)
  const suggestions = new Map<string, Mission[]>()
  const bySkill = new Map<string, Mission[]>()
  for (const m of crew.missions) append(bySkill, m.skillId + ':' + m.grade, m)
  for (const id of inputs.keys()) {
    const item = products?.get(id)
    if (!item?.skillId || item.grade == null) continue
    for (const m of bySkill.get(item.skillId + ':' + item.grade) ?? []) {
      if (!drops.get(id)?.includes(m) && missionMatch(item, m)) append(suggestions, id, m)
    }
  }
  return { outputs, inputs, drops, gathering, suggestions }
}
function displayName(name?: string | null) {
  return !name || /^\d{16,}$|^(?:itm|schem)\./i.test(name) ? 'Unknown item' : name
}
export async function load() {
  const errors: string[] = []
  async function optional<T>(url: string) {
    try {
      return await json<T>(url)
    } catch {
      errors.push(url.split('/').pop()!)
      return null
    }
  }
  const [index, names, summary, catalog] = await Promise.all([
    optional<Index>(gtn + '.json'),
    optional<Names>(gtn + '/names-en.json'),
    optional<{ rows: Summary[] }>(gtn + '/all.json'),
    optional<Crew>(base + 'crew.json'),
  ])
  const crew: Crew = catalog ?? {
    items: {},
    patch: '—',
    language: 'en',
    recipes: [],
    missions: [],
    locations: [],
    otherSources: [],
    skills: [],
    warnings: [],
  }
  errors.push(...crew.warnings)
  const servers = index?.servers ?? []
  const [files, dict] = await Promise.all([
    Promise.all(servers.map((s) => optional<Snapshot>(host + '/observed/' + s.file))),
    names && optional<{ fqns: Record<string, string> }>(gtn + '/' + names.fqnFile),
  ])
  const fqns = dict?.fqns ?? {}
  const books = servers.flatMap((s, i) =>
    files[i] ? [normalize({ ...s, id: s.slug, name: s.shard }, files[i]!, fqns)] : [],
  )
  const all = new Map<string, Market>()
  for (const [
    itemId,
    fqn,
    units,
    lowest,
    lowestServerId,
    highest,
    market,
    sold7d,
    median7d,
    sold30d,
    median30d,
  ] of summary?.rows ?? []) {
    all.set(itemId, {
      itemId,
      fqn,
      units,
      lowest,
      lowestServerId,
      highest,
      market,
      sold7d,
      median7d,
      sold30d,
      median30d,
      changedAt: null,
      lastSold: null,
      lastMedian: null,
    })
  }
  if (!summary && !books.length) throw Error(errors.join(', '))
  const categories = (names?.categories ?? []).map(([id, label, subs]) => ({
    value: String(id),
    label,
    subitems: subs.map((n) => ({ value: id + '.' + n, label: names!.subcategories[n] })),
  }))
  const products = new Map<string, Product>()
  const ids = new Set([
    ...Object.keys(crew.items),
    ...Object.keys(names?.items ?? {}),
    ...all.keys(),
    ...books.flatMap((b) => Array.from(b.rows.keys())),
  ])
  for (const id of ids) {
    const [name, icon, quality, level, categoryId, subcategoryId, vendor] = names?.items[id] ?? []
    const m = crew.items[id] ?? {}
    const fqn = fqns[id] ?? all.get(id)?.fqn ?? m.fqn ?? null
    const material = materialDetails[id] ?? parseMaterial(fqn)
    const skillId = m.skillId ?? material.skillId
    products.set(id, {
      id,
      name: displayName(name || m.name),
      iconUrl: icon ? host + '/icons/52/' + icon + '.png' : (m.iconUrl ?? null),
      quality: quality ?? m.quality ?? null,
      level: level ?? null,
      categoryId: categoryId ?? null,
      subcategoryId: subcategoryId ?? null,
      vendor: vendor ?? m.vendor ?? materialDetails[id]?.vendor ?? null,
      category: categories.find((c) => c.value === String(categoryId))?.label ?? '—',
      sub: names?.subcategories[subcategoryId ?? -1] ?? '—',
      fqn: fqn ?? materialDetails[id]?.fqn ?? null,
      description: m.description ?? materialDetails[id]?.description ?? null,
      kind: m.kind ?? material.kind ?? null,
      grade: m.grade ?? material.grade ?? null,
      rating: m.rating ?? null,
      itemLevel: m.itemLevel ?? null,
      detailUrl: m.detailUrl ?? materialDetails[id]?.detailUrl ?? null,
      skillId,
      skillName: skillId
        ? (crew.skills.find((s) => s.id === skillId)?.name ?? skillId.replaceAll('-', ' '))
        : undefined,
    })
  }
  return { crew, products, books, all, categories, errors }
}
export type Data = Awaited<ReturnType<typeof load>>
export async function historyFor(itemId: string, signal: AbortSignal) {
  const h = await json<{ items: Record<string, Record<string, number[]>> }>(
    gtn + '/history/' + itemId.slice(-3) + '.json',
    signal,
  )
  const periods: Record<string, SalePeriod[]> = {}
  for (const [serverId, a] of Object.entries(h.items[itemId] ?? {})) {
    const sales: SalePeriod[] = []
    for (let i = 0; i + 4 < a.length; i += 5) {
      const [time, low, high, median, sold] = a.slice(i, i + 5)
      sales.push({ itemId, serverId, time, low, high, median, sold })
    }
    periods[serverId] = sales
  }
  return periods
}
