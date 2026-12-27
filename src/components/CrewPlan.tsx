import { useEffect, useState } from 'react'
import { dispatchPlan, rememberMinimum, type Job } from '../schedule'
type Route = ReturnType<typeof dispatchPlan>

// Cancel an obsolete search when the quantity or a component path changes.
// Use a structural key because acquisitionPlan rebuilds its map on each render.
export function useCrewTime(root: string, jobs: Map<string, Job>, enabled: boolean, workers?: number) {
  const request = enabled ? JSON.stringify([root, [...jobs], workers]) : ''
  const [result, setResult] = useState<{ request: string; route?: Route }>()
  useEffect(() => {
    if (!request) return
    const [rootId, entries]: [string, [string, Job][]] = JSON.parse(request)
    const graph = new Map(entries)
    const worker = new Worker(new URL('../crewPlan.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Route>) => {
      rememberMinimum(rootId, graph, data, workers == null)
      setResult({ request, route: data })
      worker.terminate()
    }
    worker.onerror = () => {
      setResult({ request })
      worker.terminate()
    }
    worker.postMessage({ root: rootId, jobs: graph, workers })
    return () => worker.terminate()
  }, [request, workers])
  return result?.request === request ? result : undefined
}
