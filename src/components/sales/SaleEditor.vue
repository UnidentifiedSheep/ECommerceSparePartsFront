<template>
  <div class="editor" :style="{ '--history-width': panelWidth + 'px' }">
    <el-form label-position="top" class="document" :disabled="disabled" @submit.prevent>
      <div class="parameters">
        <el-form-item :label="t('sales.buyer')"><slot name="buyer" /></el-form-item>
        <el-form-item :label="t('sales.storage')"><slot name="storage" /></el-form-item>
        <el-form-item :label="t('common.labels.currency')">
          <el-select v-model="currencyId" :disabled="locked" :placeholder="t('sales.selectCurrency')">
            <el-option v-for="currency in currencies" :key="currency.id" :label="currency.code" :value="currency.id" />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('common.labels.date')">
          <el-date-picker v-model="date" type="datetime" :clearable="false" format="DD.MM.YYYY HH:mm" value-format="YYYY-MM-DDTHH:mm:ss.SSS" />
        </el-form-item>
      </div>
      <div class="tools">
        <h3>{{ t('sales.positions') }} <span>· {{ items.length }}</span></h3>
        <el-popover trigger="click" :width="248" placement="bottom-end">
          <template #reference>
            <el-button :type="discount ? 'primary' : 'default'" plain>
              {{ t('sales.saleDiscount') }}{{ discount ? ' · ' + percent + '%' : '' }}
            </el-button>
          </template>
          <div class="discount-box">
            <label>{{ t('sales.saleDiscount') }}, %</label>
            <el-input-number v-model="percent" :min="0" :max="99" :precision="2" :aria-label="t('sales.saleDiscount')" />
            <el-switch v-model="applyAll" :disabled="!canDiscount" :active-text="t(locked ? 'orders.onlyExtras' : 'sales.forAll')" />
            <el-button text @click="percent = 0">{{ t('sales.resetSaleDiscount') }}</el-button>
          </div>
        </el-popover>
        <el-popover trigger="click" :width="300" placement="bottom-end">
          <template #reference>
            <el-button :icon="ChatLineSquare" :type="comment.trim() ? 'primary' : 'default'" plain>{{ t('common.labels.comment') }}</el-button>
          </template>
          <el-input v-model="comment" type="textarea" :rows="4" :placeholder="t('sales.saleCommentPlaceholder')" />
        </el-popover>
        <el-button v-if="!visible && selection != null" :icon="Clock" @click="showHistory">{{ t('sales.history.show') }}</el-button>
      </div>
      <slot name="notice" />
      <div class="grid-scroll">
        <table>
          <thead><tr>
            <th>#</th><th>{{ t('common.labels.product') }}</th><th>{{ t('orders.stock') }}</th>
            <th>{{ t('orders.shortCount') }}</th><th>{{ t('orders.price') }}</th>
            <th>{{ t('sales.priceWithDiscount') }}</th><th>{{ t('sales.amount') }}</th>
            <th :aria-label="t('common.labels.actions')"></th>
          </tr></thead>
          <tbody>
            <tr v-if="!items.length"><td colspan="8" class="empty">{{ empty }}</td></tr>
            <tr v-for="(item, i) in items" :key="item.id ?? 'new-' + i" :data-line-index="i"
              :class="{ active: selection === i }" @click="emit('select', i)" @focusin="emit('select', i)">
              <td>{{ i + 1 }}</td>
              <td class="product">
                <b>{{ item.product?.sku }}</b> <span v-if="item.product?.producerName">· {{ item.product.producerName }}</span>
                <div :title="item.product?.name">{{ item.product?.name }}</div>
                <slot name="product" :item="item" :index="i" />
              </td>
              <td>
                <button type="button" class="stock" :style="{ color: productStockColor(stock(item)) }"
                  :disabled="disabled || !hasStorage || !item.product" :title="t('sales.storageBatches')" @click="emit('batches', item)">
                  {{ stockLoading ? '…' : stock(item).toLocaleString(locale) }}
                </button>
                <small v-if="item.product && totals.get(item.product.id) !== item.count">
                  {{ t('sales.selected') }} {{ totals.get(item.product.id) }}
                </small>
              </td>
              <td class="count">
                <el-input-number v-model="item.count" data-line-field="count" :min="1" :max="maxCount?.(item)" :precision="0"
                  :controls="false" :aria-label="t('common.labels.count') + ' ' + item.product?.sku" />
                <small v-if="!stockLoading && stockError(item)" class="error">{{ t('sales.stockExceededShort') }}</small>
                <slot name="quantity" :item="item" />
              </td>
              <td class="price">
                <div class="price-input">
                  <el-input-number v-model="item.price" data-line-field="price" :min="0" :precision="2" :controls="false"
                    :disabled="lockedLine(item)" :aria-label="t('orders.price') + ' ' + item.product?.sku" />
                  <button type="button" :disabled="disabled" :title="t('sales.history.open')" :aria-label="t('sales.history.open')"
                    :class="{ current: visible && selection === i }" @click="showHistory"><el-icon><Clock /></el-icon></button>
                </div>
                <small v-if="!item.price" class="error">{{ t('sales.priceRequired') }}</small>
              </td>
              <td class="discount-price">
                <el-input-number v-model="item.priceWithDiscount" data-line-field="discounted" :min="0" :max="item.price" :precision="2" :controls="false"
                  :disabled="lockedLine(item)" placeholder="—" @change="item.discountMode = 'Manual'"
                  :aria-label="t('sales.priceWithDiscount') + ' ' + item.product?.sku" />
                <small v-if="item.price && item.priceWithDiscount != null && item.priceWithDiscount <= 0" class="error">{{ t('sales.priceRequired') }}</small>
                <small v-if="item.discountMode === 'Sale'" class="auto">{{ t('sales.auto') }} · {{ percent }}%</small>
              </td>
              <td class="sum">
                <strong>{{ money((item.priceWithDiscount ?? item.price) * item.count) }}</strong>
                <del v-if="item.priceWithDiscount != null && item.priceWithDiscount < item.price">{{ money(item.price * item.count) }}</del>
              </td>
              <td>
                <div class="actions">
                  <el-popover v-if="!item.source" trigger="click" :width="280" placement="bottom-end">
                    <template #reference>
                      <el-button :icon="ChatLineSquare" text :type="item.comment.trim() ? 'primary' : 'info'"
                        :aria-label="t('common.labels.comment')" :title="item.comment || t('common.labels.comment')" />
                    </template>
                    <el-input v-model="item.comment" type="textarea" :rows="3" :placeholder="t('sales.itemCommentPlaceholder')" />
                  </el-popover>
                  <el-dropdown trigger="click" :disabled="disabled">
                    <el-button text :icon="MoreFilled" :aria-label="t('common.labels.actions')" />
                    <template #dropdown>
                      <el-dropdown-menu>
                        <el-dropdown-item v-if="!lockedLine(item)" :disabled="!canDiscount && item.discountMode !== 'Sale'" @click="toggleMode(item)">
                          {{ t(item.discountMode === 'Sale' ? 'sales.manualPrice' : 'sales.useDiscount') }}
                        </el-dropdown-item>
                        <el-dropdown-item :disabled="!hasStorage" @click="emit('batches', item)">{{ t('sales.storageBatches') }}</el-dropdown-item>
                      </el-dropdown-menu>
                    </template>
                  </el-dropdown>
                  <el-button text :icon="Delete" class="remove" :aria-label="t('common.actions.delete')" @click.stop="emit('remove', i)" />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="add-row">
        <el-button data-add-product :icon="Plus" type="primary" plain :disabled="!hasStorage" @click="emit('add')">{{ t('sales.addProduct') }}</el-button>
        <slot name="add" />
      </div>
    </el-form>
    <template v-if="visible">
      <div v-if="!narrow" role="separator" aria-orientation="vertical" tabindex="0" class="grip"
        :aria-label="t('sales.history.title')" :aria-valuenow="panelWidth" aria-valuemin="350" aria-valuemax="420"
        @pointerdown="startResize" @pointermove="resize" @keydown.left.prevent="setWidth(panelWidth + 10)"
        @keydown.right.prevent="setWidth(panelWidth - 10)" @dblclick="setWidth(380)" />
      <button v-else class="shade" :aria-label="t('sales.history.close')" @click="hideHistory" />
    </template>
    <slot name="history" :visible="visible" :close="hideHistory" />
  </div>
