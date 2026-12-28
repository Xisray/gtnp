export type MissionStrategy = 'fastest' | 'profit'
export type Option = {
  id: string
  name: string
  duration: number
  cost: number
  units: number
  assumed: boolean
}
export type Allocation = Option & { runs: number }

// Fixed counts must fit both the crew and each mission's exclusive timeline.
// A left-shifted schedule only needs starts at zero or at a completion.
function fits(lines: Allocation[], workers: number, limit: number) {
  if (limit === Number.MAX_SAFE_INTEGER || workers >= lines.length || workers === 1) return true
  const shortest = Math.min(...lines.map(l => l.duration))
  const count = lines.reduce((n, l) => n + l.runs, 0)
  if (count > workers * Math.floor(limit / shortest)) return false
  if (lines.every(l => l.duration === shortest)) return true
  // A whole mission can often stay on one companion for all its runs.
  // This is a sufficient certificate, including for very large batches.
  const loads = Array<number>(workers).fill(0)
  const chains = lines.map(l => l.duration * l.runs).sort((a, b) => b - a)
  for (const chain of chains) loads[loads.indexOf(Math.min(...loads))] += chain
  if (Math.max(...loads) <= limit) return true
  // Bound each companion's usable slots separately. A gap at the
  // end of one timeline cannot complete a run on another timeline.
  const units = new Set(lines.flatMap(l => [l.duration, l.duration / 2]))
  for (const unit of units) {
    const required = lines.reduce((n, l) => n + l.runs * Math.floor(l.duration / unit), 0)
    if (required > workers * Math.floor(limit / unit)) return false
  }
  const failed = new Set<string>()
  const left = lines.map(l => l.runs)
  const ends = lines.map(() => 0)
  function visit(now: number, first: number): boolean {
    const ready: number[] = []
    let free = workers, next = Infinity, work = 0
    for (const [i, line] of lines.entries()) {
      const remaining = Math.max(0, ends[i] - now) + left[i] * line.duration
      if (remaining > limit - now) return false
      work += remaining
      if (ends[i] > now) {
        free--
        next = Math.min(next, ends[i])
      } else if (left[i] && i >= first) ready.push(i)
    }
    if (work > workers * (limit - now)) return false
    if (!left.some(Boolean)) return true
    const earliest = Math.min(next, ...ready.map(i => now + lines[i].duration))
    if (free > ready.length && work + (free - ready.length) * (earliest - now) > workers * (limit - now)) return false
    if (!first) {
      for (const unit of units) {
        let slots = free * Math.floor((limit - now) / unit)
        for (const [i, line] of lines.entries()) {
          if (ends[i] > now) slots += Math.floor((limit - ends[i]) / unit)
          slots -= left[i] * Math.floor(line.duration / unit)
        }
        if (slots < 0) return false
      }
    }
    for (const [i, line] of lines.entries()) {
      if (ends[i] <= now && left[i] && (i < first || !free) && left[i] * line.duration > limit - earliest) return false
    }
    const key = [now, first, ...left, ...ends.map(t => Math.max(now, t))].join()
    if (failed.has(key)) return false
    if (free) {
      ready.sort((a, b) => left[b] * lines[b].duration - left[a] * lines[a].duration)
      for (const i of ready) {
        left[i]--
        ends[i] = now + lines[i].duration
        if (visit(now, i + 1)) return true
        ends[i] = now
        left[i]++
      }
    }
    if (next < limit && work + free * (next - now) <= workers * (limit - now) && visit(next, 0)) return true
    failed.add(key)
    return false
  }
  return visit(0, 0)
}

function wholeRuns(needed: number, units: number, target = needed) {
  const ratio = needed / units
  const nearest = Math.round(ratio)
  return Math.max(0, Math.abs(ratio - nearest) <= Math.min(1e-7, 16 * Number.EPSILON * target / units)
    ? nearest : Math.ceil(ratio))
}

// Recipes share many material demands. Keep a bounded cache of solved
// allocations, including observed yields and the complete eligible set.
const plans = new Map<string, ReturnType<typeof solve>>()

export function missionPlan(options: Option[], target: number, companions = Infinity,
  strategy: MissionStrategy = 'fastest') {
  if (options.length < 2) return solve(options, target, companions, strategy)
  const key = JSON.stringify([options, target, companions, strategy])
  const cached = plans.get(key)
  if (cached !== undefined) return cached
  const result = solve(options, target, companions, strategy)
  if (plans.size >= 2048) plans.clear()
  plans.set(key, result)
  return result
}

