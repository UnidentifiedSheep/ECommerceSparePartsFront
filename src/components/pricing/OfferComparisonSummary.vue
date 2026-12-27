<template>
  <div class="summary">
    <div><small>{{ t('compare.sale') }} · {{ ours?.name || '—' }}</small><strong>{{ ours ? money(ours.price) : '—' }}</strong></div>
    <div><small>{{ rival ? [rival.name, rival.warehouse].filter(Boolean).join(' · ') : t('market.competitor') }}</small>
      <strong>{{ rival ? money(rival.price) : '—' }}</strong>
    </div>
    <div>
      <small>{{ t('compare.difference') }}</small>
      <strong v-if="difference != null" :class="{ negative: difference < 0, positive: difference > 0 }">
        {{ difference === 0 ? t('compare.same') : t(difference < 0 ? 'compare.higher' : 'compare.lower', { value: money(Math.abs(difference)) }) }}
      </strong>
      <strong v-else>—</strong>
    </div>
    <div>
      <small>{{ rival ? t('compare.match', { price: money(rival.price) }) : t('priceOffers.markup') }}</small>
      <strong v-if="markup" :class="{ negative: markup.difference < 0 }">
        {{ t('priceOffers.markup') }}
        {{ markup.relative == null ? '—' : markup.relative.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 }) }}
        · {{ money(markup.difference) }}
      </strong>
      <span v-else>{{ ours && rival ? t('compare.mixed') : '—' }}</span>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/i18n'
import { comparePrices, matchingMarkup, type ComparisonRow } from '@/models/priceComparison'
import type { CurrencyModel } from '@/models/currencyModel'

const props = defineProps<{ ours?: ComparisonRow; rival?: ComparisonRow; currency: CurrencyModel }>()
const { t, locale } = useI18n()
const difference = computed(() => props.ours && props.rival
  ? comparePrices(props.ours.price, props.rival.price).difference : null)
const markup = computed(() => props.ours?.cost && props.rival
  ? matchingMarkup(props.ours.cost.value, props.ours.cost.currencyId, props.rival.price, props.currency.id) : null)
function money(value: number) {
  return value.toLocaleString(locale.value, { maximumFractionDigits: 2 }) + ' ' + props.currency.currencySign
}
</script>
<style scoped>
.summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; text-align: left; color: var(--app-text); font-variant-numeric: tabular-nums; }
.summary div { display: grid; align-content: start; gap: 4px; overflow-wrap: anywhere; }
.summary small { color: var(--app-text-muted); font-size: 12px; }
.summary strong { font-size: 16px; }
.summary div:last-child { padding-left: 18px; border-left: 1px solid var(--app-border); }
.positive { color: #047455; }
.negative { color: #b74031; }
@media (max-width: 860px) {
  .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .summary div:last-child { padding: 0; border: 0; }
}
@media (max-width: 580px) {
  .summary { gap: 6px; }
  .summary strong { font-size: 13px; }
  .summary small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
}
</style>
