import type { Allocation } from './missionPlan'
import type { ItemStack } from './models/crew'

export type Dispatch = { id: string; start: number; parallel: number; waves: number }
export type Job = { runs: number; duration: number; yield: number; inputs: ItemStack[]; lines?: Allocation[] }

// Mission outputs arrive separately, even for the same material. A mission
// shared by different materials has one lock across the entire recipe.
function supplySchedule(jobs: Map<string, Job>, workers: number, trace?: Dispatch[]) {
  const tasks = [...jobs].flatMap(([id, job]) => job.lines
    ? job.lines.map(l => ({ id, lock: l.id, left: l.runs, units: l.units, duration: l.duration, inputs: job.inputs }))
    : [{ id, lock: '', left: job.runs, units: job.yield, duration: job.duration, inputs: job.inputs }])
  tasks.sort((a, b) => Number(!!b.lock) - Number(!!a.lock))
  const work = tasks.reduce((n, t) => n + t.duration * t.left, 0)
  // Keep the catalog responsive for huge orders. Jobs were inserted in
  // dependency order. A serial mission stage always respects all locks.
  if (workers === 1 || tasks.reduce((n, t) => n + t.left, 0) > 10000) {
    let time = 0
    for (const t of tasks) {
      const parallel = t.lock ? 1 : Math.min(t.left, workers)
      const waves = Math.floor(t.left / parallel)
      trace?.push({ id: t.id, start: time, parallel, waves })
      time += waves * t.duration
      if (t.left % parallel) {
        trace?.push({ id: t.id, start: time, parallel: t.left % parallel, waves: 1 })
        time += t.duration
      }
    }
    return { time, exact: workers === 1, workers: Math.min(workers, Math.max(...tasks.map(t => t.lock ? 1 : t.left))) }
  }
  let now = 0, peak = 0
  const stock = new Map<string, number>()
  let active: { task: typeof tasks[number]; count: number; end: number }[] = []
  const locked = new Set<string>()
  while (true) {
    let busy = active.reduce((n, a) => n + a.count, 0)
    tasks.sort((a, b) => b.duration * (b.lock ? b.left : 1) - a.duration * (a.lock ? a.left : 1))
    for (const task of tasks) {
      if (!task.left || locked.has(task.lock)) continue
      let count = Math.min(workers - busy, task.lock ? 1 : task.left)
      for (const m of task.inputs) {
        count = Math.min(count, Math.floor(((stock.get(m.itemId) ?? 0) + 1e-9) / m.quantity))
      }
      if (!count) continue
      for (const m of task.inputs) stock.set(m.itemId, stock.get(m.itemId)! - count * m.quantity)
      if (task.lock) locked.add(task.lock)
      task.left -= count
      busy += count
      active.push({ task, count, end: now + task.duration })
      trace?.push({ id: task.id, start: now, parallel: count, waves: 1 })
    }
    peak = Math.max(peak, busy)
    if (!active.length) break
    now = Math.min(...active.map(a => a.end))
    for (const { task, count, end } of active) if (end === now) {
      locked.delete(task.lock)
      stock.set(task.id, (stock.get(task.id) ?? 0) + count * task.units)
    }
    active = active.filter(a => a.end > now)
  }
  const independent = new Set(tasks.filter(t => t.lock).map(t => t.lock)).size === tasks.filter(t => t.lock).length
  return { time: now, workers: peak, exact: now * workers === work || (workers === Infinity && independent) }
}

export function usesMissions(jobs: Map<string, Job>) {
  return [...jobs.values()].some(job => job.lines)
}

// Different items often have identical production graphs. Cache by structure,
// independent of item IDs, so filtering the catalog doesn't repeat the search.
const schedules = new Map<string, { time: number; exact: boolean }>()

// Reuse a proven plan if the user switches from unlimited to a sufficient
// explicit crew. Match the entire graph, including yields and input amounts.
type MinimumPlan = { workers: number; time: number; entries: Dispatch[] }
let recent: { root: string; key: string; plan: MinimumPlan; unlimited: boolean } | undefined

export function rememberMinimum(root: string, jobs: Map<string, Job>, plan: MinimumPlan, unlimited = true) {
  recent = { root, key: JSON.stringify([...jobs]), plan: structuredClone(plan), unlimited }
}

