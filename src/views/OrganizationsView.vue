<template>
  <div class="organizations-page">
    <PageHeader :title="t('organizationPage.title')" :description="t('organizationPage.description')">
      <template #actions>
        <el-button v-if="canCreateOrganizations" type="primary" @click="openCreateDialog">
          {{ t('organizationPage.create') }}
        </el-button>
      </template>
    </PageHeader>

    <div class="organizations-layout">
      <section class="organizations-panel organizations-list-panel">
        <div class="organizations-toolbar">
          <div class="organizations-toolbar__primary">
            <el-input
              v-model="searchTerm"
              :prefix-icon="Search"
              clearable
              :placeholder="t('organizationPage.searchPlaceholder')"
            />
            <el-select
              v-model="typeFilters"
              multiple
              collapse-tags
              clearable
              :placeholder="t('organizationPage.allTypes')"
            >
              <el-option
                v-for="type in organizationTypes"
                :key="type"
                :label="organizationTypeLabel(type)"
                :value="type"
              />
            </el-select>
            <el-button plain :loading="organizationsLoading" @click="loadOrganizations(true)">
              {{ t('common.actions.refresh') }}
            </el-button>
          </div>
          <div class="organizations-visibility-filter">
            <el-switch
              v-model="showHidden"
              size="small"
              :aria-label="t('organizationPage.showHidden')"
              @change="loadOrganizations(true)"
            />
            <button type="button" @click="toggleShowHidden">{{ t('organizationPage.showHidden') }}</button>
          </div>
        </div>

        <el-table
          ref="organizationsTableRef"
          v-loading="organizationsLoading"
          :data="organizations"
          row-key="id"
          height="100%"
          highlight-current-row
          class="organizations-table"
          :row-class-name="organizationRowClass"
          @current-change="selectOrganization"
        >
          <el-table-column
            prop="name"
            min-width="165"
          >
            <template #header><SortableColumnHeader :label="t('common.labels.name')" field="name" :sort-by="organizationsSortBy" :title="t('products.multiSortHint')" @toggle="handleOrganizationsSortToggle" /></template>
            <template #default="{ row }">
              <div class="organization-name-cell">
                <div>
                  <strong>{{ row.name }}</strong>
                  <el-tooltip
                    v-if="row.isHidden"
                    :content="t('organizationPage.hiddenStatusHint')"
                    placement="top"
                    :show-after="250"
                  >
                    <span class="organization-hidden-badge">
                      <el-icon><Lock /></el-icon>
                      {{ t('organizationPage.hidden') }}
                    </span>
                  </el-tooltip>
                </div>
                <span>{{ row.systemName }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column
            prop="type"
            min-width="90"
          >
            <template #header><SortableColumnHeader :label="t('common.labels.type')" field="type" :sort-by="organizationsSortBy" :title="t('products.multiSortHint')" @toggle="handleOrganizationsSortToggle" /></template>
            <template #default="{ row }">
              {{ organizationTypeLabel(row.type) }}
            </template>
          </el-table-column>
          <el-table-column
            prop="approximateBalance"
            min-width="120"
            align="right"
            header-align="right"
          >
            <template #header>
              <el-tooltip :content="t('organizations.approximateBalance')" placement="top">
                <SortableColumnHeader data-testid="organization-balance-header" :label="t('organizationPage.balance')" field="approximateBalance" :sort-by="organizationsSortBy" :title="t('products.multiSortHint')" @toggle="handleOrganizationsSortToggle" />
              </el-tooltip>
            </template>
            <template #default="{ row }">
              <div class="organization-balance-cell">
                <OrganizationApproximateBalance :organization="row" hide-tooltip />
                <span v-if="row.approximateBalanceInBaseCurrency == null" class="organization-balance-empty">—</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column
            v-if="canEditOrganizations"
            fixed="right"
            width="48"
            align="right"
          >
            <template #default="{ row }">
              <div class="organization-row-actions" @click.stop>
                <ActionIconButton
                  :label="t(row.isHidden ? 'organizationPage.show' : 'organizationPage.hide')"
                  :icon="row.isHidden ? Hide : View"
                  :loading="visibilityUpdatingId === row.id"
                  @click="toggleOrganizationVisibility(row)"
                />
              </div>
            </template>
          </el-table-column>
        </el-table>

        <div class="organizations-pagination">
          <ZeroPagination v-model:page="page" v-model:size="limit" :has-next="hasNext" />
        </div>
      </section>

      <section class="organizations-panel organization-details-panel">
        <template v-if="selectedOrganization">
          <header class="organization-details-header">
            <div class="min-w-0">
              <h2>{{ selectedOrganization.name }}</h2>
              <p>{{ selectedOrganization.systemName }} · {{ organizationTypeLabel(selectedOrganization.type) }}</p>
            </div>
            <div class="organization-details-actions">
              <el-button
                v-if="detailsTab === 'finances' && canCreateTransactions"
                type="primary"
                size="small"
                :icon="Plus"
                :loading="transactionCurrenciesLoading"
                @click="openCreateTransaction"
              >
                {{ t('organizationPage.newTransaction') }}
              </el-button>
              <el-button
                v-if="canEditOrganizations && detailsTab !== 'finances'"
                :icon="EditPen"
                @click="openEditDialog"
              >
                {{ t('common.actions.edit') }}
              </el-button>
              <el-button v-if="detailsTab !== 'finances'" :loading="detailsLoading" @click="loadOrganizationDetails">
                {{ t('common.actions.refresh') }}
              </el-button>
            </div>
          </header>

          <el-tabs v-model="detailsTab" class="organization-tabs">
            <el-tab-pane v-if="canViewFinances" :label="t('organizationPage.finances')" name="finances">
              <div v-loading="financesLoading" class="finances-content">
                <div v-if="financialInfo" class="financial-summary">
                  <div class="current-balance">
                    <span>{{ t('organizationPage.currentBalance') }}</span>
                    <strong :class="amountClass(financialInfo.financialProfile?.netPositionInBaseCurrency ?? 0)">
                      {{ formatAmount(financialInfo.financialProfile?.netPositionInBaseCurrency ?? 0, baseCurrency) }}
                    </strong>
                  </div>
                  <div v-if="summaryCurrencyBalances.length" class="currency-balances" :aria-label="t('organizationPage.currencyBalances')">
                    <div v-for="balance in summaryCurrencyBalances" :key="balance.currency.id" class="currency-balance">
                      <span>{{ balance.currency.shortName }}</span>
                      <strong :class="amountClass(balance.balance)">{{ formatAmount(balance.balance, balance.currency) }}</strong>
                    </div>
                  </div>
                  <div class="minimal-balance-row">
                    <span>{{ t('organizationPage.minimumBalanceLabel') }}:</span>
                    <template v-if="!minimalBalanceEditing">
                      <strong>{{ formatAmount(financialInfo.financialProfile?.minimalAllowedBalance ?? 0, baseCurrency) }}</strong>
                      <el-button v-if="canEditFinances" :icon="EditPen" size="small" text :aria-label="t('organizationPage.editMinimalBalance')" :title="t('organizationPage.editMinimalBalance')" @click="minimalBalanceEditing = true" />
                    </template>
                    <div v-else class="minimal-balance-control">
                      <el-input-number
                        v-model="minimalAllowedBalance"
                        :precision="2"
                        :controls="false"
                        size="small"
                        :disabled="financesSaving"
                        :aria-label="t('organizationPage.minimalBalance')"
                        @keydown.enter.prevent="saveFinancialProfile"
                        @keydown.esc.stop.prevent="cancelMinimalBalanceEdit"
                      />
                      <el-button
                        type="primary"
                        size="small"
                        :disabled="!Number.isFinite(minimalAllowedBalance)"
                        :loading="financesSaving"
                        @click="saveFinancialProfile"
                      >
                        {{ t('common.actions.save') }}
                      </el-button>
                      <el-button size="small" :disabled="financesSaving" @click="cancelMinimalBalanceEdit">{{ t('common.actions.cancel') }}</el-button>
                    </div>
                  </div>
                </div>

                <OrganizationTransactionsPanel
                  v-if="detailsTab === 'finances' && canViewTransactions"
                  :key="selectedOrganization.id"
                  :organization-id="selectedOrganization.id"
                  :refresh-key="transactionsRefreshKey"
                  @refresh-finances="loadFinances"
                  @reversed="handleTransactionReversed"
                />
              </div>
            </el-tab-pane>

            <el-tab-pane :label="t('organizationPage.members')" name="members">
              <div class="tab-toolbar">
                <div>
                  <strong>{{ t('organizationPage.members') }}</strong>
                  <span>{{ t('organizationPage.membersLoaded', { count: members.length }) }}</span>
                </div>
                <el-button v-if="canEditOrganizations" type="primary" size="small" @click="openAddMemberDialog">
                  {{ t('organizationPage.addMember') }}
                </el-button>
              </div>

              <el-table v-loading="membersLoading" :data="members" row-key="user.id" class="members-table">
                <el-table-column :label="t('common.labels.user')" min-width="210">
                  <template #default="{ row }">
                    <button type="button" class="member-link" @click="openUser(row.user.id)">
                      <strong>{{ userName(row.user) }}</strong>
                      <span>{{ row.user.userName }}</span>
                    </button>
                  </template>
                </el-table-column>
                <el-table-column :label="t('organizationPage.role')" min-width="150">
                  <template #default="{ row }">
                    <el-select
                      v-if="canEditOrganizations && row.role !== 'Owner'"
                      v-model="row.role"
                      size="small"
                      :disabled="changingMemberId === row.user.id"
                      @change="changeMemberRole(row, $event)"
                    >
                      <el-option
                        v-for="role in editableRoles"
                        :key="role"
                        :label="organizationRoleLabel(role)"
                        :value="role"
                      />
                    </el-select>
                    <span v-else>{{ organizationRoleLabel(row.role) }}</span>
                  </template>
                </el-table-column>
                <el-table-column v-if="canEditOrganizations" width="90" align="right">
                  <template #default="{ row }">
                    <el-button
                      v-if="row.role !== 'Owner'"
                      text
                      type="danger"
                      :loading="removingMemberId === row.user.id"
                      @click="confirmRemoveMember(row)"
                    >
                      {{ t('common.actions.delete') }}
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div class="load-more-row">
                <el-button v-if="membersHasNext" :loading="membersLoading" @click="loadMembers(false)">
                  {{ t('common.actions.loadMore') }}
                </el-button>
              </div>
            </el-tab-pane>
          </el-tabs>
        </template>

        <el-empty v-else :description="t('organizationPage.selectOrganization')" />
      </section>
    </div>

    <el-dialog v-model="createDialogOpen" :before-close="draftGuard0.beforeClose" :title="t('organizationPage.createTitle')" width="520">
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-position="top">
        <el-form-item :label="t('organizationPage.owner')" prop="owner">
          <UserSelector
            v-model:selected-user="createForm.owner"
            :placeholder="t('organizationPage.selectOwner')"
            :clearable="false"
          />
        </el-form-item>
        <el-form-item :label="t('common.labels.name')" prop="name">
          <el-input v-model="createForm.name" :placeholder="t('organizationPage.namePlaceholder')" />
        </el-form-item>
        <el-form-item
          :label="t('organizationPage.systemName')"
          prop="systemName"
          :error="createSystemNameErrorMessage"
          :validate-status="createSystemNameValidateStatus"
        >
          <el-input
            v-model="createForm.systemName"
            autocomplete="off"
            :placeholder="t('organizationPage.systemNamePlaceholder')"
            @input="handleCreateSystemNameInput"
          >
            <template #suffix>
              <el-icon v-if="createSystemNameStatus === 'checking'" class="is-loading">
                <Loading />
              </el-icon>
              <el-icon v-else-if="createSystemNameStatus === 'available'" class="system-name-available-icon">
                <CircleCheck />
              </el-icon>
            </template>
          </el-input>
          <div v-if="createSystemNameStatus === 'checking'" class="system-name-hint">
            {{ t('organizationPage.systemNameChecking') }}
          </div>
          <div
            v-else-if="createSystemNameStatus === 'available'"
            class="system-name-hint system-name-hint--available"
          >
            {{ t('organizationPage.systemNameAvailable') }}
          </div>
          <div v-else-if="!createForm.systemName" class="system-name-hint">
            {{ t('organizationPage.systemNameAutoHint') }}
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="draftGuard0.requestClose">{{ t('common.actions.cancel') }}</el-button>
        <el-button
          type="primary"
          :loading="creating"
          :disabled="createSystemNameStatus !== 'available'"
          @click="submitCreateOrganization"
        >
          {{ t('common.actions.create') }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="addMemberDialogOpen" :before-close="draftGuard1.beforeClose" :title="t('organizationPage.addMemberTitle')" width="500">
      <el-form label-position="top">
        <el-form-item :label="t('common.labels.user')">
          <UserSelector
            v-model:selected-user="memberForm.user"
            :placeholder="t('organizationPage.selectMemberUser')"
            :clearable="false"
          />
        </el-form-item>
        <el-form-item :label="t('organizationPage.role')">
          <el-select v-model="memberForm.role" class="w-full">
            <el-option
              v-for="role in editableRoles"
              :key="role"
              :label="organizationRoleLabel(role)"
              :value="role"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="draftGuard1.requestClose">{{ t('common.actions.cancel') }}</el-button>
        <el-button type="primary" :disabled="!memberForm.user" :loading="addingMember" @click="submitAddMember">
          {{ t('common.actions.add') }}
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="editDialogOpen" :before-close="draftGuard2.beforeClose" :title="t('organizationPage.editTitle')" width="480">
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-position="top">
        <el-form-item :label="t('common.labels.name')" prop="name">
          <el-input v-model="editForm.name" :placeholder="t('organizationPage.namePlaceholder')" />
        </el-form-item>
        <el-form-item :label="t('organizationPage.systemName')">
          <el-input :model-value="selectedOrganization?.systemName" disabled />
        </el-form-item>
        <el-form-item :label="t('organizationPage.visibility')">
          <div class="organization-visibility-control">
            <el-switch v-model="editForm.isHidden" />
            <div>
              <strong>{{ t('organizationPage.hideOrganization') }}</strong>
              <span>{{ t('organizationPage.hideOrganizationHint') }}</span>
            </div>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="draftGuard2.requestClose">{{ t('common.actions.cancel') }}</el-button>
        <el-button type="primary" :loading="organizationSaving" @click="saveOrganization">
          {{ t('common.actions.save') }}
        </el-button>
      </template>
    </el-dialog>


    <CreateTransactionDialog
      v-if="selectedOrganization"
      v-model="createTransactionDialogOpen"
      :currencies="transactionCurrencies"
      :initial-organization="selectedOrganization"
      @created="handleTransactionCreated"
    />
  </div>
</template>

<script setup lang="ts">
import { useDialogGuard } from '@/composables/useDialogGuard'
import { queryField, useListQueryState } from '@/composables/useListQueryState'
import { queryText, queryStrings, queryPage, querySize, queryBoolean, querySort } from '@/utils/listQuery'

import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox, ElNotification, type FormInstance, type FormRules, type TableInstance } from 'element-plus'
import { CircleCheck, EditPen, Hide, Loading, Lock, Plus, Search, View } from '@element-plus/icons-vue'
import PageHeader from '@/components/common/PageHeader.vue'
import ActionIconButton from '@/components/common/ActionIconButton.vue'
import ZeroPagination from '@/components/common/ZeroPagination.vue'
import SortableColumnHeader from '@/components/common/SortableColumnHeader.vue'
import UserSelector from '@/components/selectors/UserSelector.vue'
import OrganizationApproximateBalance from '@/components/organizations/OrganizationApproximateBalance.vue'
import CreateTransactionDialog from '@/components/transactions/CreateTransactionDialog.vue'
import OrganizationTransactionsPanel from '@/components/organizations/OrganizationTransactionsPanel.vue'
import type {
  OrganizationMemberModel,
  OrganizationModel,
  OrganizationRole,
  OrganizationType,
} from '@/models/organizationModel.ts'
import type { UserModel } from '@/models/userModel.ts'
import type { CurrencyModel } from '@/models/currencyModel.ts'
import {
  addOrganizationMember,
  changeOrganizationMemberRole,
  createOrganization,
  getOrganizationFinancialInfo,
  getOrganizationMembers,
  getOrganizations,
  getOrganizationById,
  isOrganizationSystemNameAvailable,
  removeOrganizationMember,
  updateOrganization,
  updateOrganizationFinancialInfo,
  type GetOrganizationFinancialInfoResponse,
} from '@/services/api/organizations.ts'
import { usePermissions } from '@/composables/usePermissions.ts'
import { toSortExpressions, useMultiSort } from '@/composables/useMultiSort.ts'
import { useI18n } from '@/i18n'
import { normalizeTransliteratedIdentifier } from '@/utils/transliteration.ts'
import { storeToRefs } from 'pinia'
import { useCurrencyStore } from '@/stores/currencyStore.ts'
import { getCurrencies } from '@/services/api/currencies.ts'

interface CreateOrganizationForm {
  owner?: UserModel
  name: string
  systemName: string
}

const organizationTypes: OrganizationType[] = ['Individual', 'Business']
const editableRoles: OrganizationRole[] = ['Admin', 'Manager', 'Member']
const memberPageSize = 20

const route = useRoute()
const router = useRouter()
const { locale, t } = useI18n()
const { hasPermission } = usePermissions()
const { baseCurrency } = storeToRefs(useCurrencyStore())
const canCreateOrganizations = computed(() => hasPermission('ORGANIZATIONS_CREATE'))
const canEditOrganizations = computed(() => hasPermission('ORGANIZATIONS_EDIT'))
const canViewFinances = computed(() => hasPermission('BALANCES_FINANCES_GET'))
const canEditFinances = computed(() => hasPermission('BALANCES_FINANCES_UPDATE'))
const canCreateTransactions = computed(() => hasPermission('BALANCES_TRANSACTION_CREATE'))
const canViewTransactions = computed(() => hasPermission('BALANCES_TRANSACTION_GET_ALL'))
const transactionsRefreshKey = ref(0)

const organizationsTableRef = ref<TableInstance>()
const organizations = ref<OrganizationModel[]>([])
const selectedOrganization = ref<OrganizationModel>()
const searchTerm = ref('')
const typeFilters = ref<OrganizationType[]>([])
const showHidden = ref(false)
const page = ref(0)
const limit = ref(20)
const hasNext = ref(false)
const organizationsLoading = ref(false)
const { sortBy: organizationsSortBy, toggleSort: toggleOrganizationsSort } = useMultiSort(['name'])
const queryState = useListQueryState({
  search: queryField(searchTerm, queryText),
  types: queryField(typeFilters, (value) => queryStrings(value).filter((item): item is OrganizationType => ['Individual', 'Business', 'System'].includes(item))),
  hidden: queryField(showHidden, queryBoolean),
  sort: queryField(organizationsSortBy, querySort(['name', 'type', 'approximateBalance'])),
  page: queryField(page, queryPage),
  size: queryField(limit, querySize),
}, () => loadOrganizations(false))

const detailsLoading = ref(false)
const detailsTab = ref(canViewFinances.value ? 'finances' : 'members')
const members = ref<OrganizationMemberModel[]>([])
const membersPage = ref(0)
const membersHasNext = ref(false)
const membersLoading = ref(false)
const changingMemberId = ref('')
const removingMemberId = ref('')
const financialInfo = ref<GetOrganizationFinancialInfoResponse>()
const summaryCurrencyBalances = computed(() => {
  const balances = financialInfo.value?.balances ?? []
  return balances.filter(balance => balances.length > 1 || balance.currency.id !== baseCurrency.value?.id)
})
const financesLoading = ref(false)
const financesSaving = ref(false)
const minimalAllowedBalance = ref(0)
const minimalBalanceEditing = ref(false)
watch(() => selectedOrganization.value?.id, () => { minimalBalanceEditing.value = false })
const createDialogOpen = ref(false)
const createFormRef = ref<FormInstance>()
const creating = ref(false)
const createSystemNameStatus = ref<'idle' | 'checking' | 'available' | 'unavailable' | 'error'>('idle')
const createSystemNameManuallyEdited = ref(false)
const addMemberDialogOpen = ref(false)
const createTransactionDialogOpen = ref(false)
const transactionCurrencies = ref<CurrencyModel[]>([])
const transactionCurrenciesLoading = ref(false)
const addingMember = ref(false)
const editDialogOpen = ref(false)
const editFormRef = ref<FormInstance>()
const organizationSaving = ref(false)
const visibilityUpdatingId = ref('')
let organizationsRequestId = 0
let detailsRequestId = 0
let createSystemNameRequestId = 0

const createForm = reactive<CreateOrganizationForm>({ owner: undefined, name: '', systemName: '' })
const memberForm = reactive<{ user?: UserModel, role: OrganizationRole }>({ user: undefined, role: 'Member' })
const editForm = reactive({ name: '', isHidden: false })
const createRules = computed<FormRules<CreateOrganizationForm>>(() => ({
  owner: [{ required: true, message: t('organizationPage.ownerRequired'), trigger: 'change' }],
  name: [
    { required: true, message: t('organizationPage.nameRequired'), trigger: 'blur' },
    { min: 3, max: 128, message: t('organizationPage.nameLength'), trigger: 'blur' },
  ],
  systemName: [
    { required: true, message: t('organizationPage.systemNameRequired'), trigger: 'blur' },
    { max: 128, message: t('organizationPage.systemNameLength'), trigger: 'blur' },
  ],
}))
const editRules = computed<FormRules>(() => ({
  name: [
    { required: true, message: t('organizationPage.nameRequired'), trigger: 'blur' },
    { min: 3, max: 128, message: t('organizationPage.nameLength'), trigger: 'blur' },
  ],
}))

const loadOrganizationsDebounced = useDebounceFn(() => loadOrganizations(true), 300)
const checkCreateSystemNameDebounced = useDebounceFn(() => checkCreateSystemName(), 350)
const generateCreateSystemNameDebounced = useDebounceFn(() => generateCreateSystemName(), 250)

const createSystemNameErrorMessage = computed(() => {
  if (createForm.systemName.length > 128) return t('organizationPage.systemNameLength')
  if (createSystemNameStatus.value === 'unavailable') return t('organizationPage.systemNameUnavailable')
  if (createSystemNameStatus.value === 'error') return t('organizationPage.systemNameCheckError')
  return ''
})

const createSystemNameValidateStatus = computed(() => {
  if (createSystemNameStatus.value === 'checking') return 'validating'
  if (createSystemNameStatus.value === 'available') return 'success'
  if (createSystemNameErrorMessage.value) return 'error'
  return ''
})

function organizationTypeLabel(type: OrganizationType) {
  return t(`organizations.types.${type}`)
}

function organizationRoleLabel(role: OrganizationRole) {
  return t(`organizations.roles.${role}`)
}

function userName(user: UserModel) {
  return [user.surname, user.name].filter(Boolean).join(' ') || user.userName
}

function generatedSystemNameCandidate(base: string, attempt: number) {
  const suffix = attempt === 0 ? '' : `-${attempt + 1}`
  const availableBaseLength = 128 - suffix.length
  const trimmedBase = base
    .slice(0, availableBaseLength)
    .replace(/-+$/g, '')
  return `${trimmedBase}${suffix}`
}

async function generateCreateSystemName() {
  if (!createDialogOpen.value || createSystemNameManuallyEdited.value) return

  const base = normalizeTransliteratedIdentifier(createForm.name, '-')
  if (!base) {
    createSystemNameRequestId += 1
    createForm.systemName = ''
    createSystemNameStatus.value = 'idle'
    return
  }

  createForm.systemName = generatedSystemNameCandidate(base, 0)
  const requestId = ++createSystemNameRequestId
  createSystemNameStatus.value = 'checking'

  try {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const candidate = generatedSystemNameCandidate(base, attempt)
      const response = await isOrganizationSystemNameAvailable(candidate)
      if (
        requestId !== createSystemNameRequestId
        || createSystemNameManuallyEdited.value
      ) return

      if (response.isAvailable) {
        createForm.systemName = candidate
        createSystemNameStatus.value = 'available'
        return
      }
    }

    createSystemNameStatus.value = 'unavailable'
  } catch {
    if (requestId === createSystemNameRequestId) {
      createSystemNameStatus.value = 'error'
    }
  }
}

