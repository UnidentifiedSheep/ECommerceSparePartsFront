<template>
  <section class="merge-result">
    <h3 class="merge-result-heading">{{ t('products.merge.previewTitle') }}</h3>
    <div class="merge-result-body">
      <div v-if="images.length" class="merge-result-gallery">
        <el-image :src="images[activeIndex]" :alt="product.name" fit="contain" class="merge-result-photo">
          <template #error><span class="merge-image-error">{{ t('products.details.imageUnavailable') }}</span></template>
        </el-image>
        <div v-if="images.length > 1" class="merge-result-thumbnails">
          <button
            v-for="(image, index) in images"
            :key="index"
            :aria-label="photoLabel(index, image)"
            :aria-pressed="index === activeIndex"
            type="button"
            class="merge-result-thumbnail"
            @click="activeIndex = index"
          >
            <el-image :src="image" alt="" fit="contain" lazy />
            <el-icon v-if="isNewImage(image)" class="merge-result-thumbnail-added" aria-hidden="true"><CirclePlusFilled /></el-icon>
          </button>
        </div>
        <el-tag v-if="isNewImage(images[activeIndex])" type="success" size="small">{{ t('products.merge.added') }}</el-tag>
      </div>
      <div class="merge-result-fields">
        <h4>{{ product.name }}</h4>
        <p class="merge-result-sku">{{ product.sku }} · {{ product.producer.name }}</p>
        <p v-if="!images.length" class="merge-result-sku">{{ t('products.details.noImages') }}</p>
        <dl v-if="fields.length || product.eans?.length" class="merge-result-values">
          <div v-for="field in fields" :key="field.key" class="merge-result-row">
            <dt>{{ field.label }}</dt>
            <dd>
              <span>{{ field.value }}</span>
              <el-tag v-if="field.status === 'added'" type="success" size="small">{{ t('products.merge.fromSource') }}</el-tag>
              <el-tag v-else-if="field.status === 'kept'" type="warning" size="small">{{ t('products.merge.keepsTargetValue') }}</el-tag>
              <el-tag v-else-if="field.status === 'removed'" type="info" size="small">{{ t('products.merge.removed') }}</el-tag>
            </dd>
          </div>
          <div v-if="product.eans?.length" class="merge-result-row">
            <dt>EAN</dt>
            <dd class="merge-result-eans">
              <div v-for="ean in product.eans" :key="ean">
                <span>{{ ean }}</span>
                <el-tag v-if="!target.eans?.includes(ean)" type="success" size="small">{{ t('products.merge.added') }}</el-tag>
              </div>
            </dd>
          </div>
        </dl>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CirclePlusFilled } from '@element-plus/icons-vue'
import { useI18n } from '@/i18n'
import type { ProductMergePreviewQuery } from '@/graphql/generated/graphql'
import type { ProductModel } from '@/models/productModel'
import { dimensionMeasureUnitLabel, weightMeasureUnitLabel } from '@/utils/measurementUnits'

type MergePreviewProducts = ProductMergePreviewQuery['products']
type ResultProduct = MergePreviewProducts['mergePreview']['product']
type TargetProduct = NonNullable<MergePreviewProducts['byId']>
type FieldStatus = 'added' | 'kept' | 'removed'

interface Field {
  key: string
  label: string
  value: string
  status?: FieldStatus
}

const props = defineProps<{ product: ResultProduct; target: TargetProduct; source: ProductModel }>()
const { locale, t } = useI18n()
const activeIndex = ref(0)
const images = computed(() => props.product.images.filter(Boolean))
const originalImages = computed(() => new Set(props.target.images))
const numberFormatter = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 6 }))
const formatNumber = (value: number) => numberFormatter.value.format(value)

watch(() => props.product, () => { activeIndex.value = 0 })

function isNewImage(image?: string) {
  return Boolean(image && !originalImages.value.has(image))
}

function photoLabel(index: number, image: string) {
  const label = t('products.merge.photoNumber', { number: index + 1 })
  return isNewImage(image) ? `${label} · ${t('products.merge.added')}` : label
}

function formatSize(size: ResultProduct['size'] | ProductModel['size']) {
  if (!size) return null
  return `${[size.length, size.width, size.height].map(formatNumber).join(' × ')} ${dimensionMeasureUnitLabel(size.unit)}`
}

function formatWeight(weight: ResultProduct['weight'] | ProductModel['weight']) {
  return weight ? `${formatNumber(weight.weight)} ${weightMeasureUnitLabel(weight.unit, weight.weight)}` : null
}

