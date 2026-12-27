import type { ItemStack } from './models/crew'

export type Dispatch = { id: string; start: number; parallel: number; waves: number }
export type Job = { runs: number; duration: number; yield: number; inputs: ItemStack[] }

// Different items often have identical production graphs. Cache by structure,
// independent of item IDs, so filtering the catalog doesn't repeat the search.
const schedules = new Map<string, { time: number; exact: boolean }>()

// Each run occupies one worker. Completed batches enter a shared inventory,
// so another branch can consume leftovers as soon as they become available.
export function schedule(root: string, jobs: Map<string, Job>, workers = Infinity, trace?: Dispatch[]) {
  const order: string[] = []
  const visited = new Set<string>()
  function visit(id: string) {
    if (visited.has(id)) return
    visited.add(id)
    for (const input of jobs.get(id)!.inputs) visit(input.itemId)
    order.push(id)
  }
  visit(root)
  const tasks = order.map(id => {
    const job = jobs.get(id)!
    return { runs: job.runs, duration: job.duration, yield: job.yield, priority: job.duration,
      needs: job.inputs.map(m => ({ index: order.indexOf(m.itemId), quantity: m.quantity })) }
  })
  let work = 0, count = 0, critical = 0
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
  if (tasks.length === 1 || tasks.every(t => t.runs % workers === 0))
    return { time: stages(), exact: true }
  if (workers >= count) {
    if (trace) {
      const ends: number[] = []
      tasks.forEach((task, i) => {
        const start = Math.max(0, ...task.needs.map(n => ends[n.index]))
        ends.push(start + task.duration)
        trace.push({ id: order[i], start, parallel: task.runs, waves: 1 })
      })
      trace.sort((a, b) => a.start - b.start)
    }
    return { time: critical, exact: true }
  }
  const last = tasks[tasks.length - 1]
  const lower = Math.max(critical, Math.ceil(work / workers),
    last.runs === 1 ? Math.ceil((work - last.duration) / workers) + last.duration : 0)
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
      if (!left[i] || task.needs.some(n => stock[n.index] + 1e-9 < n.quantity)) continue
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
    const next = Math.min(...active.map(a => a.end))
    const available = stock.slice()
    for (const a of active) if (a.end === next) available[a.index] += tasks[a.index].yield
    search(next, left, available, active.filter(a => a.end > next), 0)
  }
  search(0, tasks.map(t => t.runs), tasks.map(() => 0), [], 0)
  if (trace && !trace.length) stages()
  const result = { time: best, exact: best === lower || budget > 0 }
  if (schedules.size >= 2048) schedules.clear()
  schedules.set(key, result)
  return result
}

export function dispatchPlan(root: string, jobs: Map<string, Job>, workers = Infinity) {
  let entries: Dispatch[] = []
  const { time, exact } = schedule(root, jobs, workers, entries)
  if (workers === Infinity) {
    // All batches start as soon as their inputs finish. Count concurrent runs,
    // releasing companions before assigning new work at the same instant.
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
    // Try fitting shorter branches into slack without extending the critical path.
    const work = [...jobs.values()].reduce((sum, j) => sum + j.duration * j.runs, 0)
    let low = Math.ceil(work / time)
    while (low < workers && Number.isSafeInteger(workers)) {
      const mid = low + Math.floor((workers - low) / 2)
      const candidate: Dispatch[] = []
      if (schedule(root, jobs, mid, candidate).time === time) {
        workers = mid
        entries = candidate
      } else low = mid + 1
    }
  }
  return { entries, workers, time, exact }
}