async function checkCreateSystemName() {
  const systemName = createForm.systemName.trim()
  if (!systemName || systemName.length > 128) {
    createSystemNameRequestId += 1
    createSystemNameStatus.value = 'idle'
    return
  }

  const requestId = ++createSystemNameRequestId
  createSystemNameStatus.value = 'checking'
  try {
    const response = await isOrganizationSystemNameAvailable(systemName)
    if (
      requestId !== createSystemNameRequestId
      || systemName !== createForm.systemName.trim()
    ) return

    createSystemNameStatus.value = response.isAvailable ? 'available' : 'unavailable'
  } catch {
    if (requestId === createSystemNameRequestId) {
      createSystemNameStatus.value = 'error'
    }
  }
}

function handleCreateSystemNameInput(value: string) {
  createSystemNameManuallyEdited.value = value.trim() !== ''
  createSystemNameRequestId += 1
  createSystemNameStatus.value = 'idle'

  if (createSystemNameManuallyEdited.value) {
    void checkCreateSystemNameDebounced()
  } else {
    void generateCreateSystemNameDebounced()
  }
}

async function loadOrganizations(reset = false) {
  if (queryState.restoring.value) return
  const requestId = ++organizationsRequestId
  if (reset) page.value = 0
  organizationsLoading.value = true
  try {
    const response = await getOrganizations({
      searchTerm: searchTerm.value.trim() || undefined,
      types: typeFilters.value.length ? typeFilters.value : undefined,
      page: page.value,
      limit: limit.value,
      sortBy: toSortExpressions(organizationsSortBy.value),
      showHidden: showHidden.value,
    })
    if (requestId !== organizationsRequestId) return
    organizations.value = orderOrganizations(response.organizations)
    hasNext.value = response.organizations.length === limit.value

    if (selectedOrganization.value) {
      const current = organizations.value.find((organization) => organization.id === selectedOrganization.value?.id)
      if (current) selectedOrganization.value = current
    }
  } finally {
    if (requestId === organizationsRequestId) organizationsLoading.value = false
  }
}