function formatPair(pair: ResultProduct['pair']) {
  return pair ? `${pair.sku} · ${pair.producer.name}` : null
}

function describeField(
  key: string,
  label: string,
  result: string | null | undefined,
  previous: string | null | undefined,
  sourceValue?: string | null,
): Field[] {
  if (!result && !previous) return []
  let status: FieldStatus | undefined
  if (!result) status = 'removed'
  else if (!previous) status = 'added'
  else if (sourceValue && result === previous && sourceValue !== result) status = 'kept'
  return [{ key, label, value: result || '—', status }]
}

const fields = computed<Field[]>(() => {
  const { product, target, source } = props
  const previousCharacteristics = new Map(target.characteristics.map(({ characteristic, value }) => [characteristic.id, value]))
  const sourceCharacteristics = new Map(source.characteristics?.map(({ characteristicId, value }) => [characteristicId, value]))
  return [
    ...describeField('group', t('products.merge.group'), product.group?.name, target.group?.name, source.group?.name),
    ...describeField('size', t('products.details.size'), formatSize(product.size), formatSize(target.size), formatSize(source.size)),
    ...describeField('weight', t('products.criteria.weight'), formatWeight(product.weight), formatWeight(target.weight), formatWeight(source.weight)),
    ...describeField('indicator', t('products.details.indicator'), product.indicator, target.indicator),
    ...describeField('pair', t('products.details.pairProduct'), formatPair(product.pair), formatPair(target.pair)),
    ...(product.packingUnit == null ? [] : [{
      key: 'packingUnit', label: t('products.merge.packingUnit'), value: formatNumber(product.packingUnit),
    }]),
    ...product.characteristics.flatMap(({ characteristic, value }) => describeField(
      `characteristic-${characteristic.id}`, characteristic.name, value,
      previousCharacteristics.get(characteristic.id), sourceCharacteristics.get(characteristic.id),
    )),
    ...describeField('description', t('products.merge.description'), product.description, target.description),
  ]
})
</script>

<style scoped>
.merge-result {
  overflow: hidden;
  border: 1px solid var(--app-border);
  border-radius: 8px;
}

.merge-result-heading {
  margin: 0;
  padding: 8px 14px;
  background: color-mix(in srgb, var(--el-color-primary) 9%, var(--app-surface));
  border-bottom: 1px solid var(--app-border);
  font-size: 15px;
  font-weight: 650;
}

.merge-result-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  padding: 14px;
}

.merge-result-body:has(.merge-result-gallery) {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
}

.merge-result-gallery { min-width: 0; }
.merge-result-gallery > .el-tag { margin-top: 6px; }

.merge-result-photo {
  display: block;
  width: 100%;
  aspect-ratio: 1.2;
  background: var(--app-surface);
  border: 1px solid var(--app-border);
  border-radius: 8px;
}

.merge-image-error {
  display: grid;
  height: 100%;
  align-items: center;
  padding: 8px;
  color: var(--app-text-muted);
  font-size: 12px;
  text-align: center;
}

.merge-result-thumbnails {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  margin-top: 6px;
  padding: 2px;
}

.merge-result-thumbnail {
  position: relative;
  flex: 0 0 46px;
  height: 42px;
  padding: 2px;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: var(--app-surface);
  cursor: pointer;
}

.merge-result-thumbnail[aria-pressed='true'] { border-color: var(--el-color-primary); }
.merge-result-thumbnail:focus-visible { outline: 2px solid var(--el-color-primary); }
.merge-result-thumbnail .el-image { width: 100%; height: 100%; }
.merge-result-thumbnail-added { position: absolute; top: 2px; right: 2px; color: var(--el-color-success-dark-2); background: var(--app-surface); border-radius: 50%; }
.merge-result-fields h4 { margin: 0; font-size: 20px; font-weight: 650; line-height: 1.25; }
.merge-result-sku { margin: 4px 0 8px; color: var(--app-text-muted); }
.merge-result-values { margin: 8px 0 0; }

.merge-result-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.7fr);
  gap: 10px;
  padding: 5px 0;
  border-top: 1px solid var(--app-border);
  overflow-wrap: anywhere;
}

.merge-result-row dt { color: var(--app-text-muted); }
.merge-result-row dd, .merge-result-eans > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 8px; margin: 0; }
.merge-result-row dd.merge-result-eans { display: grid; }

@media (max-width: 560px) {
  .merge-result-body:has(.merge-result-gallery) { grid-template-columns: minmax(0, 1fr); }
  .merge-result-photo { max-height: 160px; }
}
</style>
