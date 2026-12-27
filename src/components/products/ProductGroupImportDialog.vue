<template>
  <el-dialog v-model="open" :title="t('products.groupImport.title')" :width="stage === 'input' ? 'min(580px, 94vw)' : 'min(1080px, 96vw)'" top="4vh"
    append-to-body destroy-on-close :before-close="guard.beforeClose" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" class="group-import-dialog">
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon class="group-import-alert" />
    <el-alert v-if="complete && stage === 'review'" :title="t('products.groupImport.complete')" type="success" :closable="false" show-icon class="group-import-alert" />

    <section v-if="stage === 'input'" :inert="busy">
      <ImportJsonInput v-model="raw" :busy="busy" @check="prepare" />
    </section>
    <section v-else>
      <div class="group-import-toolbar">
        <label v-if="groups.length > 1" class="group-import-group">
          <span>{{ t('products.groupImport.group') }}</span>
          <el-select v-model="groupIndex" :disabled="busy" :aria-label="t('products.groupImport.group')">
            <el-option v-for="(group, index) in groups" :key="index" :value="index"
              :label="groupLabel(group, index)" />
          </el-select>
        </label>
        <strong v-else>{{ activeGroup?.supplier }}</strong>
        <el-button v-if="nextProblem >= 0 && !busy" link type="warning" @click="groupIndex = nextProblem">
          {{ t('products.groupImport.issues') }} · {{ t('products.groupImport.groupNumber', { number: nextProblem + 1 }) }}
        </el-button>
        <span v-if="groups.length > 1 || duplicateCount" class="group-import-summary">{{ t('products.groupImport.summary', { groups: groups.length, products: rowCount, duplicates: duplicateCount }) }}</span>
      </div>
      <p v-if="!complete && groups.some(group => group.rows.length > 1)" class="group-import-hint">{{ t('products.groupImport.fullCrossHint') }}</p>
      <ImportReviewTable v-if="activeGroup" :key="groupIndex" :rows="activeGroup.rows" :busy="busy"
        :locked="wrote || activeGroup.done" :done="activeGroup.done" @producer="selectProducer" @remove="removeRow" />
      <p v-if="invalidNames" class="group-import-hint">{{ t('products.groupImport.errors.name') }}</p>
      <p v-if="!canCreate && hasMissing" class="group-import-hint">{{ t('products.groupImport.createPermission') }}</p>
      <p v-if="!canLink && groups.some(group => !group.done && group.rows.length > 1)" class="group-import-hint">{{ t('products.groupImport.linkPermission') }}</p>
    </section>

    <template v-if="stage === 'review'" #footer>
      <div class="group-import-footer">
        <span v-if="busy && progress" role="status" aria-live="polite">{{ t('products.groupImport.progress', { group: progress.group + 1, total: groups.length, phase: t(`products.groupImport.phases.${progress.phase}`) }) }}</span>
        <span v-else-if="wrote || complete" role="status" class="group-import-result">
          <span>{{ t('products.groupImport.processed', { done: groups.filter(group => group.done).length, total: groups.length }) }}</span>
          <small>{{ t('products.groupImport.resultSummary', { found: knownCount - createdCount, created: createdCount }) }}</small>
        </span>
        <div class="group-import-actions">
          <el-button :disabled="busy" @click="guard.requestClose">{{ t('common.actions.close') }}</el-button>
          <el-button v-if="!wrote && !complete" :disabled="busy" @click="stage = 'input'">{{ t('products.groupImport.editJson') }}</el-button>
          <template v-if="!complete">
            <el-button v-if="needsResolve" :loading="busy" :disabled="busy || !canRead" @click="recheck">{{ t('products.groupImport.recheck') }}</el-button>
            <el-button type="primary" :loading="executing" :disabled="!ready || busy" @click="run">{{ actionLabel }}</el-button>
          </template>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { useMarketSources } from '@/composables/useMarketSources'
