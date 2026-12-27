<template>
  <div class="dynamic-schema-form">
    <template v-if="fields.length > 0">
      <el-form-item
        v-for="field in fields"
        :key="field.name"
        :required="Boolean(field.required)"
        class="dynamic-schema-field"
      >
        <template #label>
          <span class="dynamic-schema-label">
            {{ fieldLabel(field) }}
            <el-tooltip v-if="field.description" :content="field.description" placement="top">
              <button type="button" class="dynamic-schema-help" :aria-label="field.description">
                <el-icon><InfoFilled /></el-icon>
              </button>
            </el-tooltip>
          </span>
        </template>

        <template v-if="field.control === 'UploadFile'">
          <div class="dynamic-upload">
            <el-select
              :model-value="modelValue[field.name]"
              filterable
              clearable
              :placeholder="t('common.placeholders.selectUploadedFile')"
              :loading="Boolean(uploadLoading)"
              class="w-full"
              @update:model-value="(value: FieldValue) => setFieldValue(field.name, value)"
              @visible-change="(isOpen: boolean) => emit('upload-visible-change', isOpen)"
            >
              <el-option
                v-for="file in uploadOptions(field)"
                :key="String(fileValue(file))"
                :label="fileLabel(file)"
                :value="fileValue(file)"
              >
                <div class="dynamic-upload-option">
                  <span>{{ fileLabel(file) }}</span>
                  <small v-if="fileMeta(file)">{{ fileMeta(file) }}</small>
                </div>
              </el-option>
            </el-select>

            <div class="dynamic-upload-actions">
              <input
                :ref="(el) => setFileInputRef(field.name, el)"
                type="file"
                class="dynamic-hidden-file-input"
                :accept="field.accepts?.join(',')"
                @change="(event) => handleFileChange(field, event)"
              />
              <el-button plain :loading="uploadingField === field.name" @click="chooseLocalFile(field.name)">
                {{ t('common.actions.uploadFile') }}
              </el-button>
              <el-button plain :loading="Boolean(uploadLoading)" @click="emit('refresh-uploads')">
                {{ t('common.actions.refreshList') }}
              </el-button>
              <el-button v-if="uploadsHasMore" plain :loading="Boolean(uploadLoading)" @click="emit('load-more-uploads')">
                {{ t('common.actions.loadMore') }}
              </el-button>
            </div>
          </div>
        </template>

        <el-input
          v-else-if="field.control === 'TextField'"
          :type="isSecretField(field) ? 'password' : 'text'"
          :autocomplete="isSecretField(field) ? 'new-password' : undefined"
          :model-value="textFieldValue(field.name)"
          clearable
          :placeholder="field.description || field.name"
          @update:model-value="(value: string) => setFieldValue(field.name, value)"
        />

        <el-date-picker
          v-else-if="field.control === 'DatePicker'"
          :model-value="dateFieldValue(field.name)"
          type="date"
          format="DD.MM.YYYY"
          value-format="YYYY-MM-DD"
          :teleported="false"
          class="w-full"
          :placeholder="field.description || field.name"
          @update:model-value="(value: string | null) => setFieldValue(field.name, value)"
        />

        <el-date-picker
          v-else-if="field.control === 'MonthPicker'"
          :model-value="dateFieldValue(field.name)?.slice(0, 7)"
          type="month"
          format="MM.YYYY"
          value-format="YYYY-MM"
          :teleported="false"
          :placeholder="field.description || field.name"
          @update:model-value="(value: string | null) => setFieldValue(field.name, value ? schemaMonthToUtc(value) : null)"
        />

        <MarketSourceSelector
          v-else-if="schemaEntity(field) === 'MarketSource' && field.control === 'EntitySelector'"
          :model-value="dateFieldValue(field.name)" clearable
          @update:model-value="value => setFieldValue(field.name, value || null)"
        />
        <el-select
          v-else-if="schemaEntity(field) === 'MarketSourceRole' && field.control === 'EnumSelector'"
          :model-value="marketRoles(dateFieldValue(field.name))" multiple clearable
          :placeholder="t('market.ALL')"
          @update:model-value="(values: string[]) => setFieldValue(field.name, values.join(', ') || null)"
        >
          <el-option v-for="role in ['Supplier', 'Competitor', 'Own']" :key="role" :value="role" :label="t('market.' + role.toUpperCase())" />
        </el-select>
        <el-select
          v-else-if="hasSchemaEnumOptions(field)"
          :model-value="enumFieldValue(field)"
          :multiple="field.type === 'Array'"
          clearable
          filterable
          :teleported="false"
          :placeholder="field.description || field.name"
          @update:model-value="(value: string | number | Array<string | number> | null) => setFieldValue(field.name, Array.isArray(value) ? (value.length ? JSON.stringify(value) : '') : value)"
        >
          <el-option v-for="option in schemaEnumOptions(field)" :key="option.value" :label="option.label" :value="option.value" />
        </el-select>

        <SchemaEntityArraySelector v-else-if="field.type === 'Array' && field.control === 'EntitySelector' && ['Organization', 'User', 'Currency', 'Product'].includes(schemaEntity(field) || '')" :entity="schemaEntity(field)!" :model-value="modelValue[field.name]" :placeholder="field.description || field.name" @update:model-value="value => setFieldValue(field.name, value)" />
        <SchemaPartySelector
          v-else-if="field.control === 'EntitySelector' && (schemaEntity(field) === 'Organization' || schemaEntity(field) === 'User')"
          :entity="schemaEntity(field) === 'Organization' ? 'Organization' : 'User'"
          :model-value="dateFieldValue(field.name)"
          :placeholder="field.description || field.name"
          @update:model-value="(value) => setFieldValue(field.name, value)"
        />

        <StorageSelector
          v-else-if="editNestedObjects && field.type !== 'Array' && field.control === 'EntitySelector' && schemaEntity(field) === 'Storage' && !isSupportedSelector(field)"
          :model-value="dateFieldValue(field.name) ?? undefined"
          :placeholder="field.description || undefined"
          @update:model-value="value => setFieldValue(field.name, value ?? null)"
        />

        <SchemaObjectEditor
          v-else-if="editNestedObjects && field.nestedSchema?.fields.length && canEditNestedValue(field, modelValue[field.name])"
          :field="field"
          :value="modelValue[field.name] ?? null"
          @change="value => setFieldValue(field.name, value)"
          v-slot="{ row, update }"
        >
          <DynamicSchemaForm
            v-bind="props"
            :fields="field.nestedSchema.fields"
            :model-value="nestedModel(row)"
            @update-field="(name, value) => update(name, nestedValue(field, name, value))"
          />
        </SchemaObjectEditor>

        <el-input
          v-else-if="isStructuredSchemaField(field)"
          :model-value="String(modelValue[field.name] ?? '')"
          type="textarea"
          :rows="4"
          :placeholder="field.type === 'Array' ? '[]' : '{}'"
          @update:model-value="(value: string) => setFieldValue(field.name, value)"
        />

        <el-checkbox-group
          v-else-if="isProductEventPartsField(field)"
          :model-value="parseProductEventParts(modelValue[field.name])"
          :min="1"
          class="dynamic-schema-flags"
          @change="(value: ProductEventPart[]) => setFieldValue(field.name, formatProductEventParts(value))"
        >
          <el-checkbox v-for="part in productEventParts" :key="part" :value="part">
            {{ t(`jobs.productEventParts.${part}`) }}
          </el-checkbox>
        </el-checkbox-group>

        <template v-else-if="isSelectorControl(field)">
          <el-select
            v-if="isSupportedSelector(field)"
            :model-value="modelValue[field.name]"
            filterable
            clearable
            :remote="isRemoteSelector(field)"
            :remote-method="(query: string) => searchSelectorOptions(field, query)"
            class="w-full"
            :loading="isSelectorLoading(field)"
            :placeholder="field.description || field.name"
            :teleported="false"
            :popper-class="selectorPopperClass(field)"
            @update:model-value="(value: FieldValue) => setFieldValue(field.name, value)"
            @visible-change="(isOpen: boolean) => handleSelectorVisibleChange(field, isOpen)"
          >
            <el-option
              v-for="option in selectorOptions(field)"
              :key="String(selectorOptionValue(field, option))"
              :label="selectorOptionLabel(field, option)"
              :value="selectorOptionValue(field, option)"
            />
          </el-select>
          <el-input
            v-else
            :model-value="textFieldValue(field.name)"
            :placeholder="field.description || field.name"
            @update:model-value="(value: string) => setFieldValue(field.name, value)"
          />
        </template>

        <el-switch
          v-else-if="field.type === 'Boolean'"
          :model-value="Boolean(modelValue[field.name])"
          @update:model-value="(value: boolean) => setFieldValue(field.name, value)"
        />

        <el-input-number
          v-else-if="isNumberField(field)"
          :model-value="numberFieldValue(field.name)"
          class="w-full"
          controls-position="right"
          @update:model-value="(value: number | null) => setFieldValue(field.name, value)"
        />

        <el-input
          v-else
          :model-value="textFieldValue(field.name)"
          :placeholder="field.description || field.name"
          @update:model-value="(value: string) => setFieldValue(field.name, value)"
        />

      </el-form-item>
    </template>

    <el-empty v-else :description="emptyText" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { InfoFilled } from '@element-plus/icons-vue'