function solve(options: Option[], target: number, companions: number, strategy: MissionStrategy) {
  // For equal yields, a more expensive mission can never be part of a
  // minimum-cost plan, since the cheaper mission can run sequentially.
  if (strategy === 'profit' && options.every(o => o.units === options[0].units)) {
    const cheapest = Math.min(...options.map(o => o.cost))
    options = options.filter(o => o.cost === cheapest)
  }
  const workers = Math.min(companions, options.length)
  const tolerance = 16 * Number.EPSILON * target
  if (!workers || target <= 0) return null
  if (options.length === 1) {
    const o = options[0]
    const runs = wholeRuns(target, o.units)
    const time = runs * o.duration
    return { lines: [{ ...o, runs }], time, work: time, cost: o.cost * runs }
  }
  const bySpeed = [...options].sort((a, b) => b.units / b.duration - a.units / a.duration)
  const byCost = [...bySpeed].sort((a, b) => a.cost / a.units - b.cost / b.units)
  // Revenue is fixed. Search whole-run combinations with an optional deadline
  // and budget. Fractional capacity bounds prune impossible partial plans.
  function find(limit: number, budget: number, minimize: boolean) {
    const order = minimize || strategy === 'profit' ? byCost : bySpeed
    let best: Allocation[] | undefined
    const lines: Allocation[] = []
    function visit(i: number, need: number, cost: number, work: number): boolean {
      if (cost > budget) return false
      if (need <= tolerance) {
        if (!fits(lines, workers, limit)) return false
        best = lines.slice()
        budget = cost - 1
        return !minimize
      }
      if (i === order.length) return false
      let capacity = workers * limit - work
      let remaining = need
      for (const o of bySpeed) {
        if (order.indexOf(o) < i) continue
        const n = Math.min(Math.floor(limit / o.duration), capacity / o.duration)
        remaining -= n * o.units
        capacity -= n * o.duration
        if (remaining <= tolerance) break
      }
      if (remaining > tolerance) return false
      const o = order[i]
      // Even if all later missions run continuously, the current one
      // must cover the remaining deficit.
      let deficit = need
      for (let j = i + 1; j < order.length; j++) {
        deficit -= Math.floor(limit / order[j].duration) * order[j].units
      }
      const min = wholeRuns(deficit, o.units, target)
      const required = wholeRuns(need, o.units, target)
      const max = Math.min(required, Math.floor(limit / o.duration),
        Math.floor((workers * limit - work) / o.duration), o.cost ? Math.floor((budget - cost) / o.cost) : Infinity)
      for (let n = max; n >= min; n--) {
        const rest = n === required ? 0 : need - n * o.units
        const spent = cost + n * o.cost
        if (rest && i + 1 === order.length) break
        const next = order[i + 1]
        if (order === byCost && rest && spent + rest * next.cost / next.units > budget + 1e-8) break
        if (n) lines.push({ ...o, runs: n })
        if (visit(i + 1, rest, spent, work + n * o.duration)) return true
        if (n) lines.pop()
      }
      return false
    }
    visit(0, target, 0, 0)
    return best
  }
  const total = (lines: Allocation[], key: 'cost' | 'duration') =>
    lines.reduce((sum, l) => sum + l.runs * l[key], 0)
  const cheapest = strategy === 'profit' ? find(Number.MAX_SAFE_INTEGER, Infinity, true) : undefined
  const budget = cheapest ? total(cheapest, 'cost') : Infinity
  let high = cheapest ? total(cheapest, 'duration') :
    Math.min(...options.map(o => wholeRuns(target, o.units) * o.duration))
  let low = Math.max(0, Math.floor(target / bySpeed.slice(0, workers).reduce((s, o) => s + o.units / o.duration, 0)) - 1)
  // Completion times are sums of durations. Search only their common ticks.
  let tick = 0
  for (const o of options) {
    let d = o.duration
    while (d) [tick, d] = [d, tick % d]
  }
  high = Math.round(high / tick)
  low = Math.floor(low / tick)
  while (low < high) {
    const mid = low + Math.floor((high - low) / 2)
    if (mid === high || mid + 1 === mid) return null
    if (find(mid * tick, budget, false)) high = mid
    else low = mid + 1
  }
  high *= tick
  const lines = find(high, budget, !cheapest)
  if (!lines) return null
  return { lines, time: high, cost: total(lines, 'cost'), work: total(lines, 'duration') }
}
