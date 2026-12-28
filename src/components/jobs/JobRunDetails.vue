<template>
  <section class="run-details">
    <div v-if="step" class="step-heading">
      <h3>{{ name }}</h3>
      <el-tag :type="tagType">{{ status }}</el-tag>
      <el-button v-if="job.isWorkflow" :icon="Share" link type="primary" @click="emit('open', job)">
        {{ t('jobs.workflow.title') }}
      </el-button>
    </div>
    <div class="detail-tabs">
      <button v-for="item in tabs" :key="item.id" type="button" :aria-pressed="tab === item.id" @click="choose(item.id)">
        {{ item.label }}<span v-if="item.id === 'error' && job.errorMessage" class="dot" />
      </button>
    </div>
    <div class="detail-body">
      <template v-if="tab === 'overview'">
        <dl>
          <div><dt>{{ t('common.labels.attempts') }}</dt><dd>{{ job.attempts }} / {{ job.maxAttempts }}</dd></div>
          <div><dt>{{ t('common.labels.createdAt') }}</dt><dd>{{ timestamp(job.createdAt) }}</dd></div>
          <div><dt>{{ t('common.labels.updatedAt') }}</dt><dd>{{ timestamp(job.updatedAt) }}</dd></div>
          <div><dt>{{ t('jobs.workflow.systemName') }}</dt><dd>{{ job.systemName || '—' }}</dd></div>
        </dl>
        <div v-if="parents?.length" class="parents">
          {{ t('jobs.workflow.dependencies') }}
          <template v-for="parent in parents" :key="parent.key">
            <el-button v-if="parent.step" link type="primary" @click="emit('select', parent.step.id)">
              {{ parent.step.name || parent.step.systemName || parent.key }} <el-icon><ArrowRight /></el-icon>
            </el-button>
            <span v-else>{{ parent.key }}</span>
          </template>
        </div>
      </template>
      <template v-else-if="tab === 'error'">
        <div v-if="job.errorMessage" class="failure" role="alert">
          <el-icon><CircleCloseFilled /></el-icon>{{ job.errorMessage }}
        </div>
        <span v-else>{{ t('jobs.workflow.noError') }}</span>
      </template>
      <el-skeleton v-else-if="loading" animated :rows="2" />
      <DataLoadError v-else-if="error" :error="error" @retry="reload++" />
      <pre v-else-if="text">{{ text }}</pre>
      <span v-else>{{ t(tab === 'output' ? 'jobs.workflow.noOutput' : 'jobs.emptyState') }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowRight, CircleCloseFilled, Share } from '@element-plus/icons-vue'
import DataLoadError from '@/components/common/DataLoadError.vue'
import { useI18n } from '@/i18n'
import { getServiceJobState, type GetJobStateResponse, type JobModel, type JobStepModel } from '@/services/api/jobs'
import { classifyDataLoadError, type DataLoadErrorKind } from '@/utils/dataLoadError'

const props = defineProps<{
  service: string
  job: JobModel
  name: string
  status: string
  tagType: 'success' | 'warning' | 'info' | 'danger'
  step?: boolean
  parents?: { key: string; step?: JobStepModel }[]
}>()
const emit = defineEmits<{ open: [job: JobModel]; select: [id: string]; inspect: [] }>()
const { t, locale } = useI18n()
const tabs = computed(() => [
  { id: 'overview', label: t('jobs.workflow.overview') },
  { id: 'state', label: t('jobs.state') },
  { id: 'output', label: t('jobs.workflow.result') },
  { id: 'error', label: t('jobs.workflow.errors') },
] as const)
type Tab = typeof tabs.value[number]['id']
const tab = ref<Tab>(props.step ? (props.job.errorMessage ? 'error' : 'overview') : 'state')
const loading = ref(false)
const error = ref<DataLoadErrorKind>()
const data = ref<GetJobStateResponse>()
const reload = ref(0)
const needsState = computed(() => tab.value === 'state' || tab.value === 'output')
const text = computed(() => {
  const value = tab.value === 'output' ? data.value?.output : data.value?.state
  if (!value) return ''
  try { return JSON.stringify(JSON.parse(value), null, 2) } catch { return value }
})
function choose(id: Tab) {
  emit('inspect')
  tab.value = id
}
function timestamp(value: string) {
  return new Date(value).toLocaleString(locale.value, { dateStyle: 'short', timeStyle: 'medium' })
}

// State and output share one request. Ignore late responses when changing steps.
let loadedVersion = ''
watch([needsState, () => props.job.updatedAt, reload], async ([needed, updated], _, cleanup) => {
  if (!needed || (data.value && loadedVersion === updated)) return
  let stale = false
  cleanup(() => { stale = true })
  error.value = undefined
  loading.value = true
  try {
    const result = await getServiceJobState(props.service, props.job.id)
    if (!stale) {
      data.value = result
      loadedVersion = updated
    }
  } catch (cause) {
    if (!stale) error.value = classifyDataLoadError(cause)
  } finally {
    if (!stale) loading.value = false
  }
}, { immediate: true })
</script>

<style scoped>
.run-details { min-width: 0; }
.step-heading, .parents, .detail-tabs { display: flex; align-items: center; gap: 12px; }
.step-heading, .parents { flex-wrap: wrap; }
h3 { margin: 0; color: var(--app-text); font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
.detail-tabs { overflow: auto; gap: 22px; border-bottom: 1px solid var(--app-border); }
.step-heading + .detail-tabs { margin-top: 8px; }
.detail-tabs button { cursor: pointer; white-space: nowrap; padding: 10px 0; color: var(--app-text-muted); border-bottom: 2px solid transparent; }
.detail-tabs button[aria-pressed=true] { color: var(--app-primary); border-color: currentColor; font-weight: 600; }
.dot { display: inline-block; margin-left: 6px; border-radius: 50%; width: 7px; height: 7px; background: var(--el-color-danger); }
.detail-body { min-height: 100px; padding: 16px 0; overflow-wrap: anywhere; }
dl { margin: 0; display: grid; grid-template-columns: .65fr 1fr 1fr 1.4fr; gap: 14px; }
dt, .parents { font-size: 12px; color: var(--app-text-muted); }
dd { margin: 6px 0 0; color: var(--app-text); }
.parents { margin-top: 14px; }
.parents button { white-space: normal; text-align: left; height: auto; }
.failure, pre { border-radius: 7px; background: var(--app-bg-soft); padding: 14px; white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; max-height: 35vh; overflow: auto; }
.failure { display: flex; gap: 10px; align-items: baseline; background: #fff4f3; color: #962836; border: 1px solid #f6cac8; }
@media (max-width: 760px) { dl { grid-template-columns: 1fr 1fr; } }
</style>