import { computed, ref, watch } from 'vue'
import ImportJsonInput from './ImportJsonInput.vue'
import ImportReviewTable from './ImportReviewTable.vue'
import { useDialogGuard } from '@/composables/useDialogGuard'
import { usePermissions } from '@/composables/usePermissions'
import { useI18n } from '@/i18n'
import { importProductKey, parseProductImport, ProductImportIssue, type ProductImportGroup, type ProductImportRow } from '@/models/productGroupImport'
import { executeProductImport, matchImportProducer, resolveImportGroups, type ImportProgress } from '@/services/productGroupImport'

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const { hasPermission } = usePermissions()
const canRead = computed(() => hasPermission('ARTICLES_GET_MAIN'))
const canCreate = computed(() => hasPermission('ARTICLES_CREATE'))
const canLink = computed(() => hasPermission('ARTICLE_CROSSES_CREATE'))
const raw = ref('')
const groups = ref<ProductImportGroup[]>([])
const stage = ref<'input' | 'review'>('input')
const groupIndex = ref(0)
const busy = ref(false)
const executing = ref(false)
const wrote = ref(false)
const needsResolve = ref(false)
const error = ref('')
const progress = ref<ImportProgress>()
const activeGroup = computed(() => groups.value[groupIndex.value])
const rowCount = computed(() => groups.value.reduce((count, group) => count + group.rows.length, 0))
const duplicateCount = computed(() => groups.value.reduce((count, group) => count + group.duplicates, 0))
const knownCount = computed(() => new Set(groups.value.flatMap(group => group.rows.flatMap(row => row.productId === undefined ? [] : [row.productId]))).size)
const createdIds = computed(() => new Set(groups.value.flatMap(group => group.rows.flatMap(row => row.created && row.productId !== undefined ? [row.productId] : []))))
const createdCount = computed(() => createdIds.value.size)
const complete = computed(() => groups.value.length > 0 && groups.value.every(group => group.done))
const pendingRows = computed(() => groups.value.filter(group => !group.done).flatMap(group => group.rows))
const hasMissing = computed(() => pendingRows.value.some(row => !row.productId))
const invalidNames = computed(() => pendingRows.value.some(row => !row.productId && (row.name.trim().length < 3 || row.name.trim().length > 255)))
const ready = computed(() => canRead.value && !needsResolve.value && !complete.value && groups.value.length > 0
  && pendingRows.value.every(row => row.producerId) && !invalidNames.value
  && (!hasMissing.value || canCreate.value) && (canLink.value || groups.value.filter(group => !group.done).every(group => group.rows.length < 2)))
const guard = useDialogGuard(open, busy, () => [raw.value, groups.value])
function message(cause: unknown) { return cause instanceof ProductImportIssue ? t(`products.groupImport.errors.${cause.code}`, { group: '', row: '', ...cause.params }) : cause instanceof Error ? cause.message : t('products.groupImport.failed') }
function updateProgress(value: ImportProgress) { progress.value = value; groupIndex.value = value.group }
function requiresAttention(row: ProductImportRow) {
  return !row.producerId || (!row.productId && row.name.trim().length < 3)
}

function groupLabel(group: ProductImportGroup, index: number) {
  const title = t('products.groupImport.groupNumber', { number: index + 1 })
  const parts = [title, group.supplier || t('products.groupImport.noSupplier')]
  if (group.done) parts.push(t('products.groupImport.done'))
  else if (!busy.value && group.rows.some(requiresAttention)) parts.push(t('products.groupImport.issues'))
  return parts.join(' · ')
}

const nextProblem = computed(() => groups.value.findIndex((group, index) =>
  groupIndex.value !== index && !group.done && group.rows.some(requiresAttention)))

const actionLabel = computed(() => {
  if (wrote.value) return t('products.groupImport.resume')
  const count = new Set(pendingRows.value.filter(row => row.producerId && !row.productId).map(importProductKey)).size
  const link = groups.value.some(group => group.rows.length > 1)
  if (count) return t(link ? 'products.groupImport.createLink' : 'products.groupImport.createOnly', { count })
  return t(link ? 'products.groupImport.linkOnly' : 'products.groupImport.start')
})

