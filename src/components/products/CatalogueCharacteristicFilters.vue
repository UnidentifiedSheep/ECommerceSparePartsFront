<template>
  <div class="characteristic-filters">
    <el-input
      v-if="facets.length > 6 || search"
      v-model="search"
      size="small"
      clearable
      :prefix-icon="Search"
      :placeholder="t('products.criteria.findCharacteristic')"
      :aria-label="t('products.criteria.findCharacteristic')"
    />
    <p v-if="facetError" class="facet-status" role="status">
      {{ t('products.criteria.facetsError') }}
      <el-button text size="small" @click="facetsRetry++">{{ t('products.criteria.retry') }}</el-button>
    </p>
    <p v-else-if="facetsLoading" class="facet-status" role="status">{{ t('products.criteria.loading') }}</p>
    <p v-else-if="!visibleFacets.length" class="facet-status">{{ t('products.criteria.noCharacteristics') }}</p>
    <div v-for="facet in visibleFacets" :key="facet.characteristic.id" class="facet">
      <button
        type="button"
        class="facet-toggle"
        :aria-expanded="openId === facet.characteristic.id"
        :aria-controls="`${listId}-${facet.characteristic.id}`"
        @click="toggleFacet(facet.characteristic.id)"
      >
        <span>{{ facet.characteristic.name }}</span>
        <span class="facet-summary" :class="{ 'is-filtered': rowsById.has(facet.characteristic.id) }">
          {{ facetSummary(facet) }}
        </span>
        <el-icon><ArrowDown v-if="openId !== facet.characteristic.id" /><ArrowUp v-else /></el-icon>
      </button>

      <div v-if="openId === facet.characteristic.id" :id="`${listId}-${facet.characteristic.id}`" class="facet-body">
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
          <div v-if="visibleValues.length" class="facet-values">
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

        <el-button v-if="activeRow" size="small" text class="facet-clear" @click="replaceActiveRow()">
          {{ t('products.criteria.clearCharacteristic') }}
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ArrowDown, ArrowUp, Search } from '@element-plus/icons-vue'
import { computed, ref, useId, watch } from 'vue'
import type { CatalogueProductFilterInput } from '@/graphql/generated/graphql.ts'
import {
  characteristicCriteriaValues,
  emptyCharacteristicCriteria,
  emptyCriteriaRange,
  type CharacteristicCriteriaDraft,
  type CriteriaRangeDraft,
} from '@/models/productCriteriaModel.ts'
import {
  getCatalogueCharacteristicFacets,
  getCatalogueCharacteristicValues,
  type CatalogueCharacteristicFacet,
  type CatalogueCharacteristicValue,
} from '@/services/graphql/products.ts'
import { useI18n } from '@/i18n'
import CatalogueCharacteristicRange from './CatalogueCharacteristicRange.vue'

const props = defineProps<{ filter: CatalogueProductFilterInput | null }>()
const rows = defineModel<CharacteristicCriteriaDraft[]>({ required: true })
const { locale, t } = useI18n()
const listId = useId()
const search = ref('')
const valueSearch = ref('')
const openId = ref<number | null>(null)
const facets = ref<CatalogueCharacteristicFacet[]>([])
const values = ref<CatalogueCharacteristicValue[]>([])
const totalValues = ref(0)
const facetsLoading = ref(false)
const valuesLoading = ref(false)
const facetError = ref(false)
const valuesError = ref(false)
const facetsRetry = ref(0)
const valuesRetry = ref(0)

const rowsById = computed(() => new Map(rows.value.map((row) => [row.characteristicId, row])))
const activeFacet = computed(() => facets.value.find((facet) => facet.characteristic.id === openId.value))
const activeRow = computed(() => rowsById.value.get(openId.value ?? undefined))
const activeRange = computed<CriteriaRangeDraft>(() => activeRow.value?.operation === 'range'
  ? { min: activeRow.value.min, max: activeRow.value.max }
  : emptyCriteriaRange())
const selectedValues = computed(() => activeRow.value?.operation === 'values'
  ? characteristicCriteriaValues(activeRow.value.values)
  : [])
const visibleFacets = computed(() => {
  const term = search.value.trim().toLocaleLowerCase(locale.value)
  return facets.value.filter(({ characteristic }) => rowsById.value.has(characteristic.id)
    || characteristic.name.toLocaleLowerCase(locale.value).includes(term))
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

watch([() => JSON.stringify(props.filter), facetsRetry], (_, __, onCleanup) => {
  const filter = props.filter
  if (!filter) {
    facetsLoading.value = false
    return
  }
  facetError.value = false
  facetsLoading.value = true
  let current = true
  const timer = setTimeout(async () => {
    try {
      const result = await getCatalogueCharacteristicFacets(filter)
      if (current) facets.value = result
    } catch {
      if (current) facetError.value = true
    } finally {
      if (current) facetsLoading.value = false
    }
  }, 300)
  onCleanup(() => {
    current = false
    clearTimeout(timer)
  })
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

  let current = true
  const timer = setTimeout(async () => {
    try {
      const result = await getCatalogueCharacteristicValues(characteristicId, filter)
      if (current) {
        values.value = result.values
        totalValues.value = result.total
      }
    } catch {
      if (current) valuesError.value = true
    } finally {
      if (current) valuesLoading.value = false
    }
  }, 150)
  onCleanup(() => {
    current = false
    clearTimeout(timer)
  })
})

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
  return facet.productCount.toLocaleString(locale.value)
}

function replaceActiveRow(input?: Partial<CharacteristicCriteriaDraft>) {
  const id = openId.value
  if (id == null) return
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
  rows.value = updated
}

function updateRange(range: CriteriaRangeDraft) {
  replaceActiveRow(range.min == null && range.max == null ? undefined : { ...range, operation: 'range' })
}

function canSelectValue(value: string) {
  return selectedValues.value.includes(value) || (
    !valuesLoading.value && !valuesError.value && (activeRow.value || rows.value.length < 100) && selectedValues.value.length < 100 && value.length <= 1024
  )
}

function toggleValue(value: string) {
  const next = selectedValues.value.includes(value)
    ? selectedValues.value.filter((selected) => selected !== value)
    : [...selectedValues.value, value]
  replaceActiveRow(next.length ? { operation: 'values', values: next } : undefined)
}
</script>

<style scoped>
.characteristic-filters { display: grid; min-width: 0; gap: 4px; }
.characteristic-filters > .el-input { margin-bottom: 4px; }
.facet { min-width: 0; border-top: 1px solid var(--el-border-color-lighter); }
.facet-toggle {
  display: grid;
  width: 100%;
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
.facet-toggle:hover { background: var(--el-fill-color-light); }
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
.facet-values { max-height: 144px; overflow: auto; overscroll-behavior: contain; }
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
.facet-clear { justify-self: start; padding-inline: 4px; }
</style>