// Each run occupies one worker. Completed batches enter a shared inventory,
// so another branch can consume leftovers as soon as they become available.
export function schedule(root: string, jobs: Map<string, Job>, workers = Infinity, trace?: Dispatch[]) {
  if (usesMissions(jobs)) return supplySchedule(jobs, workers, trace)
  if (
    workers !== Infinity &&
    recent?.root === root &&
    (workers === recent.plan.workers || (recent.unlimited && workers > recent.plan.workers)) &&
    recent.key === JSON.stringify([...jobs])
  ) {
    if (trace) for (const entry of recent.plan.entries) trace.push({ ...entry })
    return { time: recent.plan.time, exact: true }
  }
  const order: string[] = []
  const visited = new Set<string>()
  function visit(id: string) {
    if (visited.has(id)) return
    visited.add(id)
    for (const input of jobs.get(id)!.inputs) visit(input.itemId)
    order.push(id)
  }
  visit(root)
  const tasks = order.map((id) => {
    const job = jobs.get(id)!
    return {
      runs: job.runs,
      duration: job.duration,
      yield: job.yield,
      priority: job.duration,
      needs: job.inputs.map((m) => ({ index: order.indexOf(m.itemId), quantity: m.quantity })),
    }
  })
  let work = 0,
    count = 0,
    critical = 0
  for (let i = tasks.length - 1; i >= 0; i--) {
    const t = tasks[i]
    count += t.runs
    work += t.runs * t.duration
    critical = Math.max(critical, t.priority)
    for (const { index } of t.needs) {
      const child = tasks[index]
      child.priority = Math.max(child.priority, t.priority + child.duration)
    }
  }
  function stages() {
    let time = 0
    tasks.forEach((task, i) => {
      const waves = Math.floor(task.runs / workers)
      const remainder = task.runs % workers
      if (waves) trace?.push({ id: order[i], start: time, parallel: workers, waves })
      time += waves * task.duration
      if (remainder) {
        trace?.push({ id: order[i], start: time, parallel: remainder, waves: 1 })
        time += task.duration
      }
    })
    return time
  }
  if (tasks.length === 1 || tasks.every((t) => t.runs % workers === 0)) return { time: stages(), exact: true }
  if (workers >= count) {
    if (trace) {
      const ends: number[] = []
      tasks.forEach((task, i) => {
        const start = Math.max(0, ...task.needs.map((n) => ends[n.index]))
        ends.push(start + task.duration)
        trace.push({ id: order[i], start, parallel: task.runs, waves: 1 })
      })
      trace.sort((a, b) => a.start - b.start)
    }
    return { time: critical, exact: true }
  }
  const last = tasks[tasks.length - 1]
  const lower = Math.max(
    critical,
    Math.ceil(work / workers),
    last.runs === 1 ? Math.ceil((work - last.duration) / workers) + last.duration : 0,
  )
  // Bound interactive work for very large orders with a feasible, stage-by-stage schedule.
  if (count > 500) {
    const time = stages()
    return { time, exact: time === lower }
  }
  const key = JSON.stringify([workers, tasks])
  const cached = schedules.get(key)
  if (cached && !trace) return cached
  const priority = tasks.map((_, i) => i).sort((a, b) => tasks[b].priority - tasks[a].priority)
  type Running = { index: number; end: number }
  const path: Dispatch[] = []
  let best = work
  // Explore alternative starts, including deliberate idle time, after the
  // first critical-path list schedule. Skip permutations at the same instant.
  let budget = count <= 16 ? 4000 : 0
  function search(now: number, left: number[], stock: number[], active: Running[], start: number) {
    if (now >= best || best === lower) return
    let branched = false
    for (let p = start; active.length < workers && p < priority.length; p++) {
      const i = priority[p]
      const task = tasks[i]
      if (!left[i] || task.needs.some((n) => stock[n.index] + 1e-9 < n.quantity)) continue
      if (branched && budget-- <= 0) return
      branched = true
      left[i]--
      for (const n of task.needs) stock[n.index] -= n.quantity
      if (trace) path.push({ id: order[i], start: now, parallel: 1, waves: 1 })
      search(now, left, stock, [...active, { index: i, end: now + task.duration }], p)
      if (trace) path.pop()
      for (const n of task.needs) stock[n.index] += n.quantity
      left[i]++
      if (best === lower || budget <= 0) return
    }
    if (!active.length) {
      if (!left.some(Boolean)) {
        best = now
        if (trace) {
          trace.length = 0
          for (const entry of path) {
            const prev = trace.at(-1)
            if (prev?.id === entry.id && prev.start === entry.start) prev.parallel++
            else trace.push({ ...entry })
          }
        }
      }
      return
    }
    const next = Math.min(...active.map((a) => a.end))
    const available = stock.slice()
    for (const a of active) if (a.end === next) available[a.index] += tasks[a.index].yield
    search(
      next,
      left,
      available,
      active.filter((a) => a.end > next),
      0,
    )
  }
  search(
    0,
    tasks.map((t) => t.runs),
    tasks.map(() => 0),
    [],
    0,
  )
  if (trace && !trace.length) stages()
  const result = { time: best, exact: best === lower || budget > 0 }
  if (schedules.size >= 2048) schedules.clear()
  schedules.set(key, result)
  return result
}