import SchemaObjectEditor from './SchemaObjectEditor.vue'
import MarketSourceSelector from '@/components/selectors/MarketSourceSelector.vue'
import StorageSelector from '@/components/selectors/StorageSelector.vue'
import SchemaPartySelector from './SchemaPartySelector.vue'
import SchemaEntityArraySelector from './SchemaEntityArraySelector.vue'
import { hasSchemaEnumOptions, schemaEnumOptions, schemaEntity, schemaMonthToUtc, parseSchemaInputValue } from '@/utils/schemaInputs'
import { attachSelectDropdownInfiniteScroll } from '@/composables/useSelectInfiniteScroll.ts'
import { useI18n } from '@/i18n'
import { isStructuredSchemaField, parseStructuredSchemaValue, type SchemaUiField } from '@/models/schemaModel.ts'
import { formatProductEventParts, parseProductEventParts, productEventParts, type ProductEventPart } from '@/models/productEventParts.ts'

export type FieldValue = string | number | boolean | null

export type DynamicSchemaField = SchemaUiField

// Callers provide several unrelated DTO shapes; the form only handles them through callbacks.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SelectorOption = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type UploadOption = any

const props = withDefaults(defineProps<{
  fields: DynamicSchemaField[]
  modelValue: Record<string, FieldValue>
  emptyText: string
  editNestedObjects?: boolean
  isSecretField?: (field: DynamicSchemaField) => boolean
  uploadFiles?: UploadOption[]
  uploadLoading?: boolean
  uploadingField?: string | null
  uploadsHasMore?: boolean
  isSupportedSelector?: (field: DynamicSchemaField) => boolean
  isSelectorLoading?: (field: DynamicSchemaField) => boolean
  selectorOptions?: (field: DynamicSchemaField) => SelectorOption[]
  selectorOptionValue?: (field: DynamicSchemaField, option: SelectorOption) => string | number
  selectorOptionLabel?: (field: DynamicSchemaField, option: SelectorOption) => string
  searchSelectorOptions?: (field: DynamicSchemaField, query: string) => void
  loadSelectorOptionsOnOpen?: (field: DynamicSchemaField, isOpen: boolean) => void | Promise<void>
  loadMoreSelectorOptions?: (field: DynamicSchemaField) => void | Promise<void>
}>(), {
  editNestedObjects: false,
  isSecretField: () => false,
  uploadFiles: () => [],
  uploadLoading: false,
  uploadingField: null,
  uploadsHasMore: false,
  isSupportedSelector: () => false,
  isSelectorLoading: () => false,
  selectorOptions: () => [],
  selectorOptionValue: (_field, option) => String(option.value ?? option.id ?? ''),
  selectorOptionLabel: (_field, option) => String(option.label ?? option.name ?? option.value ?? option.id ?? ''),
  searchSelectorOptions: () => undefined,
  loadSelectorOptionsOnOpen: () => undefined,
  loadMoreSelectorOptions: undefined,
})

