import { availablePaths, meetsLevel, selectPath, type Levels } from './paths.ts'
import type { Book, Notes, indexCrew } from './data'
import type { MissionDrop, Mission, Recipe, MissionSupplement } from './models/crew'
import type { ProfitScenario, ProfitEstimate, AcquisitionStep } from './models/profit'
import { schedule, type Job } from './schedule.ts'

export type Settings = {
  companions?: number
  quantities?: Record<string, number>
  craftYields?: Record<string, number>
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
export function outputUnits(recipe: Recipe, settings: Settings) {
  return recipe.output.quantity || settings.craftYields?.[recipe.id] || 1
}

// A measured average such as 7/25 can otherwise round an exact batch up.
function wholeRuns(needed: number, units: number) {
  const ratio = needed / units
  const nearest = Math.round(ratio)
  return Math.max(0, Math.abs(ratio - nearest) <= Math.min(1e-7, 8 * Number.EPSILON * Math.abs(ratio))
    ? nearest : Math.ceil(ratio))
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
  let assumedYield = false
  const jobs = new Map<string, Job>()
  const target = settings.quantities?.[id]
  const used = new Map<string, number>()
  const surplus = new Map<string, number>()
  function step(
    itemId: string,
    quantity: number,
    ancestors: Set<string>,
    forced?: Recipe | Mission,
    parentRuns = 1,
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
      const units = outputUnits(path, settings)
      const assumed = !path.output.quantity && !settings.craftYields?.[path.id]
      if (assumed) assumedYield = true
      const runs = Math.max(0, Math.ceil(need / units))
      surplus.set(itemId, runs * units - need)
      if (time != null) time += runs * path.timeMs
      const next = new Set(ancestors).add(itemId)
      const inputs = runs ? path.materials.map((m) => step(m.itemId, runs * m.quantity, next, undefined, runs)) : []
      if (runs) {
        const needs = inputs.flatMap(({ itemId, quantity, source }) =>
          source.type === 'buy' ? [] : [{
            itemId,
            quantity: source.type === 'mission' && source.assumed ? 1 : quantity / runs,
          }])
        jobs.set(itemId, { runs: (jobs.get(itemId)?.runs ?? 0) + runs,
          duration: path.timeMs, yield: units, inputs: needs })
      }
      return { itemId, quantity, source: { type: 'craft', recipeId: path.id, runs, inputs, units, assumed } }
    }
    const note = notes[path.id]
    const y = expected(path, itemId, note)
    const need = quantity - (surplus.get(itemId) ?? 0)
    const assumed = y.units == null
    if (assumed) assumedYield = true
    const runs = forced && !target ? 1 : assumed ? parentRuns : y.units
      ? wholeRuns(need, y.units) : null
    if (!forced && runs != null && y.units) surplus.set(itemId, runs * y.units - need)
    if (runs == null) gap('yield', 'Need a positive yield for normal success')
    const duration = path.timeMs ?? note?.timeMs
    if (!duration || runs == null) gap('time', 'Unknown duration or run count')
    else if (time != null) time += duration * runs
    if (runs != null) jobs.set(itemId, { runs: (jobs.get(itemId)?.runs ?? 0) + runs,
      duration: duration ?? 0, yield: y.units ?? 1, inputs: [] })
    if (cost != null && runs != null) cost += path.cost * runs
    return {
      itemId,
      quantity: forced && !target ? (y.units ?? 1) : quantity,
      source: {
        type: 'mission',
        missionId: path.id,
        assumed,
        expectedRuns: runs,
        expectedUnitsPerRun: y.units,
        userSampleSize: y.count,
      },
    }
  }
  const plan = step(id, target ?? ('output' in root ? outputUnits(root, settings) : 1), new Set(), root, target)
  const crew = time == null ? null : schedule(id, jobs, settings.companions)
  return { plan, jobs, cost, time, assumedYield, crewTimeMs: crew?.time ?? null, exact: crew?.exact ?? false, missing }
}
const taxBands = [
  { limit: 1_000_000, tax: 6 },
  { limit: 10_000_000, tax: 8 },
  { limit: 100_000_000, tax: 10 },
  { limit: 500_000_000, tax: 12 },
  { limit: 1_000_000_000, tax: 14 },
  { limit: Infinity, tax: 16 },
]

export function unitSale(price: number) {
  const { tax } = taxBands.find(band => price <= band.limit)!
  return { tax, payout: Math.round((price * 100) / (100 + tax)) }
}

export function estimateUnitPrice(payout: number) {
  // Adjacent bands overlap in net payouts. Prefer the lowest applicable rate.
  const { tax } = taxBands.find(band =>
    payout <= Math.round((band.limit * 100) / (100 + band.tax)),
  )!
  const gross = payout * (100 + tax) / 100
  // A fractional payout is an average over a batch, not a single rounded sale.
  return { price: Number.isInteger(payout) ? Math.round(gross) : gross, tax }
}

export function estimate(
  id: string,
  book: Book,
  settings: Settings,
  strategy: ProfitScenario['strategy'],
  root: Recipe | Mission,
  acquisition = acquisitionPlan(id, book, settings, strategy, root),
): ProfitEstimate {
  const { plan, cost, time, assumedYield, crewTimeMs, exact, missing } = acquisition
  const price = book.rows.get(id)?.market ?? null
  if (price == null) missing.push({ itemId: id, field: 'price', reason: 'No Market price' })
  const payout = price == null ? null : unitSale(price).payout
  const netRevenue = payout == null ? null : payout * plan.quantity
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
        'Hourly profit for ' + (settings.companions ?? 'unlimited') + ' companions',
        'Only requested units are sold',
      ],
    },
    cost,
    netRevenue,
    assumedYield,
    totalTimeMs: time,
    crewTimeMs,
    exact,
    profitPerBatch: batch,
    profitPerUnit: batch == null || !plan.quantity ? null : batch / plan.quantity,
    profitPerHour: batch == null || !crewTimeMs ? null : (batch * 3600000) / crewTimeMs,
    missing,
  }
}
export function profits(id: string, book: Book | undefined, s: Settings) {
  const path = selectPath(availablePaths(id, s.index, s.levels), s.paths[id])
  const buy = book && path && 'output' in path ? estimate(id, book, s, 'buy-inputs', path) : null
  const own = book && path ? estimate(id, book, s, 'self-supply', path) : null
  const craft = path && 'output' in path ? path : null
  const timing = craft && !book ? acquisitionPlan(id, book, s, 'self-supply', craft) : null
  const solo = own?.totalTimeMs ?? timing?.time
  const crew = own?.crewTimeMs ?? timing?.crewTimeMs
  return {
    assumedYield: (own ?? timing)?.assumedYield,
    approximate: (own ?? timing)?.exact === false,
    soloSeconds: craft && solo != null ? solo / 1000 : null,
    crewSeconds: craft && crew != null ? crew / 1000 : null,
    buyUnit: buy?.profitPerUnit ?? null,
    buyBatch: buy?.profitPerBatch ?? null,
    buyHour: buy?.profitPerHour ?? null,
    ownUnit: own?.profitPerUnit ?? null,
    ownBatch: own?.profitPerBatch ?? null,
    ownHour: own?.profitPerHour ?? null,
  }
}