function organizationRowClass({ row }: { row: OrganizationModel }) {
  return row.isHidden ? 'organization-row--hidden' : ''
}

async function toggleShowHidden() {
  showHidden.value = !showHidden.value
  await loadOrganizations(true)
}

function orderOrganizations(items: OrganizationModel[]) {
  return [...items].sort((left, right) => Number(left.isHidden) - Number(right.isHidden))
}

function openEditDialog() {
  if (!selectedOrganization.value) return
  editForm.name = selectedOrganization.value.name
  editForm.isHidden = selectedOrganization.value.isHidden
  editDialogOpen.value = true
  nextTick(() => editFormRef.value?.clearValidate())
}

async function saveOrganization() {
  const organization = selectedOrganization.value
  if (!organization || !editFormRef.value || organizationSaving.value) return
  const valid = await editFormRef.value.validate().catch(() => false)
  if (!valid) return
  const name = editForm.name.trim()
  const isHidden = editForm.isHidden
  if (name === organization.name && isHidden === organization.isHidden) {
    editDialogOpen.value = false
    return
  }

  organizationSaving.value = true
  try {
    const response = await updateOrganization(organization.id, {
      ...(name !== organization.name ? { name } : {}),
      ...(isHidden !== organization.isHidden ? { isHidden } : {}),
    })
    const updated = { ...organization, ...response.organization, isHidden }
    editDialogOpen.value = false
    if (isHidden && !showHidden.value) {
      organizations.value = organizations.value.filter((item) => item.id !== organization.id)
      selectedOrganization.value = undefined
      members.value = []
      financialInfo.value = undefined
      await router.replace({ name: 'organizations', query: { ...route.query, organizationId: undefined } })
    } else {
      selectedOrganization.value = updated
      organizations.value = orderOrganizations(
        organizations.value.map((item) => item.id === updated.id ? updated : item),
      )
    }
    ElNotification({ title: t('common.labels.success'), message: t('organizationPage.updated'), type: 'success' })
  } finally {
    organizationSaving.value = false
  }
}