const emit = defineEmits<{
  'update-field': [name: string, value: FieldValue]
  'upload-file': [field: DynamicSchemaField, file: File]
  'upload-visible-change': [isOpen: boolean]
  'refresh-uploads': []
  'load-more-uploads': []
  'selector-load-more': [field: DynamicSchemaField]
}>()

const { t } = useI18n()
const fileInputRefs = new Map<string, HTMLInputElement>()
const selectorPopperPrefix = `dynamic-schema-selector-${Math.random().toString(36).slice(2)}`
const selectorScrollCleanups = new Map<string, () => void>()

onBeforeUnmount(() => {
  selectorScrollCleanups.forEach((cleanup) => cleanup())
  selectorScrollCleanups.clear()
})

function fieldLabel(field: DynamicSchemaField) {
  return field.label || field.name
}

function textFieldValue(name: string): string | number | undefined {
  const value = props.modelValue[name]
  return typeof value === 'string' || typeof value === 'number' ? value : undefined
}

// The schema-driven JSON input uses a .NET flags enum, unlike the GraphQL roles array.
function marketRoles(value?: string) {
  return value?.split(',').map(role => role.trim()).filter(role => role && role !== 'None') ?? []
}

function dateFieldValue(name: string): string | undefined {
  const value = props.modelValue[name]
  return typeof value === 'string' ? value : undefined
}

