<template>
  <div class="characteristic-filters">
    <div v-if="facets.length || search || rows.length" class="facet-toolbar">
      <el-input
        v-if="facets.length || search"
        v-model="search"
        size="small"
        clearable
        :prefix-icon="Search"
        :placeholder="t('products.criteria.findCharacteristic')"
        :aria-label="t('products.criteria.findCharacteristic')"
      />
      <el-button
        v-if="rows.length"
        text
        size="small"
        :aria-label="t('products.criteria.clearCharacteristics')"
        @click="rows = []"
      >
        {{ t('products.criteria.clearAll') }}
      </el-button>
    </div>
    <p v-if="facetError" class="facet-status" role="status">
      {{ t('products.criteria.facetsError') }}
      <el-button text size="small" @click="emit('retryFacets')">{{ t('products.criteria.retry') }}</el-button>
    </p>
    <p v-else-if="facetsLoading && !facets.length" class="facet-status" role="status">{{ t('products.criteria.loading') }}</p>
    <p v-else-if="!facetsLoading && !visibleFacets.length" class="facet-status">{{ t('products.criteria.noCharacteristics') }}</p>
    <div
      :id="listId"
      class="facet-list"
      :class="{ 'is-scrollable': visibleFacets.length > previewLimit }"
    >
      <div v-for="facet in visibleFacets" :key="facet.characteristic.id" class="facet">
        <div class="facet-heading">
          <button
            type="button"
            class="facet-toggle"
            :disabled="!facetsById.has(facet.characteristic.id)"
            :aria-expanded="openId === facet.characteristic.id && facetsById.has(facet.characteristic.id)"
            :aria-controls="openId === facet.characteristic.id && facetsById.has(facet.characteristic.id) ? `${listId}-${facet.characteristic.id}` : undefined"
            @click="toggleFacet(facet.characteristic.id)"
          >
            <span>{{ facet.characteristic.name }}</span>
            <span class="facet-summary" :class="{ 'is-filtered': rowsById.has(facet.characteristic.id) }">
              {{ facetSummary(facet) }}
            </span>
            <el-icon v-if="facetsById.has(facet.characteristic.id)">
              <ArrowDown v-if="openId !== facet.characteristic.id" /><ArrowUp v-else />
            </el-icon>
          </button>
          <el-button
            v-if="rowsById.has(facet.characteristic.id)"
            text
            size="small"
            class="facet-clear"
            :icon="Close"
            :aria-label="`${t('products.criteria.clearCharacteristic')} · ${facet.characteristic.name}`"
            @click="replaceRow(facet.characteristic.id)"
          />
        </div>

        <div v-if="openId === facet.characteristic.id && facetsById.has(facet.characteristic.id)" :id="`${listId}-${facet.characteristic.id}`" class="facet-body">
          <CatalogueCharacteristicRange
            v-if="facet.numeric && activeRow?.operation !== 'values'"
            :label="facet.characteristic.name"
            :bounds="facet.numeric"
            :model-value="activeRange"
            @update:model-value="updateRange"
          />
          <template v-else>
            <el-input
              v-if="valueOptions.length > 5 || valueSearch"
              v-model="valueSearch"
              size="small"
              clearable
              :prefix-icon="Search"
              :placeholder="t('products.criteria.findValue')"
              :aria-label="t('products.criteria.findValue')"
            />
            <p v-if="valuesError" class="facet-status" role="status">
              {{ t('products.criteria.valuesError') }}
              <el-button text size="small" @click="valuesRetry++">{{ t('products.criteria.retry') }}</el-button>
            </p>
            <p v-else-if="valuesLoading" class="facet-status" role="status">{{ t('products.criteria.loading') }}</p>
            <p v-else-if="!visibleValues.length" class="facet-status">{{ t('products.criteria.noValues') }}</p>
            <div
              v-if="visibleValues.length"
              ref="valueLists"
              class="facet-values"
              role="group"
              :aria-label="facet.characteristic.name"
              @keydown.up.prevent="focusAdjacentValue($event, -1)"
              @keydown.down.prevent="focusAdjacentValue($event, 1)"
            >
              <label v-for="option in visibleValues" :key="option.value" class="facet-value">
                <input
                  type="checkbox"
                  :checked="selectedValues.includes(option.value)"
                  :disabled="!canSelectValue(option.value)"
                  @change="toggleValue(option.value)"
                />
                <span>{{ option.value }}</span>
                <small>{{ option.productCount.toLocaleString(locale) }}</small>
              </label>
            </div>
            <p v-if="!valuesLoading && !valuesError && totalValues > values.length" class="facet-status">
              {{ t('products.criteria.limitedValues', { shown: values.length, total: totalValues }) }}
            </p>
          </template>
        </div>
      </div>
    </div>
    <button
      v-if="canExpand"
      type="button"
      class="facet-more"
      :aria-expanded="showAll"
      :aria-controls="listId"
      @click="showAll = !showAll"
    >
      {{ t(showAll ? 'products.criteria.showFewerCharacteristics' : 'products.criteria.showAllCharacteristics') }}
      <el-icon><ArrowUp v-if="showAll" /><ArrowDown v-else /></el-icon>
    </button>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, Close, Search } from '@element-plus/icons-vue'
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import type { CatalogueProductFilterInput } from '@/graphql/generated/graphql.ts'
import {
  characteristicCriteriaValues,
  emptyCharacteristicCriteria,
  emptyCriteriaRange,
  type CharacteristicCriteriaDraft,
  type CriteriaRangeDraft,
} from '@/models/productCriteriaModel.ts'
import {
  getCatalogueCharacteristicValues,
  type CatalogueCharacteristicFacet,
  type CatalogueCharacteristicValue,
} from '@/services/graphql/products.ts'
import { useI18n } from '@/i18n'
import CatalogueCharacteristicRange from './CatalogueCharacteristicRange.vue'

