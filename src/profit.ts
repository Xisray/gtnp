import { missionPlan, type MissionStrategy, type Option } from './missionPlan.ts'
import { available, availablePaths, meetsLevel, selectPath, type Levels } from './paths.ts'
import type { Book, Notes, indexCrew } from './data'
import type { MissionDrop, Mission, Recipe, MissionSupplement } from './models/crew'
import type { ProfitScenario, ProfitEstimate, AcquisitionStep } from './models/profit'
import { schedule, type Job } from './schedule.ts'

export type Settings = {
  unlocked?: Record<string, number>
  missionStrategy?: MissionStrategy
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

export function missionOptions(id: string, settings: Settings, single?: Mission): Option[] {
  const { index, levels, unlocked, notes } = settings
  const paths = single ? [single] : availablePaths(id, index, levels, unlocked)
  const unique = new Map(paths.map(m => [m.id, m]))
  return [...unique.values()].flatMap(m => {
    if ('output' in m || !available(m, levels, unlocked)) return []
    const duration = m.timeMs ?? notes[m.id]?.timeMs
    const { units } = expected(m, id, notes[m.id])
    if (!duration || units === 0) return []
    return [{ id: m.id, name: m.name, duration, cost: m.cost, units: units ?? 1, assumed: units == null }]
  })
}

export function acquisitionPlan(
  id: string,
  book: Book | undefined,
  settings: Settings,
  strategy: ProfitScenario['strategy'],
  root: Recipe | Mission,
  single = false,
  totalsOnly = false,
) {
  const { index, notes, paths } = settings
  let cost: number | null = 0,
    time: number | null = 0
  const missing: ProfitEstimate['missing'] = []
  let assumedYield = false
  const jobs = new Map<string, Job>()
  const target = settings.quantities?.[id]
  const demands = new Map<string, { quantity: number; path: Mission; steps: AcquisitionStep[] }>()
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
    const path = forced ?? selectPath(availablePaths(itemId, index, settings.levels, settings.unlocked), paths[itemId])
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
      const inputs = runs ? path.materials.map((m) => step(m.itemId, runs * m.quantity, next)) : []
      if (runs) {
        const amounts = new Map<string, number>()
        for (const input of inputs) if (input.source.type !== 'buy') {
          amounts.set(input.itemId, (amounts.get(input.itemId) ?? 0) + input.quantity / runs)
        }
        const needs = Array.from(amounts, ([itemId, quantity]) => ({ itemId, quantity }))
        jobs.set(itemId, { runs: (jobs.get(itemId)?.runs ?? 0) + runs,
          duration: path.timeMs, yield: units, inputs: needs })
      }
      return { itemId, quantity, source: { type: 'craft', recipeId: path.id, runs, inputs, units, assumed } }
    }
    const demand = demands.get(itemId) ?? { quantity: 0, path, steps: [] }
    const input: AcquisitionStep = { itemId, quantity, source: { type: 'unknown' } }
    demand.quantity += quantity
    demand.steps.push(input)
    demands.set(itemId, demand)
    return input
  }
  const plan = step(id, target ?? ('output' in root ? outputUnits(root, settings) :
    expected(root, id, notes[root.id]).units || 1), new Set(), root)
  // A missing component already rules out self supply. Only the detail
  // view needs allocations for the remaining branches in this case.
  if (totalsOnly && time == null) demands.clear()
  let missionTime = 0
  for (const [itemId, { quantity, path, steps }] of demands) {
    const options = missionOptions(itemId, settings, itemId === id && (single ||
      !index.drops.get(id)?.length && !index.suggestions?.get(id)?.length) ? path : undefined)
    // Keep the existing path preference for otherwise equivalent missions.
    options.sort((a, b) => Number(b.id === path.id) - Number(a.id === path.id))
    const result = missionPlan(options, quantity, settings.companions, settings.missionStrategy)
    if (!result) {
      missing.push({ itemId, field: 'source', reason: 'No eligible mission with a duration and positive yield' })
      cost = time = null
      continue
    }
    const { lines } = result
    const first = lines[0]
    const assumed = lines.some(l => l.assumed)
    assumedYield ||= assumed
    if (time != null) time += result.work
    if (cost != null) cost += result.cost
    missionTime = result.time
    const runs = lines.reduce((n, l) => n + l.runs, 0)
    jobs.set(itemId, { runs, duration: first.duration, yield: first.units, inputs: [], lines })
    for (const [i, input] of steps.entries()) {
      input.source = {
        type: 'mission', missionId: first.id, assumed, lines: i ? [] : lines,
        expectedRuns: i ? 0 : runs,
        expectedUnitsPerRun: assumed || lines.length > 1 ? null : first.units,
        userSampleSize: expected(path, itemId, notes[path.id]).count,
      }
    }
  }
  const crew = time == null ? null : 'output' in root ? schedule(id, jobs, settings.companions)
    : { time: missionTime, exact: true }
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
  const path = selectPath(availablePaths(id, s.index, s.levels, s.unlocked), s.paths[id])
  const buy = book && path && 'output' in path ? estimate(id, book, s, 'buy-inputs', path) : null
  const timing = path ? acquisitionPlan(id, book, s, 'self-supply', path, false, true) : null
  const own = book && path && timing ? estimate(id, book, s, 'self-supply', path, timing) : null
  const solo = own?.totalTimeMs ?? timing?.time
  const crew = own?.crewTimeMs ?? timing?.crewTimeMs
  return {
    assumedYield: (own ?? timing)?.assumedYield,
    approximate: (own ?? timing)?.exact === false,
    soloSeconds: solo != null ? solo / 1000 : null,
    crewSeconds: crew != null ? crew / 1000 : null,
    buyUnit: buy?.profitPerUnit ?? null,
    buyBatch: buy?.profitPerBatch ?? null,
    buyHour: buy?.profitPerHour ?? null,
    ownUnit: own?.profitPerUnit ?? null,
    ownBatch: own?.profitPerBatch ?? null,
    ownHour: own?.profitPerHour ?? null,
  }
}