function numberFieldValue(name: string): number | undefined {
  const value = props.modelValue[name]
  return typeof value === 'number' ? value : undefined
}

function isSelectorControl(field: DynamicSchemaField) {
  return field.control === 'EntitySelector'
    || field.control === 'EnumSelector'
    || field.control === 'NamedObjectSelector'
}

function enumFieldValue(field: DynamicSchemaField): string | number | Array<string | number> | undefined {
  const value = props.modelValue[field.name]
  if (field.type !== 'Array') return typeof value === 'string' || typeof value === 'number' ? value : undefined
  try {
    const parsed: unknown = typeof value === 'string' && value ? JSON.parse(value) : []
    return Array.isArray(parsed) ? parsed.filter((item): item is string | number => typeof item === 'string' || typeof item === 'number') : []
  } catch { return [] }
}

function isProductEventPartsField(field: DynamicSchemaField) {
  return field.control === 'EnumSelector' && (field.dependency?.entityName ?? field.dependsOnEntity) === 'ProductEventParts'
}

function isRemoteSelector(field: DynamicSchemaField) {
  const entityName = field.dependency?.entityName ?? field.dependsOnEntity
  return entityName === 'Product' || entityName === 'Storage' || entityName === 'Sale'
}

function isNumberField(field: DynamicSchemaField) {
  if (['TextField', 'DatePicker', 'MonthPicker', 'EntitySelector', 'EnumSelector', 'NamedObjectSelector'].includes(field.control ?? '')) {
    return false
  }
  return ['int', 'integer', 'long', 'float', 'double', 'decimal', 'number'].includes(field.type.toLowerCase())
}

function uploadOptions(field: DynamicSchemaField) {
  const accepts = field.accepts?.map((item) => item.toLowerCase()) ?? []
  if (accepts.length === 0) return props.uploadFiles

  return props.uploadFiles.filter((file) => accepts.some((accept) => fileLabel(file).toLowerCase().endsWith(accept)))
}