async function toggleOrganizationVisibility(organization: OrganizationModel) {
  if (visibilityUpdatingId.value) return
  const isHidden = !organization.isHidden
  const balance = organization.approximateBalanceInBaseCurrency ?? 0
  if (isHidden && balance !== 0) {
    try {
      await ElMessageBox.confirm(
        t('organizationPage.hideWithBalanceConfirm', {
          name: organization.name,
          balance: formatAmount(balance, baseCurrency.value),
        }),
        t('organizationPage.hideWithBalanceTitle'),
        {
          type: 'warning',
          confirmButtonText: t('organizationPage.hide'),
          cancelButtonText: t('common.actions.cancel'),
        },
      )
    } catch {
      return
    }
  }
  visibilityUpdatingId.value = organization.id
  try {
    const response = await updateOrganization(organization.id, { isHidden })
    const updated = {
      ...organization,
      ...response.organization,
      approximateBalanceInBaseCurrency: organization.approximateBalanceInBaseCurrency,
    }

    if (isHidden && !showHidden.value) {
      organizations.value = organizations.value.filter((item) => item.id !== organization.id)
      if (selectedOrganization.value?.id === organization.id) {
        selectedOrganization.value = undefined
        members.value = []
        financialInfo.value = undefined
        await router.replace({ name: 'organizations', query: { ...route.query, organizationId: undefined } })
      }
    } else {
      organizations.value = orderOrganizations(
        organizations.value.map((item) => item.id === updated.id ? updated : item),
      )
      if (selectedOrganization.value?.id === updated.id) selectedOrganization.value = updated
    }

    ElNotification({
      title: t('common.labels.success'),
      message: t(isHidden ? 'organizationPage.hiddenSuccess' : 'organizationPage.shownSuccess'),
      type: 'success',
    })
  } finally {
    visibilityUpdatingId.value = ''
  }
}

