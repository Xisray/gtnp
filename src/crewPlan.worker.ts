import { dispatchPlan, type Job } from './schedule'

self.onmessage = ({ data }: MessageEvent<{ root: string; jobs: Map<string, Job>; workers?: number }>) => {
  self.postMessage(dispatchPlan(data.root, data.jobs, data.workers))
}
