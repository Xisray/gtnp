import type { ItemStack } from './models/crew'

export type Job = { runs: number; duration: number; yield: number; inputs: ItemStack[] }

// Different items often have identical production graphs. Cache by structure,
// independent of item IDs, so filtering the catalog doesn't repeat the search.
const schedules = new Map<string, { time: number; exact: boolean }>()

// Each run occupies one worker. Completed batches enter a shared inventory,
// so another branch can consume leftovers as soon as they become available.
export function schedule(root: string, jobs: Map<string, Job>, workers = Infinity) {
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
  if (workers === 1) return { time: work, exact: true }
  // Whole waves at every step attain the work bound, even if a greedy
  // schedule would start a dependent job early and leave a worker idle.
  if (tasks.every(t => t.runs % workers === 0)) return { time: work / workers, exact: true }
  if (workers >= count) return { time: critical, exact: true }
  if (tasks.length === 1) return { time: Math.ceil(count / workers) * tasks[0].duration, exact: true }
  const last = tasks[tasks.length - 1]
  const lower = Math.max(critical, Math.ceil(work / workers),
    last.runs === 1 ? Math.ceil((work - last.duration) / workers) + last.duration : 0)
  // Bound interactive work for very large orders with a feasible, stage-by-stage schedule.
  if (count > 500) {
    const time = tasks.reduce((sum, t) => sum + Math.ceil(t.runs / workers) * t.duration, 0)
    return { time, exact: time === lower }
  }
  const key = JSON.stringify([workers, tasks])
  const cached = schedules.get(key)
  if (cached) return cached
  const priority = tasks.map((_, i) => i).sort((a, b) => tasks[b].priority - tasks[a].priority)
  type Running = { index: number; end: number }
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
      search(now, left, stock, [...active, { index: i, end: now + task.duration }], p)
      for (const n of task.needs) stock[n.index] += n.quantity
      left[i]++
      if (best === lower || budget <= 0) return
    }
    if (!active.length) {
      if (!left.some(Boolean)) best = Math.min(now, best)
      return
    }
    const next = Math.min(...active.map(a => a.end))
    const available = stock.slice()
    for (const a of active) if (a.end === next) available[a.index] += tasks[a.index].yield
    search(next, left, available, active.filter(a => a.end > next), 0)
  }
  search(0, tasks.map(t => t.runs), tasks.map(() => 0), [], 0)
  const result = { time: best, exact: best === lower || budget > 0 }
  if (schedules.size >= 2048) schedules.clear()
  schedules.set(key, result)
  return result
}