async function handleOrganizationsSortToggle(field: string, event: MouseEvent) {
  toggleOrganizationsSort(field, event)
  await loadOrganizations(true)
}

async function selectOrganization(organization?: OrganizationModel) {
  selectedOrganization.value = organization
  await nextTick()
  organizationsTableRef.value?.setCurrentRow(organization)
  if (!organization) return

  if (route.query.organizationId !== organization.id) {
    await router.replace({ name: 'organizations', query: { ...route.query, organizationId: organization.id } })
  }
  await loadOrganizationDetails()
}

async function loadOrganizationDetails() {
  if (!selectedOrganization.value) return
  const requestId = ++detailsRequestId
  detailsLoading.value = true
  try {
    await Promise.all([
      loadMembers(true),
      canViewFinances.value ? loadFinances() : Promise.resolve(),
    ])
    if (requestId !== detailsRequestId) return
  } finally {
    if (requestId === detailsRequestId) detailsLoading.value = false
  }
}

async function loadMembers(reset: boolean) {
  const organization = selectedOrganization.value
  if (!organization || membersLoading.value) return
  if (reset) {
    members.value = []
    membersPage.value = 0
    membersHasNext.value = true
  }
  if (!membersHasNext.value) return

  membersLoading.value = true
  try {
    const response = await getOrganizationMembers({
      organizationId: organization.id,
      page: membersPage.value,
      limit: memberPageSize,
    })
    if (selectedOrganization.value?.id !== organization.id) return
    const existingIds = new Set(members.value.map((member) => member.user.id))
    members.value.push(...response.members.filter((member) => !existingIds.has(member.user.id)))
    membersHasNext.value = response.members.length === memberPageSize
    membersPage.value += 1
  } finally {
    membersLoading.value = false
  }
}