const props = defineProps<{
  filter: CatalogueProductFilterInput | null
  facets: CatalogueCharacteristicFacet[]
  facetsLoading: boolean
  facetError: boolean
}>()
const emit = defineEmits<{ retryFacets: [] }>()
const rows = defineModel<CharacteristicCriteriaDraft[]>({ required: true })
const { locale, t } = useI18n()
const listId = useId()
const previewLimit = 8
const search = ref('')
const showAll = ref(false)
const characteristicNames = new Map<number, string>()
const valueSearch = ref('')
const openId = ref<number | null>(null)
const valueLists = useTemplateRef<HTMLElement[]>('valueLists')
const values = ref<CatalogueCharacteristicValue[]>([])
const totalValues = ref(0)
const valuesLoading = ref(false)
const valuesError = ref(false)
const valuesRetry = ref(0)

const rowsById = computed(() => new Map(rows.value.map((row) => [row.characteristicId, row])))
const facetsById = computed(() => new Map(props.facets.map((facet) => [facet.characteristic.id, facet])))
const activeFacet = computed(() => openId.value === null ? undefined : facetsById.value.get(openId.value))
const activeRow = computed(() => rowsById.value.get(openId.value ?? undefined))
const activeRange = computed<CriteriaRangeDraft>(() => activeRow.value?.operation === 'range'
  ? { min: activeRow.value.min, max: activeRow.value.max }
  : emptyCriteriaRange())
const selectedValues = computed(() => activeRow.value?.operation === 'values'
  ? characteristicCriteriaValues(activeRow.value.values)
  : [])
const selectedFacets = computed(() => {
  const selected: CatalogueCharacteristicFacet[] = []
  for (const id of rowsById.value.keys()) {
    if (id === undefined) continue
    selected.push(facetsById.value.get(id) ?? {
      characteristic: { id, name: characteristicNames.get(id) ?? t('products.criteria.characteristicById', { id }) },
      productCount: 0,
      numeric: null,
    })
  }
  return selected
})
const searchTerm = computed(() => search.value.trim().toLocaleLowerCase(locale.value))
const availableFacets = computed(() => props.facets.filter(({ characteristic }) => !rowsById.value.has(characteristic.id)
  && characteristic.name.toLocaleLowerCase(locale.value).includes(searchTerm.value)))
