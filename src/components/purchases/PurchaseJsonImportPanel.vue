<template>
  <div class="purchase-import" :aria-busy="busy">
    <div class="actions">
      <strong>{{ t('purchases.jsonImport.title') }} · {{ data?.group.supplier }} {{ currency.shortName }} · {{ storageCode }}</strong>
      <el-button v-if="data && !wrote" link :disabled="busy" @click="editJson">{{ t('products.groupImport.editJson') }}</el-button>
    </div>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <ImportJsonInput v-if="!data" v-model="raw" :busy="busy" @check="prepare" />
    <template v-else>
      <div v-if="!currencyMatches" class="actions">
        <span class="error">{{ t('purchases.jsonImport.currencyMismatch', { code: data.currency ?? '' }) }}</span>
        <el-button v-if="matchingCurrency" :disabled="busy" @click="emit('currency', matchingCurrency.id)">
          {{ t('purchases.jsonImport.switchCurrency', { code: data.currency ?? '' }) }}
        </el-button>
      </div>
      <ImportReviewTable :rows="data.group.rows" :busy="busy || needsResolve" :inert="busy" :locked="wrote" @producer="selectProducer" @remove="removeRow">
        <el-table-column :label="t('common.labels.count')" width="90">
          <template #default="{ row }">
            <el-input-number v-model="row.count" size="small" :controls="false" :min="1" :max="2147483647"
              :precision="0" :aria-label="t('common.labels.count') + ' ' + row.sku" />
          </template>
        </el-table-column>
        <el-table-column :label="t('common.labels.price')" width="120">
          <template #default="{ row }">
            <el-input-number v-model="row.price" size="small" :controls="false" :min="0"
              :precision="2" :aria-label="t('common.labels.price') + ' ' + row.sku" />
          </template>
        </el-table-column>
        <el-table-column :label="t('purchases.amount')" width="125" align="right">
          <template #default="{ row }">{{ money(row.price * row.count) }}</template>
        </el-table-column>
      </ImportReviewTable>
      <p v-if="missing && !canCreate" class="error">{{ t('products.groupImport.createPermission') }}</p>
      <p v-else-if="missing">{{ t('purchases.jsonImport.createHint') }}</p>
      <template v-if="needsReview">
        <p>{{ reviewReason }}</p>
        <el-checkbox v-model="reviewed" :disabled="busy">{{ t('purchases.jsonImport.reviewed') }}</el-checkbox>
      </template>
    </template>
    <div class="actions">
      <strong v-if="data" role="status">{{ t('purchases.jsonImport.summary', { count: data.group.rows.length, total: money(total) }) }}</strong>
      <div>
        <el-button :disabled="busy" @click="guard.requestClose">{{ t('common.actions.cancel') }}</el-button>
        <el-button v-if="data && needsResolve" :loading="busy" @click="retry">{{ t('products.groupImport.recheck') }}</el-button>
        <el-button v-else-if="data" type="primary" :disabled="!ready" :loading="busy" @click="apply">
          {{ t(missing ? 'purchases.jsonImport.createAndAdd' : 'purchases.jsonImport.add') }}
        </el-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useMarketSources } from '@/composables/useMarketSources'
import { computed, onMounted, ref, watch } from 'vue'
import ImportJsonInput from '@/components/products/ImportJsonInput.vue'
import ImportReviewTable from '@/components/products/ImportReviewTable.vue'
import { useDialogGuard } from '@/composables/useDialogGuard'
import { usePermissions } from '@/composables/usePermissions'
import { useI18n } from '@/i18n'
import type { CurrencyModel } from '@/models/currencyModel'
import type { ProductSearchModel } from '@/models/productSearchModel'
import { ProductImportIssue, type ProductImportRow } from '@/models/productGroupImport'
import { parsePurchaseImport, purchaseCurrencyMatches, purchaseImportLimits, PurchaseImportIssue, type PurchaseImportData } from '@/models/purchaseJsonImport'
import { executeProductCreation, matchImportProducer, resolveImportGroups } from '@/services/productGroupImport'
import { importPriceCents, importQuantity } from '@/utils/importNumbers'

const props = defineProps<{ storageCode: string; currency: CurrencyModel; currencies: CurrencyModel[]; initialText: string; empty: boolean }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{
  import: [rows: Array<{ product: ProductSearchModel; count: number; price: number }>]
  currency: [id: number]
}>()
const { t, locale } = useI18n()
const { hasPermission } = usePermissions()
const canRead = computed(() => hasPermission('ARTICLES_GET_MAIN') && hasPermission('PURCHASE_CREATE'))
const canCreate = computed(() => hasPermission('ARTICLES_CREATE'))
const raw = ref('')
const error = ref('')
const busy = ref(false)
const wrote = ref(false)
const reviewed = ref(false)
const needsResolve = ref(false)
const data = ref<PurchaseImportData>()
const guard = useDialogGuard(open, busy, () => ({ raw: raw.value, rows: data.value?.group.rows }))
const currencyMatches = computed(() => !!data.value && purchaseCurrencyMatches(data.value.currency, props.currency))
const matchingCurrency = computed(() => props.empty && data.value?.currency
  ? props.currencies.find(item => purchaseCurrencyMatches(data.value!.currency, item))
  : undefined)
