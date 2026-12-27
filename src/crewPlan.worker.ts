import { dispatchPlan, type Job } from './schedule'

self.onmessage = ({ data }: MessageEvent<{ root: string; jobs: Map<string, Job> }>) => {
  self.postMessage(dispatchPlan(data.root, data.jobs))
}
