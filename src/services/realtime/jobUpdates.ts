import { JobUpdatedDocument, JobWorkflowUpdatedDocument, type JobUpdatedSubscription, type JobWorkflowUpdatedSubscription, type WorkflowSummaryFragment } from '@/graphql/generated/graphql'
import { subscribeGraphql } from '@/services/graphql/subscriptions'
import { mapJob, type JobModel } from '@/services/api/jobs'

export interface JobStatusUpdatedEvent {
  jobId: string
  status: string
  attempts: number
  job?: JobModel
  parentSummary?: WorkflowSummaryFragment
}
export interface JobUpdatesConnection { stop(): Promise<void> }

export async function startJobUpdates(serviceKey: string, onUpdated: (event: JobStatusUpdatedEvent) => void | Promise<void>, onConnected?: () => void, onUnavailable?: () => void, withWorkflows = false): Promise<JobUpdatesConnection> {
  if (serviceKey.toLowerCase() !== 'main') return { stop: async () => {} }
  const stop = subscribeGraphql<JobUpdatedSubscription | JobWorkflowUpdatedSubscription, Record<string, never>>(
    withWorkflows ? JobWorkflowUpdatedDocument : JobUpdatedDocument, {}, {
    next: data => {
      const payload = data.onJobUpdated.job
      const job = mapJob(payload)
      const parent = payload.multiStepJob
      const parentSummary = parent && 'stepsSummary' in parent ? parent.stepsSummary : undefined
      void onUpdated({ jobId: job.id, status: job.status, attempts: job.attempts, job, parentSummary })
    },
    connected: () => onConnected?.(), disconnected: () => onUnavailable?.(), error: () => onUnavailable?.(),
  })
  return { stop: async () => stop() }
}