const { importKeys } = useMarketSources(['SUPPLIER', 'COMPETITOR'], false)
async function prepare() {
  if (busy.value || !canRead.value) return
  error.value = ''
  try {
    busy.value = true
    const keys = await importKeys().finally(() => { busy.value = false })
    if (!open.value) return
    groups.value = parseProductImport(raw.value, keys)
    stage.value = 'review'
    progress.value = undefined
    groupIndex.value = 0
    await recheck()
  } catch (cause) { error.value = message(cause) }
}

async function recheck() {
  if (busy.value || !canRead.value) return
  busy.value = true
  needsResolve.value = true
  error.value = ''
  try {
    await resolveImportGroups(groups.value, updateProgress)
    needsResolve.value = false
    const firstPending = groups.value.findIndex(group => !group.done && group.rows.some(requiresAttention))
    groupIndex.value = firstPending >= 0 ? firstPending : Math.max(0, groups.value.findIndex(group => !group.done))
  }
  catch (cause) { error.value = message(cause) }
  finally { busy.value = false }
}

async function selectProducer(row: ProductImportRow, id?: number) {
  if (busy.value || !canRead.value) return
  busy.value = true
  progress.value = undefined
  error.value = ''
  try {
    await matchImportProducer(groups.value, row, id)
  } catch (cause) {
    needsResolve.value = true
    error.value = message(cause)
  } finally { busy.value = false }
}

function removeRow(row: ProductImportRow) {
  const group = activeGroup.value
  if (busy.value || wrote.value || !group || group.done) return
  group.rows = group.rows.filter(item => item !== row)
  if (!group.rows.length) {
    groups.value = groups.value.filter(item => item !== group)
    groupIndex.value = Math.min(groupIndex.value, Math.max(0, groups.value.length - 1))
  }
  if (!groups.value.length) stage.value = 'input'
  error.value = ''
}

async function run() {
  if (busy.value || !ready.value) return
  busy.value = true
  executing.value = true
  error.value = ''
  let changed = false
  try {
    await executeProductImport(groups.value, { canRead: () => canRead.value, canCreate: () => canCreate.value, canLink: () => canLink.value }, updateProgress, () => { wrote.value = true; changed = true })
    guard.markClean()
  } catch (cause) { error.value = message(cause) }
  finally { busy.value = false; executing.value = false; if (changed) emit('saved') }
}

watch(raw, () => { if (stage.value === 'input') error.value = '' }, { flush: 'sync' })
watch(open, value => {
  if (!value) return
  raw.value = ''; groups.value = []; stage.value = 'input'; groupIndex.value = 0
  wrote.value = false; needsResolve.value = false; error.value = ''; progress.value = undefined
})
</script>

<style scoped>
:global(.group-import-dialog) { display: flex; flex-direction: column; max-height: 92dvh; }
:global(.group-import-dialog .el-dialog__body) { min-height: 0; overflow: auto; }
:global(.group-import-dialog .el-dialog__footer) { flex-shrink: 0; }
.group-import-hint { margin: 0 0 14px; color: var(--app-text-muted); font-size: 13px; line-height: 1.5; }
.group-import-alert { margin-bottom: 14px; }
.group-import-toolbar { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.group-import-group { display: grid; min-width: 240px; gap: 6px; font-weight: 600; }
.group-import-summary { color: var(--app-text-muted); font-size: 13px; }
.group-import-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; text-align: left; }
.group-import-actions { display: flex; flex-wrap: wrap; justify-content: end; gap: 8px; margin-left: auto; }
.group-import-actions :deep(.el-button) { margin-left: 0; }
.group-import-result { display: grid; gap: 4px; }
.group-import-result small { color: var(--app-text-muted); }
@media (max-width: 600px) { .group-import-group { width: 100%; min-width: 0; } .group-import-actions { justify-content: start; } }
</style>
