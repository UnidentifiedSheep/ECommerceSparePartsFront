<template>
  <div class="workflow">
    <div class="toolbar">
      <div class="stats">
        <strong>{{ t('jobs.workflow.progress', { done: counts.Succeeded ?? 0, total: steps.length }) }}</strong>
        <span v-for="key in remaining" :key="key" :class="key">
          <el-icon><component :is="symbol(key)" /></el-icon>{{ statusLabel(key) }} · {{ counts[key] }}
        </span>
      </div>
      <el-button-group>
        <el-button :icon="Minus" :aria-label="t('jobs.workflow.zoomOut')" :disabled="scale <= 0.1" @click="zoom(scale - 0.15)" />
        <el-button :aria-label="t('jobs.workflow.reset')" @click="zoom(1)">{{ Math.round(scale * 100) }}%</el-button>
        <el-button :icon="Plus" :aria-label="t('jobs.workflow.zoomIn')" :disabled="scale >= 2" @click="zoom(scale + 0.15)" />
        <el-button :icon="FullScreen" :aria-label="t('jobs.workflow.fit')" :title="t('jobs.workflow.fit')" @click="fit" />
      </el-button-group>
    </div>
    <div ref="viewport" class="viewport" tabindex="0" :aria-label="t('jobs.workflow.title')">
      <div class="sheet" :style="{ width: layout.width * scale + 'px', height: layout.height * scale + 'px' }">
        <div class="graph" :style="{ width: layout.width + 'px', height: layout.height + 'px', transform: 'scale(' + scale + ')' }">
          <svg width="100%" height="100%" aria-hidden="true">
            <defs>
              <marker :id="markerId" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <path d="M1 1 L6 3.5 L1 6" fill="none" stroke="#90a5bc" />
              </marker>
            </defs>
            <path v-for="edge in layout.edges" :key="edge.from + ':' + edge.to" :d="edge.path"
              :class="{ broken: byId.get(edge.from)?.status === 'Failed' }"
              :marker-end="'url(#' + markerId + ')'" class="connection" />
          </svg>
          <button v-for="{ node, step } in nodes" :key="step.id" type="button" class="node" :class="step.status"
            :style="{ left: node.x + 'px', top: node.y + 'px', width: node.width + 'px', height: node.height + 'px' }"
            :title="displayName(step)" :aria-pressed="selected?.id === step.id" @click="select(step.id)">
            <el-icon :size="19"><component :is="symbol(step.status)" /></el-icon>
            <strong>{{ displayName(step) }}</strong>
            <span class="meta"><span>{{ statusLabel(step.status) }}</span>
              <small v-if="step.status !== 'Blocked'">{{ t('jobs.workflow.attempts', { current: step.attempts, max: step.maxAttempts }) }}</small>
            </span>
          </button>
        </div>
      </div>
    </div>
    <JobRunDetails v-if="selected" :key="selected.id" :job="selected" :name="displayName(selected)" :service="service"
      :status="statusLabel(selected.status)" :tag-type="tagType(selected.status)" step :parents="parents"
      @select="select" @open="emit('open', $event)" @inspect="pinned = selected?.id" />
  </div>
</template>
<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { CircleCheckFilled, CircleCloseFilled, Clock, FullScreen, Loading, Minus, Plus, RemoveFilled } from '@element-plus/icons-vue'
import type { JobModel, JobStepModel } from '@/services/api/jobs'
import { useI18n } from '@/i18n'
import JobRunDetails from './JobRunDetails.vue'
import { connections, preferredStep, workflowLayout } from './workflowLayout'

