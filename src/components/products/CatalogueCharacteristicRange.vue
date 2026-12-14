<template>
  <div class="characteristic-range">
    <div v-if="bounds.min < bounds.max" class="characteristic-range__slider">
      <small>{{ formatNumber(bounds.min) }}</small>
      <el-slider
        v-model="slider"
        range
        size="small"
        :max="sliderSteps"
        :format-tooltip="formatBound"
        :range-start-label="`${label} · ${t('products.criteria.from')}`"
        :range-end-label="`${label} · ${t('products.criteria.to')}`"
        @change="commitSlider"
      />
      <small>{{ formatNumber(bounds.max) }}</small>
    </div>
    <div class="characteristic-range__fields">
      <el-input-number
        :model-value="range.min"
        :placeholder="formatNumber(bounds.min)"
        :aria-label="`${label} · ${t('products.criteria.from')}`"
        :controls="false"
        size="small"
        @change="updateBound('min', $event)"
      />
      <span aria-hidden="true">–</span>
      <el-input-number
        :model-value="range.max"
        :placeholder="formatNumber(bounds.max)"
        :aria-label="`${label} · ${t('products.criteria.to')}`"
        :controls="false"
        size="small"
        @change="updateBound('max', $event)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/i18n'
import type { CriteriaRangeDraft } from '@/models/productCriteriaModel.ts'

const props = defineProps<{ label: string; bounds: { min: number; max: number } }>()
const range = defineModel<CriteriaRangeDraft>({ required: true })
const { locale, t } = useI18n()
const integralBounds = computed(() => Number.isInteger(props.bounds.min) && Number.isInteger(props.bounds.max))
const sliderSteps = computed(() => integralBounds.value
  ? Math.max(1, Math.min(1000, props.bounds.max - props.bounds.min))
  : 1000)
const slider = ref<number[]>([])

function position(value: number) {
  const fraction = (value - props.bounds.min) / (props.bounds.max - props.bounds.min || 1)
  return Math.round(Math.max(0, Math.min(1, fraction)) * sliderSteps.value)
}

watch(() => [range.value.min, range.value.max, props.bounds.min, props.bounds.max], () => {
  slider.value = [
    position(range.value.min ?? props.bounds.min),
    position(range.value.max ?? props.bounds.max),
  ]
}, { immediate: true })

function boundAt(step: number) {
  if (step === 0) return props.bounds.min
  if (step === sliderSteps.value) return props.bounds.max
  const value = props.bounds.min + (props.bounds.max - props.bounds.min) * step / sliderSteps.value
  return integralBounds.value ? Math.round(value) : Number(value.toPrecision(12))
}

function formatNumber(value: number) {
  return value.toLocaleString(locale.value, { maximumFractionDigits: 12 })
}

function formatBound(step: number) {
  return formatNumber(boundAt(step))
}

function commitSlider(value: number | number[]) {
  if (!Array.isArray(value) || value.length !== 2) return
  const [min, max] = value as [number, number]
  range.value = {
    min: min === 0 ? null : boundAt(min),
    max: max === sliderSteps.value ? null : boundAt(max),
  }
}

function updateBound(key: keyof CriteriaRangeDraft, value: number | undefined) {
  range.value = { ...range.value, [key]: value != null && Number.isFinite(value) ? value : null }
}
</script>

<style scoped>
.characteristic-range { display: grid; gap: 2px; min-width: 0; }
.characteristic-range__slider { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 6px; }
.characteristic-range__slider .el-slider { width: auto; margin: 0 5px; }
.characteristic-range__slider small { color: var(--el-text-color-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
.characteristic-range__fields { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 5px; }
.characteristic-range__fields .el-input-number { width: 100%; }
.characteristic-range__fields span { color: var(--el-text-color-secondary); }
</style>
