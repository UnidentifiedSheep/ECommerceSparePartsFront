<template>
  <div class="price-history-chart">
    <div class="price-history-legend" :aria-label="t('priceHistory.sources')">
      <button
        v-for="source in sources"
        :key="source"
        type="button"
        :aria-pressed="!hiddenSources.includes(source)"
        @click="toggleSource(source)"
      >
        <span class="price-history-swatch" :style="{ borderTop: lineStyle(source).width + 'px ' + lineStyle(source).type + ' ' + sourceColor(source) }" aria-hidden="true" />
        {{ label(source) }}
      </button>
    </div>
    <div
      ref="element"
      class="price-history-plot"
      tabindex="0"
      :aria-label="t('priceHistory.chartNavigation')"
      @keydown.left.prevent="pan(-1)"
      @keydown.right.prevent="pan(1)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { DataZoomComponent, GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ECharts, EChartsOption } from 'echarts'
import { useI18n } from '@/i18n'
import { useMarketSources } from '@/composables/useMarketSources'
import { sourceColor } from '@/models/marketSource'
import type { PriceHistoryPoint } from '@/services/api/priceOffers'
import { useAppearanceStore } from '@/stores/appearanceStore'
import type { TimeSeriesGranularity } from '@/utils/timeSeries'

use([LineChart, DataZoomComponent, GridComponent, TooltipComponent, CanvasRenderer])

const props = defineProps<{
  points: PriceHistoryPoint[]
  granularity: TimeSeriesGranularity
  currency: string
  initialStart: string
  hasMore: boolean
  loadingMore: boolean
}>()
const emit = defineEmits<{ 'load-more': [] }>()
const { t, locale } = useI18n()
const appearance = useAppearanceStore()
const { label, byKey } = useMarketSources()
function lineStyle(key: string) {
  const roles = byKey.value.get(key)?.roles
  return {
    color: sourceColor(key),
    width: roles?.some(r => r.role === 'OWN') ? 4 : 2,
    type: roles?.some(r => r.role === 'COMPETITOR') ? 'dashed' as const : 'solid' as const,
  }
}
const element = ref<HTMLDivElement>()
const hiddenSources = ref<string[]>([])
const dates = computed(() => props.points.map(point => point.periodStart.slice(0, 10)))
const sources = computed(() => {
  const available = new Set(props.points.flatMap(point => point.sources.map(source => source.source)))
  return [...available].sort()
})
const dateFormatter = computed(() => new Intl.DateTimeFormat(locale.value, {
  year: 'numeric',
  month: props.granularity === 'Year' ? undefined : 'short',
  day: props.granularity === 'Day' ? 'numeric' : undefined,
  timeZone: 'UTC',
}))
const numberFormatter = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
let chart: ECharts | undefined
let observer: ResizeObserver | undefined
let viewport: { start: string; end: string } | undefined
let chartDates: string[] = []

function formatDate(date: string) {
  return dateFormatter.value.format(new Date(date))
}

function formatPrice(price: number) {
  return `${numberFormatter.value.format(price)} ${props.currency}`.trim()
}

function formatTooltip(raw: unknown) {
  const params = Array.isArray(raw) ? raw as Array<{ dataIndex: number }> : []
  const point = props.points[params[0]?.dataIndex ?? -1]
  if (!point) return ''
  return [
    formatDate(point.periodStart),
    ...point.sources.filter(source => !hiddenSources.value.includes(source.source)).map(source => [
      label(source.source),
      `${t('priceHistory.average')} ${formatPrice(source.avgPrice)}`,
      `${t('priceHistory.range')} ${formatPrice(source.minPrice)} – ${formatPrice(source.maxPrice)}`,
      t('priceHistory.offerCount', { count: numberFormatter.value.format(source.offersCount) }),
    ].join('\n')),
  ].join('\n\n')
}

