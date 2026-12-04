<template>
  <el-dialog
    v-model="open"
    :title="t(`documentPayment.${kind}`)"
    width="min(440px, calc(100vw - 24px))"
    align-center
    append-to-body
    :show-close="!busy"
    :close-on-press-escape="!busy"
    :close-on-click-modal="false"
    @opened="amountInput?.select()"
  >
    <div class="payment-total">
      <span>{{ t('documentPayment.total') }}</span>
      <strong>{{ displayTotal }} {{ currency.currencySign || currency.code }}</strong>
    </div>
    <el-form label-position="top" class="payment-form" @submit.prevent="confirm(amount)">
      <el-form-item :label="t('documentPayment.amount')">
        <el-input ref="amountInput" v-model="draft" inputmode="decimal" size="large" :disabled="busy" @input="error = ''">
          <template #append>{{ currency.code }}</template>
        </el-input>
      </el-form-item>
      <p v-if="error" class="payment-error" role="alert">{{ error }}</p>
    </el-form>
    <template #footer>
      <div class="payment-actions">
        <el-button text :disabled="busy || !canSubmit" @click="confirm(null)">{{ t('documentPayment.withoutPayment') }}</el-button>
        <div class="payment-confirm">
          <el-button :disabled="busy" @click="open = false">{{ t('common.actions.cancel') }}</el-button>
          <el-button type="primary" :disabled="!canSubmit || amount === undefined || amount <= 0" :loading="busy" @click="confirm(amount)">
            {{ t('documentPayment.pay') }}
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { InputInstance } from 'element-plus'
import type { CurrencyModel } from '@/models/currencyModel'
import { useI18n } from '@/i18n'

const props = defineProps<{
  kind: 'sale' | 'purchase'
  total: number
  currency: CurrencyModel
  canSubmit: boolean
  save: (amount: number | null) => Promise<void>
}>()
const open = defineModel<boolean>({ required: true })
const { t, locale } = useI18n()
const amountInput = ref<InputInstance>()
const draft = ref('')
const error = ref('')
const busy = ref(false)
const displayTotal = computed(() => props.total.toLocaleString(locale.value, { maximumFractionDigits: 2 }))
const amount = computed(() => {
  const value = draft.value.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(?:\.\d{0,2})?$/.test(value)) return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
})

watch(open, (visible) => {
  if (!visible) return
  draft.value = props.total.toLocaleString(locale.value, {
    useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2,
  })
  error.value = ''
})

async function confirm(value: number | null | undefined) {
  if (busy.value || !props.canSubmit || value === undefined || value === 0) return
  busy.value = true
  error.value = ''
  try {
    await props.save(value)
    open.value = false
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : t('documentPayment.error')
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.payment-total {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
}
.payment-total strong { color: var(--el-text-color-primary); overflow-wrap: anywhere; }
.payment-form { margin-top: 16px; }
.payment-form :deep(.el-form-item) { margin-bottom: 0; }
.payment-form :deep(.el-input-group__append) { padding-inline: 12px; }
.payment-form :deep(.el-input__inner) { font-variant-numeric: tabular-nums; }
.payment-error { color: var(--el-color-danger); margin: 8px 0 0; }
.payment-actions, .payment-confirm { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.payment-actions { justify-content: space-between; }
.payment-confirm { margin-inline-start: auto; }
.payment-actions :deep(.el-button) { margin: 0; }
</style>