async function loadFinances() {
  const organization = selectedOrganization.value
  if (!organization) return
  financesLoading.value = true
  try {
    const response = await getOrganizationFinancialInfo(organization.id)
    if (selectedOrganization.value?.id !== organization.id) return
    financialInfo.value = response
    minimalAllowedBalance.value = response.financialProfile?.minimalAllowedBalance ?? 0
  } finally {
    financesLoading.value = false
  }
}

async function handleTransactionReversed() {
  await Promise.all([loadFinances(), loadOrganizations(false)])
}

async function openCreateTransaction() {
  if (!selectedOrganization.value || transactionCurrenciesLoading.value) return

  if (transactionCurrencies.value.length === 0) {
    transactionCurrenciesLoading.value = true
    try {
      const response = await getCurrencies()
      transactionCurrencies.value = response.currencies
    } catch (error) {
      ElNotification.error({
        title: t('common.labels.error'),
        message: error instanceof Error ? error.message : t('transactions.loadCurrenciesError'),
      })
      return
    } finally {
      transactionCurrenciesLoading.value = false
    }
  }

  createTransactionDialogOpen.value = true
}

async function handleTransactionCreated() {
  transactionsRefreshKey.value += 1
  await Promise.all([
    loadFinances(),
    loadOrganizations(false),
  ])
}

function openCreateDialog() {
  createSystemNameRequestId += 1
  createSystemNameStatus.value = 'idle'
  createSystemNameManuallyEdited.value = false
  createForm.owner = undefined
  createForm.name = ''
  createForm.systemName = ''
  createDialogOpen.value = true
  createFormRef.value?.clearValidate()
}

async function submitCreateOrganization() {
  if (!createFormRef.value || creating.value) return
  const valid = await createFormRef.value.validate().catch(() => false)
  if (!valid || !createForm.owner || createSystemNameStatus.value !== 'available') return

  creating.value = true
  const systemName = createForm.systemName.trim()
  try {
    createSystemNameRequestId += 1
    createSystemNameStatus.value = 'checking'
    const availability = await isOrganizationSystemNameAvailable(systemName)
    if (!availability.isAvailable) {
      createSystemNameStatus.value = 'unavailable'
      return
    }
    createSystemNameStatus.value = 'available'

    const response = await createOrganization({
      ownerUserId: createForm.owner.id,
      name: createForm.name.trim(),
      systemName,
    })
    createDialogOpen.value = false
    organizations.value = [response.organization, ...organizations.value.filter((item) => item.id !== response.organization.id)]
    ElNotification({ title: t('common.labels.success'), message: t('organizationPage.created'), type: 'success' })
    await selectOrganization(response.organization)
  } finally {
    creating.value = false
  }
}

function openAddMemberDialog() {
  memberForm.user = undefined
  memberForm.role = 'Member'
  addMemberDialogOpen.value = true
}

