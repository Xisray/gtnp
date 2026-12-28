import type { Book } from './data'
import type { Mission, Recipe } from './models/crew'
import type { ProfitScenario } from './models/profit'
import { acquisitionPlan, estimate, outputUnits, type Settings } from './profit.ts'
import type { Job } from './schedule'
import { availablePaths, selectPath } from './paths.ts'

type Point = { quantity: number; profit: number }
type Potential = {
  unit: Point
  hour: Point | 'unbounded' | null
  sampled?: number
  approximate?: boolean
  assumed: boolean
}

export type PotentialColumns = {
  buyMaxUnit: number | null
  buyMaxHour: number | null
  ownMaxUnit: number | null
  ownMaxHour: number | null
  buyPotential: Potential | null
  ownPotential: Potential | null
}

function hourlyValue(best: Potential | null) {
  return best?.hour === 'unbounded' ? Infinity : best?.hour?.profit ?? null
}

// Virtualized rows only need these calculations when rendered, sorted,
// filtered or exported. Both metrics share the same result per strategy.
export function withPotential<T extends { itemId: string }>(
  row: T, book: Book | undefined, settings: Settings,
): T & PotentialColumns {
  const id = row.itemId
  let buy: Potential | null | undefined
  let own: Potential | null | undefined
  function resolve(strategy: ProfitScenario['strategy']) {
    if (!book || book.rows.get(id)?.market == null) return null
    const root = selectPath(availablePaths(id, settings.index, settings.levels), settings.paths[id])
    if (!root || (strategy === 'buy-inputs' && !('output' in root))) return null
    return potential(id, book, settings, strategy, root)
  }
  return {
    ...row,
    get buyPotential() {
      if (buy === undefined) buy = resolve('buy-inputs')
      return buy
    },
    get ownPotential() {
      if (own === undefined) own = resolve('self-supply')
      return own
    },
    get buyMaxUnit() { return this.buyPotential?.unit.profit ?? null },
    get ownMaxUnit() { return this.ownPotential?.unit.profit ?? null },
    get buyMaxHour() { return hourlyValue(this.buyPotential) },
    get ownMaxHour() { return hourlyValue(this.ownPotential) },
  }
}

// Recover the denominator of a fractional run count, including observed
// averages like 10/3. Stop if the quantity cannot be represented safely.
function denominator(rate: number) {
  let x = rate, prev = 0, current = 1
  while (Number.isFinite(x)) {
    const whole = Math.floor(x)
    // The first continued-fraction denominator is 1.
    if (Math.abs(rate * current - Math.round(rate * current)) <=
      Math.min(1e-7, 16 * Number.EPSILON * rate * current)) return current
    x = 1 / (x - whole)
    if (!Number.isFinite(x)) return null
    const divisor = Math.floor(x) * current + prev
    if (!Number.isSafeInteger(divisor)) return null
    prev = current
    current = divisor
  }
  return null
}

// Propagate fractional demand before rounding. Shared ingredients must
// be added across all branches before finding the smallest whole batch.
function period(id: string, jobs: Map<string, Job>) {
  const rates = new Map<string, number>()
  function add(item: string, amount: number) {
    const job = jobs.get(item)!
    const rate = amount / job.yield
    rates.set(item, (rates.get(item) ?? 0) + rate)
    for (const input of job.inputs) add(input.itemId, rate * input.quantity)
  }
  add(id, 1)
  let quantity = 1
  for (const rate of rates.values()) {
    const factor = denominator(rate * quantity)
    if (!factor || !Number.isSafeInteger(quantity * factor)) return null
    quantity *= factor
  }
  return quantity
}

export function potential(id: string, book: Book, settings: Settings,
  strategy: ProfitScenario['strategy'], root: Recipe | Mission): Potential | null {
  if (book.rows.get(id)?.market == null) return null
  const at = (quantity: number) => estimate(id, book, { ...settings, quantities: { [id]: quantity } }, strategy, root)
  const workers = settings.companions ?? Infinity
  if (strategy === 'buy-inputs' && 'output' in root) {
    const quantity = outputUnits(root, settings)
    const batch = at(quantity)
    if (batch.profitPerUnit == null || batch.profitPerHour == null) return null
    const demand = new Map<string, number>()
    for (const m of root.materials) demand.set(m.itemId, (demand.get(m.itemId) ?? 0) + m.quantity)
    let runs = batch.profitPerUnit > 0 ? workers : 1
    for (const [item, amount] of demand) {
      runs = Math.min(runs, Math.floor((book.rows.get(item)?.units ?? 0) / amount))
    }
    return {
      assumed: batch.assumedYield,
      unit: { quantity, profit: batch.profitPerUnit },
      hour: runs === Infinity ? 'unbounded' : { quantity: quantity * runs, profit: batch.profitPerHour * runs },
    }
  }

  const base = acquisitionPlan(id, book, { ...settings, quantities: { [id]: 1 } }, strategy, root)
  if (base.cost == null || !base.jobs.size) return null
  const quantity = period(id, base.jobs)
  if (!quantity) return null
  const full = at(quantity)
  if (full.profitPerUnit == null) return null
  const result: Potential = {
    assumed: full.assumedYield,
    unit: { quantity, profit: full.profitPerUnit },
    hour: null,
  }
  if (!full.totalTimeMs || full.profitPerHour == null) return result
  if (full.profitPerUnit <= 0) {
    // Minimising losses per hour is different from maximising throughput.
    // Beyond one period, concatenate a full period and the remainder.
    // The resulting hourly rate is a weighted average. Finishing sooner
    // can only make a negative hourly rate worse. Partial final crafts
    // cost the same as full ones, so only consider complete crafts.
    let best = { quantity, profit: full.profitPerHour }
    result.approximate = !full.exact && full.profitPerUnit < 0
    const step = 'output' in root ? outputUnits(root, settings) : 1
    const limit = Math.min(quantity, 256 * step)
    if (full.profitPerUnit < 0 && ('output' in root || !Number.isInteger(base.jobs.get(id)!.yield))) {
      if (limit < quantity) result.sampled = limit
      for (let q = step; q <= limit && q < quantity; q += step) {
        const batch = at(q)
        const profit = batch.profitPerHour
        if (profit != null && (profit > best.profit || (profit === best.profit && q < best.quantity))) {
          best = { quantity: q, profit }
          result.approximate = !batch.exact
        }
      }
    }
    result.hour = best
    return result
  }
  if (workers === Infinity) return { ...result, hour: 'unbounded' }
  // Hourly profit is bounded by the no-waste margin times crew throughput.
  // Repeating the period N times guarantees whole waves for every job.
  // Check smaller multiples first for schedules that already hit the bound.
  const multiples = Array.from({ length: Math.min(64, workers) }, (_, i) => i + 1)
  if (workers > multiples.length) multiples.push(workers)
  for (const k of multiples) {
    if (!Number.isSafeInteger(quantity * k)) break
    const batch = k === 1 ? full : at(quantity * k)
    if (batch.crewTimeMs && batch.crewTimeMs * workers === full.totalTimeMs * k &&
      batch.profitPerHour != null && batch.cost === full.cost! * k) {
      result.hour = { quantity: quantity * k, profit: batch.profitPerHour }
      break
    }
  }
  return result
}