const props = defineProps<{
  steps: JobStepModel[]
  service: string
  displayName: (job: JobModel) => string
  statusLabel: (status: string) => string
  tagType: (status: string) => 'success' | 'warning' | 'info' | 'danger'
}>()
const emit = defineEmits<{ open: [job: JobModel] }>()
const { t } = useI18n()
const markerId = useId()
const viewport = ref<HTMLElement>()
const scale = ref(1)
const pinned = ref<string>()
const counts = computed(() => {
  const values: Record<string, number> = {}
  for (const step of props.steps) values[step.status] = (values[step.status] ?? 0) + 1
  return values
})
const remaining = computed(() => Object.keys(counts.value).filter(status => status !== 'Succeeded'))
const layout = computed(() => workflowLayout(props.steps))
const byId = computed(() => new Map(props.steps.map(step => [step.id, step])))
const nodes = computed(() => layout.value.nodes.map(node => ({ node, step: byId.value.get(node.id)! })))
const selected = computed(() => byId.value.get(pinned.value ?? '') ?? preferredStep(props.steps))
const parents = computed(() => connections(props.steps).find(item => item.step.id === selected.value?.id)?.parents)

function symbol(status: string) {
  switch (status) {
    case 'Failed': return CircleCloseFilled
    case 'Succeeded': return CircleCheckFilled
    case 'Processing': case 'Locked': return Loading
    case 'Cancelled': case 'CancellationRequested': return RemoveFilled
    default: return Clock
  }
}

async function reveal() {
  await nextTick()
  const view = viewport.value
  const node = layout.value.nodes.find(item => item.id === selected.value?.id)
  if (!view || !node) return
  const x = (node.x + node.width / 2) * scale.value
  const y = (node.y + node.height / 2) * scale.value
  view.scrollTo({ left: x - view.clientWidth / 2, top: y - view.clientHeight / 2 })
}
function select(id: string) {
  if (selected.value?.id === id) void reveal()
  pinned.value = id
}
function zoom(value: number) {
  scale.value = Math.max(0.1, Math.min(2, value))
  void reveal()
}
function fit() {
  if (!viewport.value) return
  zoom(Math.min(1, viewport.value.clientWidth / layout.value.width, viewport.value.clientHeight / layout.value.height))
}
watch(() => selected.value?.id, reveal, { immediate: true })
</script>
<style scoped>
.toolbar,.stats,.stats span,.meta { display: flex; align-items: center; }
.toolbar { padding: 10px 0; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.stats { gap: 14px; flex-wrap: wrap; font-size: 13px; }
.stats span { gap: 5px; color: var(--app-text-muted); }
.stats .el-icon,.node .el-icon,.meta span { color: var(--tone, #61748a); }
.Succeeded { --tone: #047858; --tint: #d3f0e2; }
.Failed { --tone: #b82a39; --tint: #fee1e1; }
.Processing,.Locked { --tone: #1462b7; --tint: #deedff; }
.Cancelled,.CancellationRequested { --tone: #874b9c; --tint: #f0e3fa; }
@media (prefers-reduced-motion:no-preference) {
  .Processing .el-icon,.Locked .el-icon { animation: rotating 1.7s linear infinite; }
}
@keyframes rotating { to { transform: rotate(360deg); } }
.viewport { overflow: auto; overscroll-behavior: contain; max-height: min(42vh, 470px); border-block: 1px solid var(--app-border);
  margin: 0 -22px 18px; background: radial-gradient(#d5dfe5 .8px, transparent 1px) 0 0 / 16px 16px #f8fafb; }
.sheet { position: relative; margin: auto; }
.graph { position: absolute; transform-origin: 0 0; }
.connection { stroke: #a7b9cc; stroke-width: 2; fill: none; }
.broken { stroke: #ce5260; stroke-dasharray: 6 4; }
.node { position: absolute; display: grid; grid-template-columns: 19px 1fr; grid-template-rows: 1fr auto; gap: 5px 9px;
  padding: 11px 13px; text-align: left; border: 1px solid #cdd9e1; border-radius: 9px; background: var(--app-surface);
  color: var(--app-text); cursor: pointer; box-shadow: 0 2px 4px #182f4710; }
.node:hover,.node[aria-pressed=true] { border-color: var(--tone, #61748a); }
.node[aria-pressed=true] { box-shadow: 0 0 0 3px var(--tint, #e1e9f4); }
.node strong { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; line-height: 18px; }
.meta { grid-column: 2; justify-content: space-between; gap: 6px; font-size: 12px; }
.meta small { font-size: inherit; color: var(--app-text-muted); white-space: nowrap; }
</style>