async function submitAddMember() {
  if (!selectedOrganization.value || !memberForm.user || addingMember.value) return
  addingMember.value = true
  try {
    await addOrganizationMember({
      organizationId: selectedOrganization.value.id,
      userId: memberForm.user.id,
      role: memberForm.role,
    })
    addMemberDialogOpen.value = false
    ElNotification({ title: t('common.labels.success'), message: t('organizationPage.memberAdded'), type: 'success' })
    await loadMembers(true)
  } finally {
    addingMember.value = false
  }
}

async function changeMemberRole(member: OrganizationMemberModel, role: OrganizationRole) {
  if (!selectedOrganization.value) return
  changingMemberId.value = member.user.id
  try {
    await changeOrganizationMemberRole(selectedOrganization.value.id, member.user.id, role)
    ElNotification({ title: t('common.labels.success'), message: t('organizationPage.roleChanged'), type: 'success' })
  } catch (error) {
    await loadMembers(true)
    throw error
  } finally {
    changingMemberId.value = ''
  }
}

async function confirmRemoveMember(member: OrganizationMemberModel) {
  if (!selectedOrganization.value) return
  try {
    await ElMessageBox.confirm(
      t('organizationPage.removeMemberConfirm', { name: userName(member.user) }),
      t('organizationPage.removeMemberTitle'),
      { type: 'warning', confirmButtonText: t('common.actions.delete'), cancelButtonText: t('common.actions.cancel') },
    )
  } catch {
    return
  }
  removingMemberId.value = member.user.id
  try {
    await removeOrganizationMember(selectedOrganization.value.id, member.user.id)
    members.value = members.value.filter((item) => item.user.id !== member.user.id)
    ElNotification({ title: t('common.labels.success'), message: t('organizationPage.memberRemoved'), type: 'success' })
  } finally {
    removingMemberId.value = ''
  }
}

async function saveFinancialProfile() {
  if (!selectedOrganization.value || !canEditFinances.value || !Number.isFinite(minimalAllowedBalance.value) || financesSaving.value) return
  const organizationId = selectedOrganization.value.id
  financesSaving.value = true
  try {
    await updateOrganizationFinancialInfo(organizationId, minimalAllowedBalance.value)
    if (selectedOrganization.value?.id !== organizationId) return
    await loadFinances()
    if (selectedOrganization.value?.id !== organizationId) return
    minimalBalanceEditing.value = false
    ElNotification({ title: t('common.labels.success'), message: t('organizationPage.financesUpdated'), type: 'success' })
  } finally {
    financesSaving.value = false
  }
}

function cancelMinimalBalanceEdit() {
  if (financesSaving.value) return
  minimalAllowedBalance.value = financialInfo.value?.financialProfile?.minimalAllowedBalance ?? 0
  minimalBalanceEditing.value = false
}

function openUser(userId: string) {
  router.push({ name: 'users', query: { userId } })
}

async function selectOrganizationFromRoute() {
  const organizationId = typeof route.query.organizationId === 'string' ? route.query.organizationId : undefined
  if (!organizationId || selectedOrganization.value?.id === organizationId) return
  let organization = organizations.value.find((item) => item.id === organizationId)
  if (!organization) {
    organization = await getOrganizationById(organizationId)
    if (organization) organizations.value = [organization, ...organizations.value.filter((item) => item.id !== organizationId)]
  }
  if (organization) await selectOrganization(organization)
}

function formatAmount(value: number, currency?: CurrencyModel) {
  return `${value.toLocaleString(locale.value, { maximumFractionDigits: 2 })} ${currency?.currencySign || currency?.shortName || ''}`.trim()
}

function amountClass(value: number) {
  return { 'amount-negative': value < 0, 'amount-positive': value > 0 }
}

watch(searchTerm, () => { if (!queryState.restoring.value) loadOrganizationsDebounced() })
watch(typeFilters, () => loadOrganizations(true), { deep: true })
watch([page, limit], ([currentPage, currentLimit], [, previousLimit]) => {
  if (queryState.restoring.value) return
  if (currentLimit !== previousLimit && currentPage !== 0) {
    page.value = 0
    return
  }
  void loadOrganizations(false)
})
watch(() => route.query.organizationId, () => selectOrganizationFromRoute())
watch(canViewFinances, (allowed) => {
  if (!allowed && detailsTab.value === 'finances') detailsTab.value = 'members'
})
watch(
  () => createForm.name,
  () => {
    if (!createSystemNameManuallyEdited.value) {
      createSystemNameRequestId += 1
      createSystemNameStatus.value = 'idle'
      createForm.systemName = generatedSystemNameCandidate(
        normalizeTransliteratedIdentifier(createForm.name, '-'),
        0,
      )
      void generateCreateSystemNameDebounced()
    }
  },
)
watch(createDialogOpen, (isOpen) => {
  if (isOpen) return
  createSystemNameRequestId += 1
})

onMounted(async () => {
  await queryState.restoreInitial()
  await loadOrganizations(false)
  await selectOrganizationFromRoute()
})

const draftGuard0 = useDialogGuard(createDialogOpen, computed(() => creating.value), () => createForm)
const draftGuard1 = useDialogGuard(addMemberDialogOpen, computed(() => addingMember.value), () => memberForm)
const draftGuard2 = useDialogGuard(editDialogOpen, computed(() => organizationSaving.value), () => editForm)
</script>