</template>
<script setup lang="ts" generic="T extends { id?: number | null; product?: { id: number; name: string; sku: string; producerName?: string }; source?: unknown; fulfillment?: unknown; count: number; price: number; priceWithDiscount?: number; comment: string; discountMode: 'Sale' | 'Manual' }">
import { computed, ref } from 'vue'
import { useLocalStorage, useMediaQuery } from '@vueuse/core'
import { ChatLineSquare, Clock, Delete, MoreFilled, Plus } from '@element-plus/icons-vue'
import type { CurrencyModel } from '@/models/currencyModel'
import { useAuthStore } from '@/stores/authStore'
import { useI18n } from '@/i18n'
import { productStockColor } from '@/utils/productStockColor'

const props = defineProps<{
  currencies: CurrencyModel[]; disabled: boolean; locked: boolean; hasStorage: boolean; canDiscount: boolean
  selection: number | null; stockLoading: boolean; empty: string
  stock: (item: T) => number; stockError: (item: T) => boolean; maxCount?: (item: T) => number
}>()
const emit = defineEmits<{ add: []; remove: [index: number]; select: [index: number]; batches: [item: T]; mode: [item: T] }>()
const items = defineModel<T[]>('items', { required: true })
const totals = computed(() => {
  const result = new Map<number, number>()
  for (const { product, count } of items.value) {
    if (product) result.set(product.id, (result.get(product.id) ?? 0) + (count || 0))
  }
  return result
})
const currencyId = defineModel<number>('currencyId')
const date = defineModel<string>('date', { required: true })
const comment = defineModel<string>('comment', { required: true })
const discount = defineModel<number>('discount', { required: true })
const applyAll = defineModel<boolean>('applyAll', { required: true })
const percent = computed({
  get: () => Math.round(discount.value * 10000) / 100,
  set: (value: number | undefined) => { discount.value = Math.round((value || 0) * 100) / 10000 },
})
const { t, locale } = useI18n()
const formatter = computed(() => new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
function money(value: number) { return Number.isFinite(value) ? formatter.value.format(value) : '—' }
function lockedLine(item: T) { return !!(item.source || item.fulfillment) }
function toggleMode(item: T) {
  item.discountMode = item.discountMode === 'Manual' ? 'Sale' : 'Manual'
  emit('mode', item)
}
const auth = useAuthStore()
const key = computed(() => 'sale.history.' + auth.user?.id)
const expanded = useLocalStorage(computed(() => key.value + '.expanded'), true)
const panelWidth = useLocalStorage(computed(() => key.value + '.width'), 380)
const narrow = useMediaQuery('(max-width: 1199px)')
const overlay = ref(false)
const visible = computed(() => props.selection != null && (narrow.value ? overlay.value : expanded.value))
function showHistory() {
  if (narrow.value) overlay.value = true
  else expanded.value = true
}
function hideHistory() {
  if (narrow.value) overlay.value = false
  else expanded.value = false
}
function setWidth(width: number) { panelWidth.value = Math.min(420, Math.max(350, width)) }
let start = 0
function startResize(event: PointerEvent) {
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  start = event.clientX + panelWidth.value
}
function resize(event: PointerEvent) {
  if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) setWidth(start - event.clientX)
}
</script>
<style scoped src="@/assets/sale-dialog.css"></style>