// Search backwards from the unlimited finish time. A producer can be
// scheduled once enough of its consumers have finished in reverse. Reserve
// only the output still needed by the remaining consumers, so branches may
// share batches and start at different times.
function atDeadline(jobs: Map<string, Job>, earliest: Dispatch[], horizon: number, capacity: number) {
  const tasks = earliest
    .map(({ id, start }) => {
      const job = jobs.get(id)!
      const deadline = horizon - start
      return { ...job, id, deadline, latest: deadline - job.duration }
    })
    .sort((a, b) => a.latest - b.latest || b.duration - a.duration)
  const consumers = tasks.map((t) =>
    tasks.flatMap((other, index) =>
      other.inputs.filter((m) => m.itemId === t.id).map((m) => ({ index, units: m.quantity })),
    ),
  )
  // Every worker has only floor(window / unit) complete slots. Testing
  // several units catches unavoidable gaps between indivisible runs.
  const units = new Set<number>()
  for (const t of tasks)
    for (let k = 1; k <= (capacity <= 3 ? 2 : 16); k++) {
      if (t.duration % k === 0) units.add(t.duration / k)
    }
  type Batch = { index: number; end: number; count: number }
  const path: Dispatch[] = []
  const failed = new Set<string>()

  // In reverse, completed crafts release missions. Missions of equal
  // duration release nothing and have identical deadlines. Their labels
  // matter for the trace, but not for feasibility of the remaining work.
  const groups = tasks.map((task, i) =>
    task.inputs.length ? i : tasks.findIndex((t) => !t.inputs.length && t.duration === task.duration),
  )
  function stateKey(now: number, left: number[], active: Batch[]) {
    const totals = tasks.map(() => 0)
    left.forEach((n, i) => {
      totals[groups[i]] += n
    })
    const running = new Map<number, number>()
    for (const a of active) {
      const key = a.end * (tasks.length + 1) + (tasks[a.index].inputs.length ? a.index + 1 : 0)
      running.set(key, (running.get(key) ?? 0) + a.count)
    }
    return now + ':' + totals.join() + ':' + [...running].sort((a, b) => a[0] - b[0]).join()
  }

  function search(now: number, left: number[], active: Batch[]): boolean {
    if (!left.some(Boolean)) return true
    const key = stateKey(now, left, active)
    if (failed.has(key)) return false
    const unfinished = left.slice()
    let free = capacity
    let work = 0
    for (const { index, count, end } of active) {
      unfinished[index] += count
      free -= count
      work += count * (end - now)
    }
    const ready: number[] = []
    const readyCounts: number[] = []
    let pending = 0
    let available = 0
    for (const [i, t] of tasks.entries()) {
      if (!left[i]) continue
      if (now > t.latest) return false
      work += left[i] * t.duration
      const demand = consumers[i].reduce((sum, c) => sum + unfinished[c.index] * c.units, 0)
      const ratio = demand / t.yield
      const reserved = demand ? Math.ceil(ratio - Math.min(1e-7, 8 * Number.EPSILON * ratio)) : 0
      const count = left[i] - reserved
      pending += left[i] - count
      if (count > 0) {
        ready.push(i)
        readyCounts[i] = count
        available += count
      }
      if (t.latest === now && count < left[i]) return false
    }
    // Fix every run with no slack before branching. Remaining slot
    // bounds then include the time occupied by these compulsory runs.
    const forced = ready.filter((i) => tasks[i].latest === now)
    if (forced.length) {
      const next = left.slice()
      for (const i of forced) {
        free -= left[i]
        if (free < 0) return false
        next[i] = 0
      }
      const running = active.slice()
      for (const i of forced) {
        running.push({ index: i, end: now + tasks[i].duration, count: left[i] })
        path.push({ id: tasks[i].id, start: horizon - now - tasks[i].duration, parallel: left[i], waves: 1 })
      }
      if (search(now, next, running)) return true
      path.length -= forced.length
      return false
    }
    if (work > capacity * (horizon - now)) return false

    // Once only one kind of run remains and all inputs are available,
    // fill each worker's remaining interval directly, even for huge orders.
    if (!pending && ready.length === 1) {
      const i = ready[0]
      const task = tasks[i]
      const before = path.length
      let remaining = left[i]
      for (const { end, count } of [{ end: now, count: free }, ...active]) {
        if (!count) continue
        const slots = Math.max(0, Math.floor((task.deadline - end) / task.duration))
        const waves = Math.min(slots, Math.floor(remaining / count))
        if (waves) {
          path.push({ id: task.id, start: horizon - end - waves * task.duration, parallel: count, waves })
          remaining -= count * waves
        }
        if (remaining && waves < slots) {
          path.push({
            id: task.id,
            start: horizon - end - (waves + 1) * task.duration,
            parallel: remaining,
            waves: 1,
          })
          remaining = 0
        }
        if (!remaining) return true
      }
      path.length = before
      return false
    }

    const nextEnd = Math.min(
      horizon,
      ...active.map((a) => a.end),
      ...ready.map((i) => now + tasks[i].duration),
    )
    const limits = new Map<number, number>()
    let idleLimit = free
    for (const unit of units) {
      // An idle companion can start a ready job now or wait for a completion.
      // In either case round each uninterrupted interval separately.
      const window = horizon - now
      const firstSlots = Math.max(
        Math.floor((horizon - nextEnd) / unit),
        ...ready.map(
          (i) => Math.floor(tasks[i].duration / unit) + Math.floor((window - tasks[i].duration) / unit),
        ),
      )
      let slots = free * firstSlots
      for (const a of active) slots += a.count * Math.floor((horizon - a.end) / unit)
      for (const [i, t] of tasks.entries()) slots -= left[i] * Math.floor(t.duration / unit)
      if (slots < 0) return false
      if (slots < free) {
        const mustStart = Math.floor((horizon - nextEnd) / unit) < firstSlots
        let efficient = 0
        for (const i of ready) {
          const duration = tasks[i].duration
          if (Math.floor(duration / unit) + Math.floor((window - duration) / unit) < firstSlots)
            limits.set(i, Math.min(slots, limits.get(i) ?? free))
          else efficient += readyCounts[i]
        }
        if (mustStart) {
          if (efficient + slots < free) return false
          idleLimit = Math.min(idleLimit, slots)
        }
      }
    }

    // At each latest start, count the batches that must still be running.
    // Also bound the number of equal-or-longer runs that fit before a deadline.
    for (const [i, t] of tasks.entries()) {
      if (!left[i]) continue
      let overlap = 0,
        long = 0,
        slots = free * Math.floor((t.deadline - now) / t.duration)
      for (const a of active) {
        if (a.end > t.latest) overlap += a.count
        slots += a.count * Math.max(0, Math.floor((t.deadline - a.end) / t.duration))
      }
      for (const [j, other] of tasks.entries()) {
        if (other.latest <= t.latest && now + other.duration > t.latest) overlap += left[j]
        if (other.deadline <= t.deadline && other.duration >= t.duration) long += left[j]
      }
      if (overlap > capacity || long > slots) return false
    }

    // Identical starts form one integer choice. Between completions no
    // resources become available, so an earlier start always dominates.
    function assign(pos: number, idle: number, remaining: number): boolean {
      if (!idle || pos === ready.length) {
        if (!active.length || idle > idleLimit) return false
        const next = Math.min(...active.map((a) => a.end))
        return search(
          next,
          left.slice(),
          active.filter((a) => a.end > next),
        )
      }
      const i = ready[pos]
      const t = tasks[i]
      const count = readyCounts[i]
      // Ready leaf runs of the same length are interchangeable. Taking
      // any of the later group before exhausting this one is redundant.
      const duplicate =
        !t.inputs.length &&
        ready
          .slice(0, pos)
          .some((j) => !tasks[j].inputs.length && tasks[j].duration === t.duration && readyCounts[j] > 0)
      const min = Math.min(count, Math.max(0, idle - Math.min(idleLimit, pending) - (remaining - count)))
      for (let n = duplicate ? 0 : Math.min(idle, count, limits.get(i) ?? idle); n >= min; n--) {
        readyCounts[i] = count - n
        if (n) {
          left[i] -= n
          active.push({ index: i, end: now + t.duration, count: n })
          path.push({ id: t.id, start: horizon - now - t.duration, parallel: n, waves: 1 })
        }
        if (assign(pos + 1, idle - n, remaining - count)) return true
        readyCounts[i] = count
        if (n) {
          path.pop()
          active.pop()
          left[i] += n
        }
      }
      return false
    }
    if (assign(0, free, available)) return true
    if (failed.size < 500000) failed.add(key)
    return false
  }
  if (
    search(
      0,
      tasks.map((t) => t.runs),
      [],
    )
  )
    return path.sort((a, b) => a.start - b.start)
}

