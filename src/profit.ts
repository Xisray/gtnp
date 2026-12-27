import { availablePaths, meetsLevel, selectPath, type Levels } from './paths.ts'
import type { Book, Notes, indexCrew } from './data'
import type { MissionDrop, Mission, Recipe, MissionSupplement } from './models/crew'
import type { ProfitScenario, ProfitEstimate, AcquisitionStep } from './models/profit'
export type Settings = {
  levels?: Levels
  patch: string
  notes: Notes
  index: ReturnType<typeof indexCrew>
  paths: Record<string, string>
}
export function validReward(drop: MissionDrop | undefined, quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 0) return false
  if (quantity === 0) return drop?.dropProbability !== 1 || drop.minQuantity === 0
  return (
    drop?.dropProbability !== 0 &&
    (drop?.minQuantity == null || quantity >= drop.minQuantity) &&
    (drop?.maxQuantity == null || quantity <= drop.maxQuantity)
  )
}

export function expected(m: Mission, id: string, note: MissionSupplement | undefined) {
  const d = m.drops?.normal?.find((x) => x.itemId === id)
  let count = 0,
    hits = 0,
    total = 0
  for (const run of note?.runs ?? []) {
    if (run.outcome !== 'normal') continue
    const reward = run.rewards.find((x) => x.itemId === id)
    if (!reward || !validReward(d, reward.quantity)) continue
    count++
    if (reward.quantity > 0) {
      hits++
      total += reward.quantity
    }
  }
  const probability = d?.dropProbability ?? (count ? hits / count : null)
  const fixed = d?.minQuantity != null && d.minQuantity === d.maxQuantity
  const quantity = hits && !fixed ? total / hits : d?.minQuantity
  const units =
    probability === 0 ? 0 : quantity == null || probability == null ? null : quantity * probability
  const basis =
    units == null
      ? 'Unknown'
      : fixed
        ? 'Fixed quantity'
        : hits || probability === 0
          ? 'Observed yield'
          : 'Published minimum'
  return { units, count, basis }
}
export function acquisitionPlan(
  id: string,
  book: Book | undefined,
  settings: Settings,
  strategy: ProfitScenario['strategy'],
  root: Recipe | Mission,
) {
  const { index, notes, paths } = settings
  let cost: number | null = 0,
    time: number | null = 0
  const missing: ProfitEstimate['missing'] = []
  const used = new Map<string, number>()
  const surplus = new Map<string, number>()
  function step(
    itemId: string,
    quantity: number,
    ancestors: Set<string>,
    forced?: Recipe | Mission,
  ): AcquisitionStep {
    function gap(field: ProfitEstimate['missing'][number]['field'], reason: string) {
      missing.push({ itemId, field, reason })
      if (field === 'time') time = null
      else cost = null
    }
    if (!forced && strategy === 'buy-inputs') {
      const row = book?.rows.get(itemId)
      const total = (used.get(itemId) ?? 0) + quantity
      used.set(itemId, total)
      if (row?.lowest == null) gap('price', 'No Lowest')
      else if ((row.units ?? 0) < total) gap('supply', 'Insufficient units')
      else if (cost != null) cost += quantity * row.lowest
      return {
        itemId,
        quantity,
        source: { type: 'buy', unitPrice: row?.lowest ?? null, availableUnits: row?.units ?? null },
      }
    }
    const path = forced ?? selectPath(availablePaths(itemId, index, settings.levels), paths[itemId])
    if (!path && index.gathering?.get(itemId)?.some((l) => meetsLevel(l, settings.levels))) {
      gap('yield', 'Gathering yield and route time unknown')
      time = null
      return { itemId, quantity, source: { type: 'gather', cost: null, timeMs: null } }
    }
    if (!path || ancestors.has(itemId)) {
      gap('source', path ? 'Recipe cycle' : 'No verified acquisition with cost and yield')
      time = null
      return { itemId, quantity, source: { type: 'unknown' } }
    }
    if ('output' in path) {
      const need = quantity - (surplus.get(itemId) ?? 0)
      const runs = Math.max(0, Math.ceil(need / path.output.quantity))
      surplus.set(itemId, runs * path.output.quantity - need)
      if (time != null) time += runs * path.timeMs
      const next = new Set(ancestors).add(itemId)
      const inputs = runs ? path.materials.map((m) => step(m.itemId, runs * m.quantity, next)) : []
      return { itemId, quantity, source: { type: 'craft', recipeId: path.id, runs, inputs } }
    }
    const note = notes[path.id]
    const y = expected(path, itemId, note)
    const need = quantity - (surplus.get(itemId) ?? 0)
    const runs = forced ? 1 : y.units ? Math.max(0, Math.ceil(need / y.units)) : null
    if (!forced && runs != null && y.units) surplus.set(itemId, runs * y.units - need)
    if (y.units == null || (!forced && !y.units)) gap('yield', 'Need a positive yield for normal success')
    const duration = path.timeMs ?? note?.timeMs
    if (!duration || runs == null) gap('time', 'Unknown duration or run count')
    else if (time != null) time += duration * runs
    if (cost != null && runs != null) cost += path.cost * runs
    return {
      itemId,
      quantity: forced ? (y.units ?? 0) : quantity,
      source: {
        type: 'mission',
        missionId: path.id,
        expectedRuns: runs,
        expectedUnitsPerRun: y.units,
        userSampleSize: y.count,
      },
    }
  }
  const plan = step(id, 'output' in root ? root.output.quantity : 1, new Set(), root)
  return { plan, cost, time, missing }
}
function taxPercent(price: number) {
  if (price <= 1_000_000) return 6
  if (price <= 10_000_000) return 8
  if (price <= 100_000_000) return 10
  if (price <= 500_000_000) return 12
  if (price <= 1_000_000_000) return 14
  return 16
}

