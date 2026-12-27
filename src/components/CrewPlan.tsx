import { useEffect, useState } from 'react'
import type { Context } from './Acquisition'
import type { Mission, Recipe } from '../models/crew'
import type { AcquisitionStep } from '../models/profit'
import { acquisitionPlan } from '../profit'
import { dispatchPlan, rememberMinimum, type Job } from '../schedule'
import { formatDuration } from '../duration'
import { fmt } from '../columns'

type Route = ReturnType<typeof dispatchPlan>

// Cancel an obsolete search when the quantity or a component path changes.
// Use a structural key because acquisitionPlan rebuilds its map on each render.
function useMinimumCrew(root: string, jobs: Map<string, Job>, enabled: boolean) {
  const request = enabled ? JSON.stringify([root, [...jobs]]) : ''
  const [result, setResult] = useState<{ request: string; route?: Route }>()
  useEffect(() => {
    if (!request) return
    const [rootId, entries]: [string, [string, Job][]] = JSON.parse(request)
    const graph = new Map(entries)
    const worker = new Worker(new URL('../crewPlan.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Route>) => {
      rememberMinimum(rootId, graph, data)
      setResult({ request, route: data })
      worker.terminate()
    }
    worker.onerror = () => {
      setResult({ request })
      worker.terminate()
    }
    worker.postMessage({ root: rootId, jobs: graph })
    return () => worker.terminate()
  }, [request])
  return result?.request === request ? result : undefined
}

export function CrewPlan({ ctx, root }: { ctx: Context; root: Mission | Recipe }) {
  const { item, data, settings } = ctx
  const { jobs, plan, time, missing, assumedYield } = acquisitionPlan(
    item.id,
    undefined,
    settings,
    'self-supply',
    root,
  )
  const search = time != null && settings.companions == null && jobs.size > 1
  const result = useMinimumCrew(item.id, jobs, search)
  const route =
    time == null ? null : search ? result?.route : dispatchPlan(item.id, jobs, settings.companions)
  const names = new Map<string, string>()
  const totals = new Map<string, number>()
  const counted = new Set<string>()
  function collect({ itemId, source }: AcquisitionStep) {
    if (source.type === 'craft') source.inputs.forEach(collect)
    if (counted.has(itemId)) return
    counted.add(itemId)
    const product = data.products.get(itemId)
    const name = product?.name ?? itemId
    const runs = jobs.get(itemId)?.runs
    if (!runs) return
    let label = 'Craft · ' + name
    if (source.type === 'mission') {
      const mission = data.crew.missions.find((m) => m.id === source.missionId)!
      const reward = mission.rewardText?.trim().replace(/^.*?Yield:\s*/i, '') || product?.kind || name
      label = /grade\s*\d/i.test(reward) ? reward : 'Grade ' + mission.grade + ' · ' + reward
      names.set(itemId, mission.name + ' → ' + name)
    } else names.set(itemId, label)
    totals.set(label, (totals.get(label) ?? 0) + runs)
  }
  collect(plan)
  return (
    <section className="space-y-3 rounded border border-[#28799a] bg-linear-to-br from-[#082a40] to-[#000c17] p-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h5 className="font-bold tracking-wider text-[#ffce69] uppercase">
          Self supply · ×{fmt(plan.quantity)}
        </h5>
        {route && (
          <strong className="text-white">
            {settings.companions == null && 'Minimum · '}
            {fmt(route.workers)} {route.workers === 1 ? 'companion' : 'companions'}
            {settings.companions == null && ' at full speed'} · {!route.exact && '≈ '}
            {formatDuration(route.time)}
          </strong>
        )}
      </header>
      {search && !route && (
        <p role="status">{result ? 'Crew calculation failed.' : 'Calculating minimum crew…'}</p>
      )}
      <ul className="flex flex-wrap gap-2">
        {[...totals].map(([label, count]) => (
          <li key={label} className="rounded-sm border border-[#205577] bg-[#000e1b] px-2 py-1">
            <strong className="mr-2 text-[#ffce69]">{fmt(count)}×</strong>
            {label}
          </li>
        ))}
      </ul>
      {time == null &&
        [...names].map(([id, name]) => (
          <p key={id}>
            {fmt(jobs.get(id)?.runs)}× {name}
          </p>
        ))}
      {assumedYield && <p className="text-amber-200">Some yields are unknown. Run counts use assumptions.</p>}
      {route ? (
        <details open>
          <summary className="cursor-pointer text-[#74e7ff]">Dispatch order · elapsed time</summary>
          <ol className="mt-2 max-h-72 overflow-y-auto tabular-nums">
            {route.entries.map(({ id, start, parallel, waves }, i) => (
              <li
                key={i}
                className="grid grid-cols-[auto_1fr] gap-x-3 border-t border-[#19425c] py-2 sm:grid-cols-[7rem_1fr_auto]"
              >
                <strong className="text-[#63ddff]">+{formatDuration(start)}</strong>
                <span className="text-white">{names.get(id)}</span>
                <span className="max-sm:col-start-2">
                  {fmt(parallel)} crew × {fmt(waves)} {waves === 1 ? 'run' : 'runs'} ·{' '}
                  {formatDuration(jobs.get(id)!.duration)} each
                </span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-[#9bc6df]">
            Start matching times together. Mission yields are estimates. Each target is counted separately.
          </p>
        </details>
      ) : (
        <ul className="text-amber-200">
          {[
            ...new Set(
              missing.map((x) => (data.products.get(x.itemId)?.name ?? x.itemId) + ' · ' + x.reason),
            ),
          ].map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