const canExpand = computed(() => !searchTerm.value && selectedFacets.value.length + availableFacets.value.length > previewLimit)
const visibleFacets = computed(() => {
  const selected = selectedFacets.value
  const available = availableFacets.value
  if (showAll.value || searchTerm.value) return [...selected, ...available]
  const preview = available.slice(0, Math.max(0, previewLimit - selected.length))
  const opened = activeFacet.value
  if (opened && available.includes(opened) && !preview.includes(opened)) preview.push(opened)
  return [...selected, ...preview]
})
const valueOptions = computed(() => {
  const options = new Map(values.value.map((item) => [item.value, item]))
  for (const value of selectedValues.value) {
    if (!options.has(value)) options.set(value, { value, productCount: 0 })
  }
  return [...options.values()]
})
const visibleValues = computed(() => {
  const term = valueSearch.value.trim().toLocaleLowerCase(locale.value)
  return valueOptions.value.filter(({ value }) => value.toLocaleLowerCase(locale.value).includes(term))
})
const valuesFilter = computed<CatalogueProductFilterInput | null>(() => {
  const filter = props.filter
  if (!filter || !activeFacet.value || (activeFacet.value.numeric && activeRow.value?.operation !== 'values')) return null
  const criteria = filter.productCriteria
  if (!criteria) return filter
  const characteristics = criteria.characteristics?.filter((item) => item.characteristicId !== openId.value) ?? []
  return {
    ...filter,
    productCriteria: criteria.weight || criteria.dimensions || characteristics.length
      ? { ...criteria, characteristics }
      : null,
  }
})

watch(() => props.facets, (facets) => {
  for (const { characteristic } of facets) characteristicNames.set(characteristic.id, characteristic.name)
}, { immediate: true })

watch([openId, () => JSON.stringify(valuesFilter.value), valuesRetry], (_, previous, onCleanup) => {
  const characteristicId = openId.value
  const filter = valuesFilter.value
  valuesError.value = false
  if (!characteristicId || characteristicId !== previous?.[0] || !filter) {
    values.value = []
    totalValues.value = 0
  }
  valuesLoading.value = !!(characteristicId && filter)
  if (!characteristicId || !filter) return

  const request = new AbortController()
  onCleanup(() => request.abort())
  void getCatalogueCharacteristicValues(characteristicId, filter, request.signal)
    .then((result) => {
      if (request.signal.aborted) return
      values.value = result.values
      totalValues.value = result.total
    })
    .catch(() => {
      if (!request.signal.aborted) valuesError.value = true
    })
    .finally(() => {
      if (!request.signal.aborted) valuesLoading.value = false
    })
})

watch(valueSearch, () => {
  const list = valueLists.value?.[0]
  if (list) list.scrollTop = 0
}, { flush: 'post' })

function focusAdjacentValue(event: KeyboardEvent, direction: -1 | 1) {
  const list = event.currentTarget as HTMLElement
  const options = Array.from(list.querySelectorAll<HTMLInputElement>('input:not(:disabled)'))
  const index = options.findIndex((option) => option === event.target)
  const next = options[index + direction]
  if (!next) return

  next.focus({ preventScroll: true })
  const bounds = list.getBoundingClientRect()
  const row = next.parentElement?.getBoundingClientRect() ?? next.getBoundingClientRect()
  if (row.top < bounds.top) list.scrollTop += row.top - bounds.top
  else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom
}

function toggleFacet(id: number) {
  openId.value = openId.value === id ? null : id
  valueSearch.value = ''
}

function facetSummary(facet: CatalogueCharacteristicFacet) {
  const row = rowsById.value.get(facet.characteristic.id)
  if (row?.operation === 'values') return characteristicCriteriaValues(row.values).join(', ')
  if (row?.operation === 'range') {
    const min = row.min?.toLocaleString(locale.value, { maximumFractionDigits: 12 })
    const max = row.max?.toLocaleString(locale.value, { maximumFractionDigits: 12 })
    if (min != null && max != null) return `${min}–${max}`
    return min != null ? `≥ ${min}` : `≤ ${max}`
  }
  if (row?.operation === 'exists') return t(row.exists ? 'products.criteria.hasValue' : 'products.criteria.noValue')
  if (facet.numeric) {
    const { min, max } = facet.numeric
    const format = (value: number) => value.toLocaleString(locale.value, { maximumFractionDigits: 12 })
    return min === max ? format(min) : `${format(min)}–${format(max)}`
  }
  return t('products.criteria.matchingProducts', { count: facet.productCount.toLocaleString(locale.value) })
}