const missing = computed(() => data.value?.group.rows.some(row => !row.productId))
const reviewReason = computed(() => {
  const reasons = []
  if (data.value?.partial) reasons.push(t('purchases.jsonImport.partial'))
  if (!data.value?.currency) reasons.push(t('purchases.jsonImport.noCurrency'))
  if (data.value?.group.rows.some(row => row.returnedCount)) reasons.push(t('purchases.jsonImport.returns'))
  return reasons.join(' ')
})
const needsReview = computed(() => !!reviewReason.value)
const total = computed(() => (data.value?.group.rows.reduce((sum, row) => sum + Math.round(row.price * 100) * row.count, 0) ?? 0) / 100)
const ready = computed(() => canRead.value && !!data.value?.group.rows.length && currencyMatches.value && !needsResolve.value
  && (!needsReview.value || reviewed.value) && (!missing.value || canCreate.value)
  && Number.isSafeInteger(Math.round(total.value * 100))
  && data.value.group.rows.every(row => row.producerId && (row.productId || row.name.trim().length >= 3)
    && importQuantity(row.count) !== undefined && importPriceCents(row.price, true) !== undefined))

function money(value: number) {
  return `${value.toLocaleString(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyMatches.value ? props.currency.currencySign : data.value?.currency ?? ''}`
}

function message(cause: unknown) {
  if (cause instanceof PurchaseImportIssue) return t(`purchases.jsonImport.errors.${cause.code}`, { row: cause.row, ...purchaseImportLimits })
  if (cause instanceof ProductImportIssue) return t(`products.groupImport.errors.${cause.code}`, { group: '', row: '', ...cause.params })
  return cause instanceof Error ? cause.message : t('products.groupImport.failed')
}

function editJson() {
  data.value = undefined
  error.value = ''
  reviewed.value = false
  needsResolve.value = false
}

function removeRow(row: ProductImportRow) {
  if (busy.value || wrote.value || !data.value) return
  const group = data.value.group
  group.rows = group.rows.filter(item => item !== row)
  if (!group.rows.length) editJson()
}

async function resolve(row?: ProductImportRow, id?: number) {
  if (busy.value || !canRead.value || !data.value) return
  busy.value = true
  error.value = ''
  try {
    const groups = [data.value.group]
    if (row) await matchImportProducer(groups, row, id)
    else await resolveImportGroups(groups)
    needsResolve.value = false
  } catch (cause) {
    needsResolve.value = true
    error.value = message(cause)
  } finally { busy.value = false }
}

function selectProducer(row: ProductImportRow, id?: number) {
  void resolve(row, id)
}

function retry() {
  void resolve()
}

const { importKeys } = useMarketSources(['SUPPLIER'], false)
async function prepare() {
  if (busy.value || !canRead.value || data.value) return
  try {
    busy.value = true
    const keys = await importKeys().finally(() => { busy.value = false })
    if (!open.value) return
    data.value = parsePurchaseImport(raw.value, keys)
  } catch (cause) {
    error.value = message(cause)
    return
  }
  await resolve()
  if (ready.value && !missing.value && !needsReview.value) addToDraft()
}

function addToDraft() {
  if (!ready.value || !data.value || missing.value || !open.value) return
  emit('import', data.value.group.rows.map(row => ({
    product: { id: row.productId!, sku: row.sku, name: row.productName || row.name, producerId: row.producerId!, producerName: row.producerLabel, stock: 0 },
    count: row.count,
    price: row.price,
  })))
  guard.markClean()
  open.value = false
}

async function apply() {
  if (!ready.value || busy.value || !data.value) return
  busy.value = true
  error.value = ''
  try {
    if (missing.value) {
      await executeProductCreation([data.value.group], {
        canRead: () => canRead.value, canCreate: () => canCreate.value, canLink: () => false,
      }, () => {}, () => { wrote.value = true })
    }
    addToDraft()
  } catch (cause) {
    error.value = message(cause)
    needsResolve.value = true
  } finally { busy.value = false }
}

watch(() => [props.currency.id, data.value?.group.rows.map(row => [row.key, row.count, row.price, row.manualProducerId])], () => {
  reviewed.value = false
})
onMounted(() => {
  if (props.initialText) {
    raw.value = props.initialText
    void prepare()
  }
})
</script>

<style scoped>
.purchase-import { display: grid; min-width: 0; gap: 10px; }
.actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.purchase-import :deep(.el-input-number) { width: 100%; }
.purchase-import p { margin: 0; font-size: 13px; color: var(--app-text-muted); }
.purchase-import .error { color: var(--el-color-danger); }
.purchase-import .el-checkbox { height: auto; white-space: normal; }
</style>