function fileValue(file: UploadOption) {
  return String(file.key ?? file.name ?? file.id ?? '')
}

function fileLabel(file: UploadOption) {
  return String(file.key ?? file.name ?? file.id ?? '')
}

function fileMeta(file: UploadOption) {
  if (typeof file.size !== 'number') return ''

  const units = ['B', 'KB', 'MB', 'GB']
  let value = file.size
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`
}

function canEditNestedValue(field: DynamicSchemaField, value: FieldValue | undefined) {
  if (!isStructuredSchemaField(field)) return false
  if (value == null || value === '') return true
  try {
    const parsed = parseStructuredSchemaValue(field, value)
    return !Array.isArray(parsed) || parsed.every(item => item !== null && typeof item === 'object' && !Array.isArray(item))
  } catch {
    return false
  }
}

function nestedModel(row: Record<string, unknown>): Record<string, FieldValue> {
  return Object.fromEntries(Object.entries(row).map(([name, value]) => [
    name, value !== null && typeof value === 'object' ? JSON.stringify(value) : value as FieldValue,
  ]))
}

function nestedValue(parent: DynamicSchemaField, name: string, value: FieldValue) {
  const field = parent.nestedSchema?.fields.find(item => item.name === name)
  if (!field || value === null || value === '') return value
  try {
    return parseSchemaInputValue(field, value)
  } catch {
    return value
  }
}

function setFieldValue(name: string, value: FieldValue) {
  emit('update-field', name, value)
}

function selectorPopperClass(field: DynamicSchemaField) {
  return `${selectorPopperPrefix}-${field.name.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

async function handleSelectorVisibleChange(field: DynamicSchemaField, isOpen: boolean) {
  await props.loadSelectorOptionsOnOpen(field, isOpen)

  selectorScrollCleanups.get(field.name)?.()
  selectorScrollCleanups.delete(field.name)

  if (!isOpen) return

  const cleanup = await attachSelectDropdownInfiniteScroll(
    selectorPopperClass(field),
    () => {
      if (props.loadMoreSelectorOptions) {
        return props.loadMoreSelectorOptions(field)
      }
      emit('selector-load-more', field)
    },
  )
  selectorScrollCleanups.set(field.name, cleanup)
}

function setFileInputRef(fieldName: string, el: unknown) {
  if (el instanceof HTMLInputElement) {
    fileInputRefs.set(fieldName, el)
  }
}

function chooseLocalFile(fieldName: string) {
  fileInputRefs.get(fieldName)?.click()
}

function handleFileChange(field: DynamicSchemaField, event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  emit('upload-file', field, file)
}
</script>

<style scoped>
.dynamic-schema-form {
  display: grid;
  gap: 0;
}

.dynamic-schema-field {
  margin-bottom: 18px;
}

.dynamic-schema-field:last-child {
  margin-bottom: 0;
}

.dynamic-schema-field :deep(.el-form-item__content) {
  display: block;
}

.dynamic-schema-field :deep(.el-select),
.dynamic-schema-field :deep(.el-date-editor),
.dynamic-schema-field :deep(.el-input-number) {
  width: 100%;
}

.dynamic-schema-flags {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 12px;
}

.dynamic-schema-flags :deep(.el-checkbox) {
  min-width: 0;
  margin-right: 0;
}

.dynamic-schema-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dynamic-schema-help {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: #94a3b8;
  cursor: help;
  font-size: 14px;
  line-height: 1;
  padding: 0;
}

.dynamic-schema-help:hover {
  color: #475569;
}

.dynamic-upload {
  display: grid;
  gap: 10px;
}

.dynamic-upload-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.dynamic-upload-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.dynamic-upload-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.dynamic-upload-option small {
  color: #94a3b8;
}

.dynamic-hidden-file-input {
  display: none;
}
</style>
