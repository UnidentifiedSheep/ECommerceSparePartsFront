<template>
  <section class="document-search-panel">
    <div class="document-search-panel__search">
      <el-input
        v-model="search"
        :prefix-icon="Search"
        :placeholder="placeholder"
        :aria-label="t('common.labels.search')"
        :disabled="searchDisabled"
        clearable
      />
      <el-button :icon="Refresh" :aria-label="t('common.actions.refresh')" :title="t('common.actions.refresh')" @click="emit('refresh')" />
    </div>
    <span v-if="unavailable" class="document-search-panel__notice" role="status">{{ t('common.live.unavailable') }}</span>
    <details :open="expanded" @toggle="expanded = ($event.target as HTMLDetailsElement).open">
      <summary>
        <el-icon class="document-search-panel__chevron" aria-hidden="true"><ArrowRight /></el-icon>
        <strong>{{ filtersLabel }}</strong>
        <span class="document-search-panel__summary">{{ summary }}</span>
      </summary>
      <div class="document-search-panel__body">
        <div class="document-search-panel__fields"><slot /></div>
      </div>
    </details>
    <div v-if="canReset" class="document-search-panel__selection">
      <div class="document-search-panel__tags"><slot name="tags" /></div>
      <el-button text @click="emit('reset')">{{ t('common.actions.reset') }}</el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowRight, Refresh, Search } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'

const search = defineModel<string | undefined>('search')
const expanded = defineModel<boolean>('expanded', { default: false })
defineProps<{
  placeholder: string
  searchDisabled: boolean
  summary: string
  filtersLabel: string
  canReset: boolean
  unavailable: boolean
}>()
const emit = defineEmits<{ refresh: []; reset: [] }>()
const { t } = useI18n()
</script>

<style scoped>
.document-search-panel {
  min-width: 0;
  border: 1px solid var(--app-border);
  border-radius: 8px;
  background: var(--app-surface);
}
.document-search-panel__search { display: flex; gap: 8px; padding: 12px; }
.document-search-panel__search .el-button { margin: 0; }
.document-search-panel__notice { display: block; padding: 0 12px 8px; color: var(--app-text-muted); font-size: 13px; }
summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 10px 12px;
  border-top: 1px solid var(--app-border);
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker { display: none; }
summary strong { flex-shrink: 0; color: var(--app-text); font-size: 13px; }
summary:focus-visible { outline: 2px solid var(--app-primary); outline-offset: -2px; }
.document-search-panel__chevron { flex-shrink: 0; }
details[open] .document-search-panel__chevron { transform: rotate(90deg); }
.document-search-panel__summary { overflow: hidden; color: var(--app-text-muted); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.document-search-panel__body { max-height: min(320px, 40dvh); overflow: auto; overscroll-behavior: contain; scrollbar-gutter: stable; }
.document-search-panel__fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; padding: 4px 12px 12px; }
.document-search-panel__fields :deep(.filter-field) { display: grid; align-content: start; gap: 6px; min-width: 0; }
.document-search-panel__fields :deep(.filter-field > span) { color: var(--app-text-muted); font-size: 12px; font-weight: 500; }
.document-search-panel__fields :deep(.filter-field--period) { grid-column: span 2; }
.document-search-panel__fields :deep(.el-select),
.document-search-panel__fields :deep(.el-date-editor) { width: 100%; min-width: 0; }
.document-search-panel__selection { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding: 0 12px 8px; }
.document-search-panel__tags { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.document-search-panel__tags :deep(.el-tag) { max-width: 100%; }
.document-search-panel__tags :deep(.el-tag__content) { overflow: hidden; text-overflow: ellipsis; }
.document-search-panel__selection > .el-button { flex-shrink: 0; height: 24px; padding: 0 4px; }
@media (max-width: 1200px) {
  .document-search-panel__fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 600px) {
  .document-search-panel__fields { grid-template-columns: minmax(0, 1fr); }
  .document-search-panel__fields :deep(.filter-field--period) { grid-column: auto; }
  .document-search-panel__body { max-height: 34dvh; }
}
</style>
