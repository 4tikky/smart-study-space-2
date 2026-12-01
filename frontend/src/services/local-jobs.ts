import type { Job } from '../types'
type LocalJob = Job & { output?: string; controller?: AbortController }
const operatorJobs = new Map<string, LocalJob>()
const localOnlyJobs = new Map<string, LocalJob>()
export const jobsFor = (localOnly: boolean) => localOnly ? localOnlyJobs : operatorJobs

export function disposeJob(id: string, localOnly = false) {
  const localJobs = jobsFor(localOnly)
  const job = localJobs.get(id)
  job?.controller?.abort()
  if (job?.output) URL.revokeObjectURL(job.output)
  localJobs.delete(id)
}
export function localVideoUrl(path: string, localOnly = false) {
  const id = /^\/api\/jobs\/([^/]+)\/video$/.exec(path)?.[1]
  return id ? jobsFor(localOnly).get(id)?.output || '' : ''
}