export function dispatchPlan(root: string, jobs: Map<string, Job>, workers = Infinity) {
  let entries: Dispatch[] = []
  if (usesMissions(jobs)) return { entries, ...supplySchedule(jobs, workers, entries) }
  const initial = schedule(root, jobs, workers, entries)
  let time = initial.time
  if (workers !== Infinity && !initial.exact) {
    // The catalog's fast schedule is only an upper bound. An optimal
    // left-shifted schedule starts at completions, hence all its times
    // are multiples of the greatest common divisor of the durations.
    const earliest: Dispatch[] = []
    const critical = schedule(root, jobs, Infinity, earliest).time
    let work = 0
    let tick = 0
    for (const { id, parallel } of earliest) {
      let duration = jobs.get(id)!.duration
      work += duration * parallel
      while (duration) [tick, duration] = [duration, tick % duration]
    }
    const last = jobs.get(root)!
    const tail = last.runs === 1 ? last.duration : 0
    let low = Math.max(critical / tick, Math.ceil((work - tail) / workers / tick) + tail / tick)
    let high = time / tick
    if (!Number.isSafeInteger(high)) throw new RangeError('Order duration exceeds safe precision')
    // A critical chain contains whole runs and ends with a root run.
    // Skip gaps between possible chain lengths when the set is small.
    const sums = new Set([last.duration / tick])
    outer: for (const { id, parallel } of earliest) {
      const duration = jobs.get(id)!.duration / tick
      let remaining = parallel - Number(id === root)
      for (let size = 1; remaining; size *= 2) {
        const take = Math.min(size, remaining)
        remaining -= take
        for (const sum of [...sums]) {
          if (sum + take * duration <= high) sums.add(sum + take * duration)
          if (sums.size > 20000) break outer
        }
      }
    }
    sums.add(high)
    const candidates =
      sums.size > 20000 ? null : [...sums].filter((n) => n >= low && n <= high).sort((a, b) => a - b)
    if (candidates) {
      low = 0
      high = candidates.length - 1
    }
    while (low < high) {
      const mid = low + Math.floor((high - low) / 2)
      const candidate = atDeadline(jobs, earliest, (candidates?.[mid] ?? mid) * tick, workers)
      if (candidate) {
        entries = candidate
        high = mid
      } else low = mid + 1
    }
    time = (candidates?.[high] ?? high) * tick
  } else if (workers === Infinity) {
    // All batches start as soon as their inputs finish. Count concurrent runs,
    // releasing companions before assigning new work at the same instant.
    const earliest = entries
    const changes = new Map<number, number>()
    for (const { id, start, parallel } of entries) {
      const end = start + jobs.get(id)!.duration
      changes.set(start, (changes.get(start) ?? 0) + parallel)
      changes.set(end, (changes.get(end) ?? 0) - parallel)
    }
    workers = 0
    let busy = 0
    for (const t of [...changes.keys()].sort((a, b) => a - b)) {
      busy += changes.get(t)!
      workers = Math.max(workers, busy)
    }
    // Feasibility is monotone: every larger crew can follow the same plan.
    const work = earliest.reduce((sum, e) => sum + jobs.get(e.id)!.duration * e.parallel, 0)
    let low = Math.max(1, Math.ceil(work / time))
    while (low < workers && Number.isSafeInteger(workers)) {
      const mid = low + Math.floor((workers - low) / 2)
      const candidate = atDeadline(jobs, earliest, time, mid)
      if (candidate) {
        workers = mid
        entries = candidate
      } else low = mid + 1
    }
    rememberMinimum(root, jobs, { entries, workers, time })
  }
  return { entries, workers, time, exact: true }
}