function render() {
  if (!chart || !dates.value.length) return
  const chartStyle = getComputedStyle(element.value!)
  const muted = chartStyle.getPropertyValue('--app-text-muted')
  const border = chartStyle.getPropertyValue('--app-border')
  const fontSize = 12 * appearance.appearance.fontScale / 100
  chartDates = dates.value
  const last = chartDates.length - 1
  const start = lowerBound(viewport?.start ?? props.initialStart)
  const end = viewport ? lowerBound(viewport.end) : last
  const zoom = chartDates.length > 1

  const options: EChartsOption = {
    animation: false,
    textStyle: { fontSize, color: muted },
    grid: { top: 26, right: 16, bottom: zoom ? 60 : 32, left: 12, containLabel: true },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, formatter: formatTooltip },
    xAxis: {
      type: 'category', data: chartDates, axisLabel: { formatter: formatDate, hideOverlap: true },
      axisLine: { lineStyle: { color: border } },
    },
    yAxis: { type: 'value', name: props.currency, scale: true, splitLine: { lineStyle: { color: border } } },
    dataZoom: zoom ? [
      { type: 'inside', startValue: start, endValue: end, moveOnMouseWheel: true, zoomOnMouseWheel: false, filterMode: 'none' },
      { type: 'slider', startValue: start, endValue: end, bottom: 8, height: 22, labelFormatter: (_value, date) => formatDate(date), filterMode: 'none' },
    ] : [],
    series: sources.value.filter(source => !hiddenSources.value.includes(source)).map(source => ({
      id: source,
      name: label(source),
      type: 'line',
      data: props.points.map(point => point.sources.find(item => item.source === source)?.avgPrice ?? null),
      connectNulls: false,
      showSymbol: true,
      symbolSize: 4,
      lineStyle: lineStyle(source),
      itemStyle: { color: sourceColor(source) },
    })),
  }
  chart.setOption(options, { notMerge: true })
}

function lowerBound(date: string) {
  const index = chartDates.findIndex(value => value >= date)
  return index < 0 ? Math.max(chartDates.length - 1, 0) : index
}

function toggleSource(source: string) {
  hiddenSources.value = hiddenSources.value.includes(source)
    ? hiddenSources.value.filter(hidden => hidden !== source)
    : [...hiddenSources.value, source]
}

type ZoomRange = { start?: number; end?: number }
function zoomChanged(raw: unknown) {
  const event = raw as ZoomRange & { batch?: ZoomRange[] }
  const range = event.batch?.[0] ?? event
  if (range.start == null || range.end == null) return
  const last = chartDates.length - 1
  const start = Math.round(last * range.start / 100)
  const end = Math.round(last * range.end / 100)
  if (chartDates[start] && chartDates[end]) {
    viewport = { start: chartDates[start], end: chartDates[end] }
  }
  if (start <= 3 && props.hasMore && !props.loadingMore) emit('load-more')
}

function pan(direction: number) {
  if (!chart || chartDates.length < 2) return
  const start = lowerBound(viewport?.start ?? props.initialStart)
  const end = viewport ? lowerBound(viewport.end) : chartDates.length - 1
  const width = end - start
  const next = Math.min(chartDates.length - 1 - width, Math.max(0, start + direction * Math.max(1, Math.round(width / 4))))
  chart.dispatchAction({ type: 'dataZoom', start: next * 100 / (chartDates.length - 1), end: (next + width) * 100 / (chartDates.length - 1) })
}

watch([() => props.points, () => props.currency, hiddenSources, byKey, locale, () => appearance.appearance.fontScale], render)
onMounted(() => {
  if (!element.value) return
  chart = init(element.value)
  chart.on('datazoom', zoomChanged)
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(element.value)
  render()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.dispose()
})
</script>

<style scoped>
.price-history-legend { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 4px; }
.price-history-legend button {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px;
  color: var(--app-text); background: var(--app-surface-tinted);
  border: 1px solid var(--app-border); border-radius: 6px; cursor: pointer;
}
.price-history-legend button[aria-pressed='false'] { opacity: .6; text-decoration: line-through; }
.price-history-swatch { display: inline-block; width: 16px; height: 3px; border-radius: 2px; }
.price-history-plot { height: min(390px, 51vh); min-height: 235px; width: 100%; }
.price-history-plot:focus-visible { outline: 2px solid var(--el-color-primary); outline-offset: 3px; }
</style>