export function unitSale(price: number) {
  const tax = taxPercent(price)
  return { tax, payout: Math.round((price * 100) / (100 + tax)) }
}

export function estimate(
  id: string,
  book: Book,
  settings: Settings,
  strategy: ProfitScenario['strategy'],
  root: Recipe | Mission,
): ProfitEstimate {
  const { plan, cost, time, missing } = acquisitionPlan(id, book, settings, strategy, root)
  const price = book.rows.get(id)?.market ?? null
  if (price == null) missing.push({ itemId: id, field: 'price', reason: 'No Market price' })
  const payout = price == null ? null : unitSale(price).payout
  const netRevenue =
    payout == null || (plan.source.type === 'mission' && plan.source.expectedUnitsPerRun == null)
      ? null
      : payout * plan.quantity
  const batch = netRevenue != null && cost != null ? netRevenue - cost : null
  return {
    scenario: {
      serverId: book.server.id,
      asOf: book.server.asOf,
      patch: settings.patch,
      strategy,
      plan,
      salePriceBasis: 'market',
      saleUnitPrice: price,
      assumptions: [
        strategy === 'buy-inputs'
          ? 'All inputs at Lowest'
          : 'Whole batches using observed quantities or published minimums',
        'One companion, sequential',
      ],
    },
    cost,
    netRevenue,
    totalTimeMs: time,
    profitPerBatch: batch,
    profitPerUnit: batch == null || !plan.quantity ? null : batch / plan.quantity,
    profitPerHour: batch == null || !time ? null : (batch * 3600000) / time,
    missing,
  }
}
export function profits(id: string, book: Book | undefined, s: Settings) {
  const path = selectPath(availablePaths(id, s.index, s.levels), s.paths[id])
  const buy = book && path && 'output' in path ? estimate(id, book, s, 'buy-inputs', path) : null
  const own = book && path ? estimate(id, book, s, 'self-supply', path) : null
  return {
    buyUnit: buy?.profitPerUnit ?? null,
    buyBatch: buy?.profitPerBatch ?? null,
    buyHour: buy?.profitPerHour ?? null,
    ownUnit: own?.profitPerUnit ?? null,
    ownBatch: own?.profitPerBatch ?? null,
    ownHour: own?.profitPerHour ?? null,
  }
}