<style scoped>
.organizations-page { min-height: calc(100vh - var(--app-viewport-offset, 56px)); background: #f8fafc; }
.organizations-layout { display: grid; grid-template-columns: minmax(360px, 0.75fr) minmax(520px, 1.25fr); gap: 16px; padding: 16px; }
.organizations-panel { min-width: 0; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
.organizations-list-panel { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; height: calc(100vh - 120px); min-height: 620px; padding: 16px; }
.organizations-toolbar { display: grid; gap: 4px; padding-bottom: 10px; }
.organizations-toolbar__primary { display: grid; grid-template-columns: minmax(130px, 1fr) 150px auto; align-items: stretch; gap: 8px; }
.organizations-toolbar__primary > :deep(.el-input),
.organizations-toolbar__primary > :deep(.el-select),
.organizations-toolbar__primary > :deep(.el-button) { height: 32px; }
.organizations-toolbar__primary :deep(.el-input__wrapper),
.organizations-toolbar__primary :deep(.el-select__wrapper) { min-height: 32px; }
.organizations-visibility-filter { display: inline-flex; width: fit-content; min-height: 26px; align-items: center; gap: 7px; color: #475569; font-size: 12px; }
.organizations-visibility-filter button { border: 0; background: transparent; padding: 0; color: inherit; font: inherit; cursor: pointer; }
.organizations-visibility-filter button:focus-visible { outline: 2px solid #86bda4; outline-offset: 2px; }
.organizations-table :deep(.el-table__row) { cursor: pointer; }
.organizations-table :deep(.organization-row--hidden > td.el-table__cell) { background: #f8fafc; color: #64748b; }
.organizations-table :deep(.organization-row--hidden > td.el-table__cell:not(:last-child) .cell) { opacity: 0.62; }
.organization-name-cell { min-width: 0; display: grid; gap: 2px; }
.organization-name-cell > div { display: flex; min-width: 0; align-items: baseline; gap: 7px; }
.organization-name-cell strong { overflow: hidden; color: #0f172a; text-overflow: ellipsis; white-space: nowrap; }
.organization-name-cell span { overflow: hidden; color: #64748b; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
.organization-name-cell .organization-hidden-badge {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 3px;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  background: #f1f5f9;
  padding: 1px 5px;
  color: #475569;
  font-size: 10px;
  font-weight: 650;
  line-height: 16px;
}
.organization-hidden-badge :deep(.el-icon) { font-size: 11px; }
.organization-row-actions { display: flex; justify-content: flex-end; gap: 4px; }
.balance-column-header {
  border-bottom: 1px dotted #94a3b8;
  cursor: help;
}
.organization-balance-cell { display: flex; justify-content: flex-end; }
.organization-balance-empty { color: #94a3b8; }
.system-name-hint { width: 100%; margin-top: 4px; color: #64748b; font-size: 12px; line-height: 18px; }
.system-name-hint--available,
.system-name-available-icon { color: #047857; }
.organizations-pagination { border-top: 1px solid #e2e8f0; padding-top: 12px; }
.organization-details-panel { min-height: 620px; overflow: hidden; }
.organization-details-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid #e2e8f0; padding: 16px 18px; }
.organization-details-header h2 { margin: 0; overflow: hidden; color: #0f172a; font-size: 18px; text-overflow: ellipsis; white-space: nowrap; }
.organization-details-header p { margin: 3px 0 0; overflow: hidden; color: #64748b; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.organization-details-actions { display: flex; flex: none; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.organization-visibility-control { display: flex; align-items: flex-start; gap: 10px; }
.organization-visibility-control > div { display: grid; gap: 2px; }
.organization-visibility-control strong { color: #0f172a; font-size: 13px; line-height: 20px; }
.organization-visibility-control span { color: #64748b; font-size: 12px; line-height: 18px; }
.organization-tabs { padding: 0 18px 18px; }
.organization-tabs :deep(.el-tabs__header) { margin-bottom: 14px; }
.tab-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.tab-toolbar > div { display: grid; gap: 2px; }
.tab-toolbar strong { color: #0f172a; font-size: 14px; }
.tab-toolbar span { color: #64748b; font-size: 12px; }
.member-link { display: grid; gap: 2px; width: 100%; padding: 0; border: 0; background: transparent; text-align: left; cursor: pointer; }
.member-link strong { color: #0f172a; font-size: 13px; }
.member-link span { color: #64748b; font-size: 12px; }
.member-link:hover strong { color: #047857; }
.load-more-row { display: flex; justify-content: flex-start; padding-top: 12px; }
.finances-content { min-height: 300px; }
.financial-summary { display: flex; align-items: start; flex-wrap: wrap; gap: 14px 28px; padding: 14px 0 16px; border-bottom: 1px solid var(--app-border); }
.current-balance { display: grid; gap: 5px; min-width: 150px; flex: 1; }
.current-balance > span { color: var(--app-text-muted); font-size: 12px; }
.current-balance > strong { color: var(--app-text); font-size: 26px; line-height: 1.2; font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.currency-balances { display: flex; flex-wrap: wrap; gap: 10px 24px; max-width: 65%; }
.currency-balance { display: grid; gap: 6px; }
.currency-balance > span { color: var(--app-text-muted); font-size: 11px; }
.currency-balance > strong { font-size: 14px; font-weight: 650; font-variant-numeric: tabular-nums; }
.minimal-balance-row { display: flex; width: 100%; min-height: 24px; flex-wrap: wrap; align-items: center; gap: 5px; font-size: 12px; color: var(--app-text-muted); }
.minimal-balance-row > strong { font-size: 12px; font-weight: 500; color: var(--app-text); }
.minimal-balance-row > .el-button { padding: 3px; height: 24px; margin: 0; }
.minimal-balance-control { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
.minimal-balance-control :deep(.el-input-number) { width: 150px; }
.minimal-balance-control > .el-button { margin: 0; }
.amount-negative { color: #dc2626 !important; }
.amount-positive { color: #047857 !important; }
@media (max-width: 1080px) {
  .organizations-layout { grid-template-columns: 1fr; }
  .organizations-list-panel { height: 560px; min-height: 0; }
}
@media (max-width: 680px) {
  .organizations-layout { padding: 10px; }
  .organizations-toolbar__primary { grid-template-columns: 1fr; }
  .currency-balances { max-width: 100%; }
}
</style>