function replaceRow(id: number, input?: Partial<CharacteristicCriteriaDraft>) {
  const index = rows.value.findIndex((row) => row.characteristicId === id)
  const updated = [...rows.value]
  if (!input) {
    if (index < 0) return
    updated.splice(index, 1)
  } else {
    const row = { ...emptyCharacteristicCriteria(), ...input, characteristicId: id }
    if (index >= 0) updated[index] = row
    else if (updated.length < 100) updated.push(row)
    else return
  }
  const list = valueLists.value?.[0]
  const scrollTop = list?.scrollTop
  const focused = document.activeElement
  rows.value = updated

  // Pinning a filter can move its expanded row and reset the nested list's scroll.
  if (!list || scrollTop === undefined) return
  void nextTick(() => {
    if (valueLists.value?.[0] !== list) return
    if (focused instanceof HTMLElement && list.contains(focused) && document.activeElement === document.body) {
      focused.focus({ preventScroll: true })
    }
    list.scrollTop = scrollTop
  })
}

function updateRange(range: CriteriaRangeDraft) {
  if (openId.value === null) return
  replaceRow(openId.value, range.min == null && range.max == null ? undefined : { ...range, operation: 'range' })
}

function canSelectValue(value: string) {
  return selectedValues.value.includes(value) || (
    !valuesLoading.value && !valuesError.value && (activeRow.value || rows.value.length < 100) && selectedValues.value.length < 100 && value.length <= 1024
  )
}

function toggleValue(value: string) {
  if (openId.value === null) return
  const next = selectedValues.value.includes(value)
    ? selectedValues.value.filter((selected) => selected !== value)
    : [...selectedValues.value, value]
  replaceRow(openId.value, next.length ? { operation: 'values', values: next } : undefined)
}
</script>

<style scoped>
.characteristic-filters { display: grid; min-width: 0; gap: 4px; }
.facet-toolbar { display: flex; min-width: 0; align-items: center; gap: 4px; margin-bottom: 4px; }
.facet-toolbar > .el-input { min-width: 0; }
.facet-toolbar > .el-button { margin-inline-start: auto; }
.facet-list.is-scrollable {
  max-block-size: min(45dvh, 30rem);
  overflow: hidden auto;
  overscroll-behavior-y: contain;
  scrollbar-gutter: stable;
}
.facet-more {
  display: flex;
  min-height: 32px;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  border: 0;
  padding: 3px 2px;
  background: transparent;
  color: var(--el-color-primary);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.facet-more:hover { background: var(--el-fill-color-light); }
.facet { min-width: 0; border-top: 1px solid var(--el-border-color-lighter); }
.facet-heading { display: flex; min-width: 0; align-items: center; gap: 4px; }
.facet-toggle {
  display: grid;
  flex: 1;
  min-width: 0;
  min-height: 34px;
  grid-template-columns: minmax(0, 1fr) minmax(0, auto) auto;
  align-items: center;
  gap: 8px;
  padding: 5px 2px;
  border: 0;
  background: transparent;
  color: var(--el-text-color-primary);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.facet-toggle:disabled { cursor: default; }
.facet-toggle:not(:disabled):hover { background: var(--el-fill-color-light); }
.facet-toggle > span { min-width: 0; overflow-wrap: anywhere; }
.facet-toggle .facet-summary {
  max-width: 95px;
  overflow: hidden;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.facet-toggle .is-filtered { color: var(--el-color-primary); font-weight: 600; }
.facet-body { display: grid; min-width: 0; gap: 4px; padding: 2px 2px 6px; }
.facet-values {
  max-block-size: 9rem;
  overflow: hidden auto;
  overscroll-behavior-y: contain;
  scrollbar-gutter: stable;
  touch-action: pan-y;
}
.facet-value {
  display: grid;
  min-height: 28px;
  grid-template-columns: 14px minmax(0, 1fr) auto;
  align-items: center;
  gap: 7px;
  padding: 2px 4px;
  color: var(--el-text-color-primary);
  cursor: pointer;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.facet-value:hover { background: var(--el-fill-color-light); }
.facet-value input { margin: 0; accent-color: var(--el-color-primary); }
.facet-value small, .facet-status { color: var(--el-text-color-secondary); font-size: 12px; }
.facet-status { margin: 3px 0; }
.facet-clear.el-button { width: 26px; min-height: 26px; margin: 0; padding: 0; color: var(--el-text-color-secondary); }
</style>
