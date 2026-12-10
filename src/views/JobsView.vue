<template>
  <div class="jobs-page">
    <PageHeader :title="t('jobs.title')" :description="t('jobs.description')">
      <template #actions>
        <el-button type="primary" :loading="isLoadingJobs" @click="loadJobs">
          {{ t('common.actions.refresh') }}
        </el-button>
      </template>
    </PageHeader>

    <div class="jobs-content">
      <section class="service-strip">
        <div
          v-for="service in serviceCards"
          :key="service.key"
          class="service-card"
          :class="{ unavailable: !service.available }"
        >
          <div class="service-card-title">
            <span>{{ serviceLabel(service.key) }}</span>
            <el-tag :type="service.available ? 'success' : 'info'" effect="plain">
              {{ service.available ? t('jobs.available') : t('jobs.unavailable') }}
            </el-tag>
          </div>
          <div class="service-card-meta">
            {{ service.available ? t('jobs.count', { count: service.jobsCount }) : serviceErrorText(service) }}
          </div>
        </div>
      </section>

      <el-tabs v-model="activeJobsTab" class="jobs-tabs">
        <el-tab-pane :label="t('jobs.availableTab')" name="available" />
        <el-tab-pane :label="t('jobs.currentTab')" name="current" />
        <el-tab-pane :label="t('jobs.schedulesTab')" name="schedules" />
      </el-tabs>

    <section v-if="activeJobsTab === 'available'" class="available-jobs-panel">
      <div class="available-jobs-toolbar">
        <el-input
          v-model="searchQuery"
          clearable
          :placeholder="t('jobs.searchPlaceholder')"
          class="available-jobs-search"
        />

        <el-select v-model="selectedService" clearable :placeholder="t('jobs.allServices')" class="available-jobs-service">
          <el-option
            v-for="service in serviceCards"
            :key="service.key"
            :label="serviceLabel(service.key)"
            :value="service.key"
          />
        </el-select>

        <el-checkbox v-model="showUnavailable" class="available-jobs-checkbox">
          {{ t('jobs.showUnavailable') }}
        </el-checkbox>
      </div>

      <div class="available-jobs-list">
        <el-empty v-if="!isLoadingJobs && visibleJobs.length === 0" :description="t('jobs.emptyAvailable')" />

        <button
          v-for="item in visibleJobs"
          :key="`${item.serviceKey}:${item.job.systemName}`"
          type="button"
          class="job-row"
          @click="openJob(item)"
        >
          <div class="job-row-service">{{ serviceLabel(item.serviceKey) }}</div>
          <div class="job-row-main">
            <div class="job-row-title">
              {{ item.job.name }}
              <el-tag v-if="item.job.steps" size="small" effect="plain">{{ t('jobs.workflow.label') }}</el-tag>
            </div>
            <p>{{ item.job.description }}</p>
          </div>
          <div class="job-row-action">{{ t('common.actions.open') }}</div>
        </button>
      </div>

      <div v-if="showUnavailable && unavailableServices.length > 0" class="unavailable-list">
        <div
          v-for="service in unavailableServices"
          :key="service.key"
          class="unavailable-row"
        >
          <strong>{{ serviceLabel(service.key) }}</strong>
          <span>{{ serviceErrorText(service) }}</span>
          <el-tag type="danger" effect="plain">{{ t('common.labels.error') }}</el-tag>
        </div>
      </div>
    </section>

    <section v-else-if="activeJobsTab === 'current'" class="current-jobs-panel">
      <el-alert v-if="jobRealtimeUnavailable" type="info" :closable="false" :title="t('jobs.pollingFallback')" />
      <div class="current-jobs-toolbar current-jobs-toolbar--split">
        <div class="current-jobs-toolbar-main">
          <el-select
            v-model="selectedCurrentService"
            :placeholder="t('common.placeholders.selectService')"
            class="current-service-select"
          >
            <el-option
              v-for="service in serviceCards"
              :key="service.key"
              :disabled="!service.available"
              :label="serviceLabel(service.key)"
              :value="service.key"
            />
          </el-select>
        </div>

        <div class="current-jobs-toolbar-actions">
          <el-button plain :icon="Filter" :disabled="!selectedCurrentService" @click="currentJobFiltersOpen = true">
            {{ t('common.actions.filter') }}
          </el-button>

          <el-button type="primary" :loading="isLoadingCurrentJobs" :disabled="!selectedCurrentService" @click="loadCurrentJobs(true)">
            {{ t('common.actions.refresh') }}
          </el-button>
        </div>
      </div>

      <el-alert
        v-if="!selectedCurrentService"
        type="info"
        :closable="false"
        :title="t('jobs.selectServiceInfo')"
        show-icon
      />

      <el-table
        v-else
        v-loading="isLoadingCurrentJobs"
        :data="currentJobs"
        border
        class="current-jobs-table"
        :empty-text="t('jobs.emptyCurrent')"
        height="100%"
      >
        <el-table-column prop="status" min-width="120">
          <template #header><SortableColumnHeader :label="t('common.labels.status')" field="status" :sort-by="currentJobsSortBy" :title="t('products.multiSortHint')" @toggle="handleCurrentJobsSortToggle" /></template>
          <template #default="{ row }: { row: JobModel }">
            <el-tag :type="jobStatusTagType(row.status)" :class="jobStatusTagClass(row.status)" effect="light">
              {{ jobStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column :label="t('common.labels.job')" min-width="240">
          <template #default="{ row }: { row: JobModel }">
            <div class="current-job-title">
              <strong>{{ jobDisplayName(row) }}</strong>
              <el-button v-if="row.isWorkflow" class="workflow-link" link type="primary" @click="openWorkflow(row)">
                {{ formatWorkflowProgress(row) }}
              </el-button>
              <span v-else>{{ row.systemName }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column :label="t('common.labels.attempts')" width="100">
          <template #default="{ row }: { row: JobModel }">
            {{ row.attempts }} / {{ row.maxAttempts }}
          </template>
        </el-table-column>

        <el-table-column prop="createdAt" min-width="155">
          <template #header><SortableColumnHeader :label="t('common.labels.createdAt')" field="createdAt" :sort-by="currentJobsSortBy" :title="t('products.multiSortHint')" @toggle="handleCurrentJobsSortToggle" /></template>
          <template #default="{ row }: { row: JobModel }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>

        <el-table-column prop="updatedAt" min-width="155">
          <template #header><SortableColumnHeader :label="t('common.labels.updatedAt')" field="updatedAt" :sort-by="currentJobsSortBy" :title="t('products.multiSortHint')" @toggle="handleCurrentJobsSortToggle" /></template>
          <template #default="{ row }: { row: JobModel }">
            {{ formatDateTime(row.updatedAt) }}
          </template>
        </el-table-column>

        <el-table-column :label="t('common.labels.error')" min-width="180">
          <template #default="{ row }: { row: JobModel }">
            <span :class="row.errorMessage ? 'text-red-600' : 'text-slate-400'">
              {{ row.errorMessage || '-' }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="" width="112" align="right">
          <template #default="{ row }: { row: JobModel }">
            <div class="current-job-actions">
              <ActionIconButton
                v-if="canCancelJob(row)"
                :label="t('jobs.cancelJob')"
                :icon="Close"
                tone="danger"
                :loading="cancellingJobId === row.id"
                @click="cancelJob(row)"
              />
              <ActionIconButton
                :label="t('jobs.state')"
                :icon="View"
                :loading="loadingStateJobId === row.id"
                @click="openJobState(row)"
              />
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="selectedCurrentService" class="current-jobs-footer">
        <ZeroPagination
          v-model:page="currentJobsPage"
          v-model:size="currentJobsLimit"
          :has-next="currentJobsHasNext"
        />
      </div>
    </section>

    <section v-else class="current-jobs-panel">
      <div class="current-jobs-toolbar current-jobs-toolbar--split">
        <div class="current-jobs-toolbar-main">
          <el-select
            v-model="selectedScheduleService"
            :placeholder="t('common.placeholders.selectService')"
            class="current-service-select"
          >
            <el-option
              v-for="service in serviceCards"
              :key="service.key"
              :disabled="!service.available"
              :label="serviceLabel(service.key)"
              :value="service.key"
            />
          </el-select>
        </div>

        <div class="current-jobs-toolbar-actions">
          <el-button plain :icon="Filter" :disabled="!selectedScheduleService" @click="scheduleFiltersOpen = true">
            {{ t('common.actions.filter') }}
          </el-button>

          <el-button type="primary" :loading="isLoadingSchedules" :disabled="!selectedScheduleService" @click="loadSchedules(true)">
            {{ t('common.actions.refresh') }}
          </el-button>

          <el-button :disabled="!selectedScheduleService" @click="openCreateScheduleDrawer()">
            {{ t('jobs.createSchedule') }}
          </el-button>
        </div>
      </div>

      <el-alert
        v-if="!selectedScheduleService"
        type="info"
        :closable="false"
        :title="t('jobs.selectScheduleServiceInfo')"
        show-icon
      />

      <el-table
        v-else
        v-loading="isLoadingSchedules"
        :data="schedules"
        border
        class="current-jobs-table"
        :empty-text="t('jobs.emptySchedules')"
        height="100%"
      >
        <el-table-column prop="enabled" width="100">
          <template #header><SortableColumnHeader :label="t('jobs.enabled')" field="enabled" :sort-by="schedulesSortBy" :title="t('products.multiSortHint')" @toggle="handleSchedulesSortToggle" /></template>
          <template #default="{ row }: { row: JobScheduleModel }">
            <el-switch
              :model-value="row.enabled"
              :loading="updatingScheduleId === row.id"
              @change="(value: string | number | boolean) => toggleScheduleEnabled(row, Boolean(value))"
            />
          </template>
        </el-table-column>

        <el-table-column prop="name" min-width="170">
          <template #header><SortableColumnHeader :label="t('common.labels.name')" field="name" :sort-by="schedulesSortBy" :title="t('products.multiSortHint')" @toggle="handleSchedulesSortToggle" /></template>
          <template #default="{ row }: { row: JobScheduleModel }">
            <div class="current-job-title">
              <strong>{{ row.name }}</strong>
              <span>{{ scheduleSubtitle(row) }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="jobSystemName" min-width="180">
          <template #header><SortableColumnHeader :label="t('common.labels.job')" field="jobSystemName" :sort-by="schedulesSortBy" :title="t('products.multiSortHint')" @toggle="handleSchedulesSortToggle" /></template>
          <template #default="{ row }: { row: JobScheduleModel }">
            <div class="current-job-title">
              <strong>{{ scheduleJobDefinitionName(row.jobSystemName) }}</strong>
              <span>{{ row.jobSystemName }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="cron" min-width="145">
          <template #header>
            <div class="table-header-stack">
              <span>{{ t('jobs.cron') }}</span>
              <small>{{ t('jobs.utcTime') }}</small>
            </div>
          </template>
          <template #default="{ row }: { row: JobScheduleModel }">
            <div class="current-job-title">
              <strong>{{ row.localizedCron || row.cron }}</strong>
              <span>{{ row.cron }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="nextRunAt" min-width="145">
          <template #header><SortableColumnHeader :label="t('jobs.nextRunAt')" field="nextRunAt" :sort-by="schedulesSortBy" :title="t('products.multiSortHint')" @toggle="handleSchedulesSortToggle" /></template>
          <template #default="{ row }: { row: JobScheduleModel }">
            {{ formatDateTime(row.nextRunAt) }}
          </template>
        </el-table-column>

        <el-table-column prop="lastQueuedAt" min-width="145">
          <template #header><SortableColumnHeader :label="t('jobs.lastQueuedAt')" field="lastQueuedAt" :sort-by="schedulesSortBy" :title="t('products.multiSortHint')" @toggle="handleSchedulesSortToggle" /></template>
          <template #default="{ row }: { row: JobScheduleModel }">
            {{ formatDateTime(row.lastQueuedAt) }}
          </template>
        </el-table-column>

        <el-table-column label="" width="92" align="right">
          <template #default="{ row }: { row: JobScheduleModel }">
            <div class="schedule-row-actions">
              <ActionIconButton
                :label="t('common.actions.edit')"
                :icon="Edit"
                @click="openEditScheduleDrawer(row)"
              />
              <ActionIconButton
                :label="t('common.actions.delete')"
                :icon="Delete"
                tone="danger"
                :loading="deletingScheduleId === row.id"
                @click="deleteSchedule(row)"
              />
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="selectedScheduleService" class="current-jobs-footer current-jobs-footer--left">
        <ZeroPagination
          v-model:page="schedulesPage"
          v-model:size="schedulesLimit"
          :has-next="schedulesHasNext"
        />
      </div>
    </section>
    </div>

    <el-drawer
      v-model="currentJobFiltersOpen"
      direction="rtl"
      size="min(440px, 100vw)"
      :title="t('common.actions.filter')"
      class="jobs-filters-drawer"
    >
      <div class="drawer-content">
        <div class="drawer-body">
          <section class="drawer-section">
            <div class="drawer-section-title">{{ t('common.placeholders.statuses') }}</div>
            <label class="filter-field">
              <span>{{ t('common.labels.status') }}</span>
              <el-select
                v-model="currentJobStatuses"
                multiple
                collapse-tags
                collapse-tags-tooltip
                clearable
                :placeholder="t('common.placeholders.statuses')"
                class="w-full"
              >
                <el-option
                  v-for="status in jobStatusOptions"
                  :key="status.value"
                  :label="status.label"
                  :value="status.value"
                />
              </el-select>
            </label>
          </section>

          <section class="drawer-section">
            <div class="drawer-section-title">{{ t('common.placeholders.systemNames') }}</div>
            <label class="filter-field">
              <span>{{ t('common.labels.job') }}</span>
              <el-select
                v-model="currentJobSystemNames"
                multiple
                collapse-tags
                collapse-tags-tooltip
                clearable
                filterable
                :placeholder="t('common.placeholders.systemNames')"
                class="w-full"
              >
                <el-option
                  v-for="job in currentServiceAvailableJobs"
                  :key="job.systemName"
                  :label="job.name"
                  :value="job.systemName"
                >
                  <div class="job-option">
                    <span>{{ job.name }}</span>
                    <small>{{ job.systemName }}</small>
                  </div>
                </el-option>
              </el-select>
            </label>
          </section>
        </div>

        <div class="drawer-footer">
          <el-button @click="resetCurrentJobFilters">{{ t('common.actions.reset') }}</el-button>
          <el-button type="primary" @click="currentJobFiltersOpen = false">{{ t('common.actions.apply') }}</el-button>
        </div>
      </div>
    </el-drawer>

    <el-drawer
      v-model="scheduleFiltersOpen"
      direction="rtl"
      size="min(440px, 100vw)"
      :title="t('common.actions.filter')"
      class="jobs-filters-drawer"
    >
      <div class="drawer-content">
        <div class="drawer-body">
          <section class="drawer-section">
            <div class="drawer-section-title">{{ t('common.placeholders.systemNames') }}</div>
            <label class="filter-field">
              <span>{{ t('common.labels.job') }}</span>
              <el-select
                v-model="scheduleJobSystemNames"
                multiple
                collapse-tags
                collapse-tags-tooltip
                clearable
                filterable
                :placeholder="t('common.placeholders.systemNames')"
                class="w-full"
              >
                <el-option
                  v-for="job in scheduleServiceAvailableJobs"
                  :key="job.systemName"
                  :label="job.name"
                  :value="job.systemName"
                >
                  <div class="job-option">
                    <span>{{ job.name }}</span>
                    <small>{{ job.systemName }}</small>
                  </div>
                </el-option>
              </el-select>
            </label>
          </section>

          <section class="drawer-section">
            <div class="drawer-section-title">{{ t('jobs.nextRun') }}</div>
            <label class="filter-field">
              <span>{{ t('jobs.nextRunAt') }}</span>
              <el-date-picker
                v-model="scheduleNextRunRange"
                type="datetimerange"
                range-separator="—"
                :start-placeholder="t('jobs.from')"
                :end-placeholder="t('jobs.to')"
                format="DD.MM.YYYY HH:mm"
                value-format="YYYY-MM-DDTHH:mm:ss"
                class="w-full"
              />
            </label>
          </section>
        </div>

        <div class="drawer-footer">
          <el-button @click="resetScheduleFilters">{{ t('common.actions.reset') }}</el-button>
          <el-button type="primary" @click="scheduleFiltersOpen = false">{{ t('common.actions.apply') }}</el-button>
        </div>
      </div>
    </el-drawer>

    <el-drawer
      v-model="drawerOpen" :before-close="draftGuard0.beforeClose"
      direction="rtl"
      size="520px"
      :with-header="false"
      class="job-drawer"
    >
      <div v-if="selectedJob" class="job-drawer-content">
        <header class="job-drawer-header">
          <div>
            <span>{{ serviceLabel(selectedJob.serviceKey) }}</span>
            <h2>{{ drawerTitle }}</h2>
          </div>
          <el-button text @click="draftGuard0.requestClose">{{ t('common.actions.close') }}</el-button>
        </header>

        <div class="job-drawer-body">
          <p class="job-description">{{ selectedJob.job.description }}</p>
          <details v-if="selectedJob.job.steps?.length" class="workflow-definition">
            <summary>{{ t('jobs.workflow.plannedSteps', { count: selectedJob.job.steps.length }) }}</summary>
            <JobStepList :steps="selectedJob.job.steps" />
          </details>

          <el-form
            v-if="drawerMode !== 'run'"
            label-position="top"
            class="job-form schedule-form"
            @submit.prevent
          >
            <el-form-item :label="t('common.labels.job')" required>
              <el-select
                v-model="scheduleForm.jobSystemName"
                filterable
                class="w-full"
                :disabled="drawerMode === 'schedule-edit'"
                :placeholder="t('jobs.selectJobForSchedule')"
                @change="onScheduleJobChanged"
              >
                <el-option
                  v-for="job in scheduleServiceAvailableJobs"
                  :key="job.systemName"
                  :label="job.name"
                  :value="job.systemName"
                >
                  <div class="job-option">
                    <span>{{ job.name }}</span>
                    <small>{{ job.systemName }}</small>
                  </div>
                </el-option>
              </el-select>
            </el-form-item>

            <el-form-item :label="t('common.labels.name')" required>
              <el-input v-model="scheduleForm.name" maxlength="64" show-word-limit />
            </el-form-item>

            <el-form-item :label="t('common.labels.description')">
              <el-input
                v-model="scheduleForm.description"
                type="textarea"
                maxlength="255"
                show-word-limit
                :rows="3"
              />
            </el-form-item>

            <el-form-item :label="t('jobs.cron')" required>
              <div class="cron-builder">
                <el-segmented v-model="cronBuilder.mode" :options="cronModeOptions" class="cron-mode-tabs" />

                <div v-if="cronBuilder.mode === 'daily'" class="cron-builder-row">
                  <span>{{ t('jobs.cronBuilder.everyDay') }}</span>
                  <div class="cron-time-control">
                    <el-time-picker
                      v-model="cronBuilder.time"
                      format="HH:mm"
                      value-format="HH:mm"
                      :placeholder="t('jobs.cronBuilder.time')"
                    />
                    <el-tag effect="plain" size="small">{{ localTimeZoneLabel }}</el-tag>
                  </div>
                </div>

                <div v-else-if="cronBuilder.mode === 'weekly'" class="cron-builder-stack">
                  <div class="cron-builder-row">
                    <span>{{ t('jobs.cronBuilder.everyWeek') }}</span>
                    <div class="cron-time-control">
                      <el-time-picker
                        v-model="cronBuilder.time"
                        format="HH:mm"
                        value-format="HH:mm"
                        :placeholder="t('jobs.cronBuilder.time')"
                      />
                      <el-tag effect="plain" size="small">{{ localTimeZoneLabel }}</el-tag>
                    </div>
                  </div>
                  <el-checkbox-group v-model="cronBuilder.weekDays" class="cron-weekdays">
                    <el-checkbox-button
                      v-for="day in weekDayOptions"
                      :key="day.value"
                      :value="day.value"
                    >
                      {{ day.label }}
                    </el-checkbox-button>
                  </el-checkbox-group>
                </div>

                <div v-else-if="cronBuilder.mode === 'monthly'" class="cron-builder-row">
                  <span>{{ t('jobs.cronBuilder.everyMonth') }}</span>
                  <el-input-number v-model="cronBuilder.monthDay" :min="1" :max="31" controls-position="right" />
                  <span>{{ t('jobs.cronBuilder.dayAt') }}</span>
                  <div class="cron-time-control">
                    <el-time-picker
                      v-model="cronBuilder.time"
                      format="HH:mm"
                      value-format="HH:mm"
                      :placeholder="t('jobs.cronBuilder.time')"
                    />
                    <el-tag effect="plain" size="small">{{ localTimeZoneLabel }}</el-tag>
                  </div>
                </div>

                <div v-else-if="cronBuilder.mode === 'intervalMinutes'" class="cron-builder-row">
                  <span>{{ t('jobs.cronBuilder.every') }}</span>
                  <el-input-number v-model="cronBuilder.intervalMinutes" :min="1" :max="59" controls-position="right" />
                  <span>{{ t('jobs.cronBuilder.minutes') }}</span>
                </div>

                <div v-else-if="cronBuilder.mode === 'intervalHours'" class="cron-builder-row">
                  <span>{{ t('jobs.cronBuilder.every') }}</span>
                  <el-input-number v-model="cronBuilder.intervalHours" :min="1" :max="23" controls-position="right" />
                  <span>{{ t('jobs.cronBuilder.hours') }}</span>
                </div>

                <el-input
                  v-else
                  v-model="scheduleForm.cron"
                  placeholder="0 9 * * *"
                />

                <div class="cron-preview">
                  <span>{{ t('jobs.cronBuilder.preview') }}</span>
                  <strong>{{ cronPreview }}</strong>
                  <code v-if="cronBuilder.mode === 'advanced'">{{ scheduleForm.cron || '0 9 * * *' }}</code>
                </div>
              </div>
            </el-form-item>

            <div class="schedule-options-row">
              <el-form-item :label="t('jobs.maxAttempts')" class="schedule-option-attempts">
                <el-input-number v-model="scheduleForm.maxAttempts" :min="1" :max="20" controls-position="right" />
              </el-form-item>

              <div class="schedule-enabled-control">
                <span>{{ t('jobs.scheduleStatus') }}</span>
                <div>
                  <el-switch v-model="scheduleForm.enabled" size="small" />
                  <strong>{{ scheduleForm.enabled ? t('jobs.enabledState') : t('jobs.disabledState') }}</strong>
                </div>
              </div>
            </div>
          </el-form>

          <el-alert
            v-if="schemaError"
            type="error"
            :closable="false"
            :title="schemaError"
            show-icon
          />

          <el-form
            v-else
            label-position="top"
            class="job-form"
            @submit.prevent
          >
            <div v-if="drawerMode !== 'run'" class="input-state-heading">
              <span>{{ t('jobs.initialState') }}</span>
              <p>{{ t('jobs.initialStateDescription') }}</p>
            </div>

            <DynamicSchemaForm
              :fields="schemaFields"
              :model-value="inputState"
              :empty-text="t('jobs.noInput')"
              :upload-files="uploads"
              :upload-loading="isLoadingUploads"
              :uploading-field="uploadingField"
              :uploads-has-more="uploadsHasMore"
              :is-supported-selector="isSupportedEntitySelector"
              :is-selector-loading="isEntityLoading"
              :selector-options="entityOptions"
              :selector-option-value="entityOptionValue"
              :selector-option-label="entityOptionLabel"
              :search-selector-options="searchEntityOptions"
              :load-selector-options-on-open="loadEntityOptionsOnOpen"
              :load-more-selector-options="loadMoreEntityOptions"
              @update-field="setInputStateField"
              @upload-file="uploadSelectedFile"
              @upload-visible-change="loadUploadsOnOpen"
              @refresh-uploads="loadUploads(true)"
              @load-more-uploads="loadUploads(false)"
            />

            <el-form-item v-if="drawerMode === 'run'" :label="t('jobs.maxAttempts')">
              <el-input-number v-model="maxAttempts" :min="1" :max="20" controls-position="right" />
            </el-form-item>
          </el-form>

            <section v-if="csvSchemaFields.length > 0" class="csv-schema-panel">
              <div class="csv-schema-header">
                <div>
                  <h3>{{ t('jobs.csvSchema.title') }}</h3>
                  <p>{{ t('jobs.csvSchema.description') }}</p>
                </div>
                <el-tag effect="light" round>{{ t('jobs.csvSchema.columns', { count: csvSchemaFields.length }) }}</el-tag>
              </div>
              <div class="csv-schema-table">
                <div class="csv-schema-row csv-schema-row--head">
                  <span>{{ t('jobs.csvSchema.column') }}</span>
                  <span>{{ t('jobs.csvSchema.headers') }}</span>
                  <span>{{ t('jobs.csvSchema.type') }}</span>
                  <span>{{ t('jobs.csvSchema.required') }}</span>
                </div>
                <div
                  v-for="column in csvSchemaFields"
                  :key="column.propertyName"
                  class="csv-schema-row"
                >
                  <span>
                    <strong>{{ csvColumnLabel(column) }}</strong>
                    <small v-if="column.description">{{ column.description }}</small>
                  </span>
                  <span class="csv-schema-aliases">
                    <code v-for="name in column.names" :key="name">{{ name }}</code>
                  </span>
                  <span>{{ column.type }}</span>
                  <span>
                    <el-tag :type="column.required ? 'danger' : 'info'" effect="light" round>
                      {{ column.required ? t('jobs.csvSchema.yes') : t('jobs.csvSchema.no') }}
                    </el-tag>
                  </span>
                </div>
              </div>
            </section>
        </div>

        <footer class="job-drawer-footer">
          <el-button @click="draftGuard0.requestClose">{{ t('common.actions.cancel') }}</el-button>
          <el-button
            type="primary"
            :loading="drawerMode === 'run' ? isCreatingJob : isSavingSchedule"
            :disabled="Boolean(schemaError)"
            @click="submitDrawer"
          >
            {{ drawerSubmitLabel }}
          </el-button>
        </footer>
      </div>
    </el-drawer>

    <el-drawer
      v-model="workflowOpen"
      append-to-body
      size="min(580px, 100vw)"
      :title="t('jobs.workflow.title')"
    >
      <div v-if="activeWorkflow" class="workflow-detail">
        <el-button v-if="workflowPath.length > 1" class="workflow-link" :icon="ArrowLeft" link @click="workflowPath.pop()">
          {{ t('common.actions.back') }}
        </el-button>
        <div class="workflow-detail-header">
          <div>
            <h2>{{ jobDisplayName(workflowData?.job ?? activeWorkflow) }}</h2>
            <span>{{ formatWorkflowProgress(workflowData?.job ?? activeWorkflow) }}</span>
          </div>
          <el-tag :type="jobStatusTagType((workflowData?.job ?? activeWorkflow).status)" effect="light">
            {{ jobStatusLabel((workflowData?.job ?? activeWorkflow).status) }}
          </el-tag>
        </div>
        <el-alert v-if="workflowLoadError" type="error" :closable="false" :title="workflowLoadError" />
        <el-button v-if="workflowLoadError" class="workflow-link" link type="primary" :loading="workflowLoading" @click="loadWorkflow()">
          {{ t('common.loadError.retry') }}
        </el-button>
        <el-skeleton v-if="workflowLoading && !workflowData" :rows="4" animated />
        <JobStepList v-else-if="workflowSteps.length" :steps="workflowSteps">
          <template #default="{ run }">
            <div class="workflow-step-actions">
              <span>{{ t('jobs.workflow.attempts', { current: run.attempts, max: run.maxAttempts }) }}</span>
              <el-tag :type="jobStatusTagType(run.status)" size="small" effect="light">{{ jobStatusLabel(run.status) }}</el-tag>
              <ActionIconButton v-if="run.isWorkflow" :label="t('jobs.workflow.title')" :icon="Share" @click="openWorkflow(run, true)" />
              <ActionIconButton :label="t('jobs.state')" :icon="View" :loading="loadingStateJobId === run.id" @click="openJobState(run)" />
            </div>
          </template>
        </JobStepList>
        <el-empty v-else-if="workflowData" :description="t('jobs.workflow.empty')" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="stateDialogOpen"
      :title="t('jobs.stateTitle')"
      width="min(900px, 94vw)"
      destroy-on-close
      append-to-body
    >
      <div v-if="selectedStateJob" class="state-dialog-meta">
        <div>
          <span>{{ t('common.labels.job') }}</span>
          <strong>{{ jobDisplayName(selectedStateJob) }}</strong>
          <small>{{ selectedStateJob.systemName }}</small>
        </div>
        <el-tag :type="jobStatusTagType(selectedStateJob.status)" :class="jobStatusTagClass(selectedStateJob.status)" effect="light">
          {{ jobStatusLabel(selectedStateJob.status) }}
        </el-tag>
      </div>

      <el-skeleton v-if="isLoadingJobState" :rows="8" animated />
      <template v-else><pre class="state-preview">{{ formattedJobState }}</pre><template v-if="jobOutput !== null"><h3>{{ t('jobs.output') }}</h3><pre class="state-preview">{{ jobOutput }}</pre></template></template>

      <template #footer>
        <el-button @click="stateDialogOpen = false">{{ t('common.actions.close') }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { useDialogGuard } from '@/composables/useDialogGuard'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useDebounceFn } from '@vueuse/core'
import { ElMessage, ElMessageBox, ElNotification } from 'element-plus'
import { ArrowLeft, Close, Delete, Edit, Filter, Share, View } from '@element-plus/icons-vue'
import ActionIconButton from '@/components/common/ActionIconButton.vue'
import SortableColumnHeader from '@/components/common/SortableColumnHeader.vue'
import ZeroPagination from '@/components/common/ZeroPagination.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import JobStepList from '@/components/jobs/JobStepList.vue'
import DynamicSchemaForm, {
  type DynamicSchemaField,
  type FieldValue,
} from '@/components/schema/DynamicSchemaForm.vue'
import {
  cancelServiceJob,
  createServiceJobSchedule,
  createServiceJob,
  deleteServiceJobSchedule,
  getGatewayJobs,
  getServiceJobSchedules,
  getServiceJobs,
  getServiceJobState,
  getServiceJobWorkflow,
  getServiceNamedObjects,
  patchField,
  updateServiceJobSchedule,
  type JobDefinitionModel,
  type JobCsvSchemaField,
  type JobInitStateSchema,
  type JobModel,
  type JobScheduleModel,
  type JobSchemaField,
  type JobStatus,
  type JobWorkflowModel,
  type JobsServiceModel,
  type NamedObjectModel,
  type ServiceJobDefinition,
} from '@/services/api/jobs.ts'
import { getUploads, uploadFile, type UploadFileModel } from '@/services/api/uploads.ts'
import { getCurrencies } from '@/services/api/currencies.ts'
import type { CurrencyModel } from '@/models/currencyModel.ts'
import { searchProducts } from '@/services/api/search.ts'
import type { ProductSearchModel } from '@/models/productSearchModel.ts'
import type { StorageModel } from '@/models/storageModel.ts'
import { usePermissions } from '@/composables/usePermissions.ts'
import { toSortExpressions, useMultiSort } from '@/composables/useMultiSort.ts'
import { useStorageEntityOptions } from '@/composables/useStorageEntityOptions.ts'
import { useI18n } from '@/i18n'
import { startJobUpdates, type JobStatusUpdatedEvent, type JobUpdatesConnection } from '@/services/realtime/jobUpdates'
import {
  formatStructuredSchemaValue,
  isStructuredSchemaField,
  toSchemaUiFields,
} from '@/models/schemaModel.ts'
import { toUtcDateTimeString } from '@/utils/dateTime.ts'
import { parseSchemaInputValue } from '@/utils/schemaInputs'
import { parseProductEventParts } from '@/models/productEventParts.ts'

interface ServiceCard {
  key: string
  available: boolean
  statusCode: number | null
  jobsCount: number
  error: string | null
}

interface EnumSelectorOption {
  value: string
  label: string
}

type EntitySelectorOption = CurrencyModel | ProductSearchModel | StorageModel | EnumSelectorOption | NamedObjectModel
type CronBuilderMode = 'daily' | 'weekly' | 'monthly' | 'intervalMinutes' | 'intervalHours' | 'advanced'

const isLoadingJobs = ref(false)
const isCreatingJob = ref(false)
const isSavingSchedule = ref(false)
const isLoadingCurrentJobs = ref(false)
const isLoadingSchedules = ref(false)
const isLoadingJobState = ref(false)
const isLoadingUploads = ref(false)
const isLoadingCurrencies = ref(false)
const isLoadingProducts = ref(false)
const uploadingField = ref<string | null>(null)
const uploadsCursor = ref<string | null>(null)
const uploadsHasMore = ref(false)
const drawerOpen = ref(false)
const stateDialogOpen = ref(false)
const currentJobFiltersOpen = ref(false)
const scheduleFiltersOpen = ref(false)
const activeJobsTab = ref<'available' | 'current' | 'schedules'>('available')
const drawerMode = ref<'run' | 'schedule-create' | 'schedule-edit'>('run')
const searchQuery = ref('')
const selectedService = ref<string | null>(null)
const selectedCurrentService = ref<string | null>(null)
const selectedScheduleService = ref<string | null>(null)
const currentJobStatuses = ref<JobStatus[]>([])
const currentJobSystemNames = ref<string[]>([])
const scheduleJobSystemNames = ref<string[]>([])
const scheduleNextRunRange = ref<string[] | null>([])
const { sortBy: currentJobsSortBy, toggleSort: toggleCurrentJobsSort } = useMultiSort(['-createdAt'])
const { sortBy: schedulesSortBy, toggleSort: toggleSchedulesSort } = useMultiSort(['-id'])
const currentJobsPage = ref(0)
const currentJobsLimit = ref(20)
const currentJobsHasNext = ref(false)
const schedulesPage = ref(0)
const schedulesLimit = ref(20)
const schedulesHasNext = ref(false)
const showUnavailable = ref(true)
const selectedJob = ref<ServiceJobDefinition | null>(null)
const selectedSchedule = ref<JobScheduleModel | null>(null)
const schemaError = ref<string | null>(null)
const schemaFields = ref<JobSchemaField[]>([])
const csvSchemaFields = ref<JobCsvSchemaField[]>([])
const maxAttempts = ref(3)
const scheduleForm = reactive({
  jobSystemName: '',
  name: '',
  description: '',
  cron: '',
  enabled: true,
  maxAttempts: 3,
})
const cronBuilder = reactive<{
  mode: CronBuilderMode
  time: string
  weekDays: number[]
  monthDay: number
  intervalMinutes: number
  intervalHours: number
}>({
  mode: 'daily',
  time: '09:00',
  weekDays: [1],
  monthDay: 1,
  intervalMinutes: 5,
  intervalHours: 1,
})
const services = ref<Record<string, JobsServiceModel>>({})
const currentJobs = ref<JobModel[]>([])
const schedules = ref<JobScheduleModel[]>([])
const selectedStateJob = ref<JobModel | null>(null)
const workflowOpen = ref(false)
const workflowPath = ref<JobModel[]>([])
const activeWorkflow = computed(() => workflowPath.value[workflowPath.value.length - 1])
const workflowData = ref<JobWorkflowModel>()
const workflowLoading = ref(false)
const workflowLoadError = ref('')
const workflowSteps = computed(() => (workflowData.value?.steps ?? []).map(run => ({
  key: run.stepKey ?? run.id,
  name: jobDisplayName(run),
  dependsOn: run.dependsOn,
  run,
})))
const jobState = ref('')
const jobOutput = ref<string | null>(null)
const loadingStateJobId = ref<string | null>(null)
const cancellingJobId = ref<string | null>(null)
const updatingScheduleId = ref<string | null>(null)
const deletingScheduleId = ref<string | null>(null)
const uploads = ref<UploadFileModel[]>([])
const currencies = ref<CurrencyModel[]>([])
const products = ref<ProductSearchModel[]>([])
const productsQuery = ref('')
const productsPage = ref(0)
const productsLimit = ref(50)
const productsHasNext = ref(true)
const namedObjects = ref<Record<string, NamedObjectModel[]>>({})
const inputState = reactive<Record<string, string | number | boolean | null>>({})
const loadingNamedObjectGroups = ref<Set<string>>(new Set())
let jobUpdatesConnection: JobUpdatesConnection | null = null
let jobConnectionVersion = 0
let currentJobsRequestVersion = 0, schedulesRequestVersion = 0, stateRequestVersion = 0
let workflowRequestVersion = 0
let jobEventRevision = 0
let workflowEventRevision = 0
const workflowEvents = new Map<string, JobModel>()
const refreshWorkflowSteps = useDebounceFn(() => {
  if (workflowOpen.value) void loadWorkflow(true)
}, 250)
const jobRealtimeUnavailable = ref(true)
let jobPollTimer: ReturnType<typeof setInterval> | undefined
let jobUpdatesKey: string | null = null
const { locale, t } = useI18n()
const { hasPermission } = usePermissions()
const {
  storages,
  isStoragesLoading,
  loadStoragesIfNeeded,
  searchStorages,
  loadMoreStorages,
} = useStorageEntityOptions({
  onError: (error) => ElMessage.error(error instanceof Error ? error.message : t('jobs.loadError')),
})
const canCancelJobs = computed(() => hasPermission('JOBS_CREATE'))

const jobStatusOptions = computed<Array<{ label: string; value: JobStatus }>>(() => [
  { label: t('jobs.statuses.Pending'), value: 'Pending' },
  { label: t('jobs.statuses.Locked'), value: 'Locked' },
  { label: t('jobs.statuses.Processing'), value: 'Processing' },
  { label: t('jobs.statuses.Waiting'), value: 'Waiting' },
  { label: t('jobs.statuses.Blocked'), value: 'Blocked' },
  { label: t('jobs.statuses.Failed'), value: 'Failed' },
  { label: t('jobs.statuses.Succeeded'), value: 'Succeeded' },
  { label: t('jobs.statuses.CancellationRequested'), value: 'CancellationRequested' },
  { label: t('jobs.statuses.Cancelled'), value: 'Cancelled' },
])

const cronModeOptions = computed(() => [
  { label: t('jobs.cronBuilder.daily'), value: 'daily' },
  { label: t('jobs.cronBuilder.weekly'), value: 'weekly' },
  { label: t('jobs.cronBuilder.monthly'), value: 'monthly' },
  { label: t('jobs.cronBuilder.minutesMode'), value: 'intervalMinutes' },
  { label: t('jobs.cronBuilder.hoursMode'), value: 'intervalHours' },
  { label: t('jobs.cronBuilder.advanced'), value: 'advanced' },
])

const weekDayOptions = computed(() => [
  { label: t('jobs.weekdays.mon'), value: 1 },
  { label: t('jobs.weekdays.tue'), value: 2 },
  { label: t('jobs.weekdays.wed'), value: 3 },
  { label: t('jobs.weekdays.thu'), value: 4 },
  { label: t('jobs.weekdays.fri'), value: 5 },
  { label: t('jobs.weekdays.sat'), value: 6 },
  { label: t('jobs.weekdays.sun'), value: 0 },
])

const localTimeZoneLabel = computed(() => {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (timeZone) return timeZone

  const offsetMinutes = -new Date().getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const absolute = Math.abs(offsetMinutes)
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0')
  const minutes = String(absolute % 60).padStart(2, '0')
  return `UTC${sign}${hours}:${minutes}`
})

const cronPreview = computed(() => {
  if (cronBuilder.mode === 'daily') {
    return t('jobs.cronBuilder.previewDaily', { time: cronBuilder.time })
  }
  if (cronBuilder.mode === 'weekly') {
    const days = cronBuilder.weekDays
      .map((value) => weekDayOptions.value.find((day) => day.value === value)?.label)
      .filter(Boolean)
      .join(', ')
    return t('jobs.cronBuilder.previewWeekly', { days: days || t('jobs.cronBuilder.noDays'), time: cronBuilder.time })
  }
  if (cronBuilder.mode === 'monthly') {
    return t('jobs.cronBuilder.previewMonthly', { day: cronBuilder.monthDay, time: cronBuilder.time })
  }
  if (cronBuilder.mode === 'intervalMinutes') {
    return t('jobs.cronBuilder.previewMinutes', { count: cronBuilder.intervalMinutes })
  }
  if (cronBuilder.mode === 'intervalHours') {
    return t('jobs.cronBuilder.previewHours', { count: cronBuilder.intervalHours })
  }
  return scheduleForm.cron.trim() || t('jobs.cronBuilder.manualExpression')
})

const serviceCards = computed<ServiceCard[]>(() => Object.entries(services.value).map(([key, service]) => ({
  key,
  available: service.available,
  statusCode: service.statusCode,
  jobsCount: service.jobs.length,
  error: service.error,
})))

const unavailableServices = computed(() => serviceCards.value.filter((service) => !service.available))

const currentServiceAvailableJobs = computed<JobDefinitionModel[]>(() => {
  if (!selectedCurrentService.value) return []
  return services.value[selectedCurrentService.value]?.jobs ?? []
})

const scheduleServiceAvailableJobs = computed<JobDefinitionModel[]>(() => {
  if (!selectedScheduleService.value) return []
  return services.value[selectedScheduleService.value]?.jobs ?? []
})

const formattedJobState = computed(() => {
  if (!jobState.value) return t('jobs.emptyState')

  try {
    return JSON.stringify(JSON.parse(jobState.value), null, 2)
  } catch {
    return jobState.value
  }
})

const allJobs = computed<ServiceJobDefinition[]>(() => Object.entries(services.value)
  .flatMap(([serviceKey, service]) => service.jobs.map((job) => ({
    serviceKey,
    service,
    job,
  }))))

const visibleJobs = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()

  return allJobs.value.filter((item) => {
    if (!item.service.available) return false
    if (selectedService.value && item.serviceKey !== selectedService.value) return false
    if (!query) return true

    return [
      item.job.name,
      item.job.description,
      item.job.systemName,
      serviceLabel(item.serviceKey),
    ].some((value) => value.toLowerCase().includes(query))
  })
})

const drawerTitle = computed(() => {
  if (!selectedJob.value) return ''
  if (drawerMode.value === 'schedule-create') return t('jobs.createSchedule')
  if (drawerMode.value === 'schedule-edit') return t('jobs.editSchedule')
  return selectedJob.value.job.name
})

const drawerSubmitLabel = computed(() => {
  if (drawerMode.value === 'schedule-create') return t('jobs.createSchedule')
  if (drawerMode.value === 'schedule-edit') return t('common.actions.save')
  return t('jobs.run')
})

onMounted(async () => {
  jobPollTimer = setInterval(() => {
    if (activeJobsTab.value !== 'current' || !jobRealtimeUnavailable.value || !hasPermission('JOBS_GET') || document.visibilityState !== 'visible') return
    if (!isLoadingCurrentJobs.value) void loadCurrentJobs()
    if (workflowOpen.value) void loadWorkflow(true)
  }, 10000)
  await loadJobs()
})

onBeforeUnmount(async () => {
  ++currentJobsRequestVersion; ++schedulesRequestVersion; ++stateRequestVersion
  ++workflowRequestVersion
  workflowOpen.value = false
  clearInterval(jobPollTimer)
  await stopJobUpdatesConnection()
})

watch([workflowOpen, () => activeWorkflow.value?.id], ([isOpen]) => {
  ++workflowRequestVersion
  workflowEvents.clear()
  workflowData.value = undefined
  workflowLoadError.value = ''
  workflowLoading.value = false
  if (isOpen) void loadWorkflow()
  else workflowPath.value = []
})

watch(activeJobsTab, async (tab) => {
  if (tab === 'current') {
    ensureCurrentServiceSelected()
    await syncJobUpdatesConnection()
    await loadCurrentJobs(true)
  } else if (tab === 'schedules') {
    ensureScheduleServiceSelected()
    await stopJobUpdatesConnection()
    await loadSchedules(true)
  } else {
    await stopJobUpdatesConnection()
  }
})

watch(selectedCurrentService, async () => {
  currentJobSystemNames.value = []
  if (activeJobsTab.value === 'current') {
    await syncJobUpdatesConnection()
    await loadCurrentJobs(true)
  }
})

watch(selectedScheduleService, async () => {
  scheduleJobSystemNames.value = []
  if (activeJobsTab.value === 'schedules') {
    await loadSchedules(true)
  }
})

watch([currentJobStatuses, currentJobSystemNames, currentJobsSortBy], async () => {
  if (activeJobsTab.value === 'current') {
    await loadCurrentJobs(true)
  }
}, { deep: true })

watch([scheduleJobSystemNames, scheduleNextRunRange, schedulesSortBy], async () => {
  if (activeJobsTab.value === 'schedules') {
    await loadSchedules(true)
  }
}, { deep: true })

watch(currentJobsPage, async () => {
  if (activeJobsTab.value === 'current') {
    await loadCurrentJobs(false)
  }
})

watch(schedulesPage, async () => {
  if (activeJobsTab.value === 'schedules') {
    await loadSchedules(false)
  }
})

watch(currentJobsLimit, async () => {
  if (activeJobsTab.value === 'current') {
    await loadCurrentJobs(true)
  }
})

watch(schedulesLimit, async () => {
  if (activeJobsTab.value === 'schedules') {
    await loadSchedules(true)
  }
})

watch(cronBuilder, () => {
  syncCronFromBuilder()
}, { deep: true })

async function loadJobs() {
  isLoadingJobs.value = true
  try {
    const response = await getGatewayJobs()
    const previousCurrentService = selectedCurrentService.value
    const previousScheduleService = selectedScheduleService.value
    services.value = response.services
    ensureCurrentServiceSelected()
    ensureScheduleServiceSelected()
    if (activeJobsTab.value === 'current' && previousCurrentService === selectedCurrentService.value) {
      await syncJobUpdatesConnection()
      await loadCurrentJobs(true)
    }
    if (activeJobsTab.value === 'schedules' && previousScheduleService === selectedScheduleService.value) {
      await loadSchedules(true)
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.loadError'))
  } finally {
    isLoadingJobs.value = false
  }
}

async function loadCurrentJobs(resetPage = false) {
  if (!selectedCurrentService.value) return

  if (resetPage && currentJobsPage.value !== 0) {
    currentJobsPage.value = 0
    return
  }

  const request = ++currentJobsRequestVersion
  const summariesBeforeRequest = new Map(currentJobs.value.map(job => [job.id, job.stepsSummary]))
  isLoadingCurrentJobs.value = true
  try {
    const response = await getServiceJobs(selectedCurrentService.value, {
      page: currentJobsPage.value,
      size: currentJobsLimit.value,
      statuses: currentJobStatuses.value,
      systemNames: currentJobSystemNames.value,
      sortBy: toSortExpressions(currentJobsSortBy.value),
      workflowsAvailable: services.value[selectedCurrentService.value]?.workflowsAvailable,
    })
    if (request !== currentJobsRequestVersion) return
    const latest = new Map(currentJobs.value.map(job => [job.id, job]))
    currentJobs.value = response.jobs.map(job => {
      const existing = latest.get(job.id)
      if (!existing) return job
      if (Date.parse(existing.updatedAt) > Date.parse(job.updatedAt)) return existing
      if (existing.stepsSummary !== summariesBeforeRequest.get(job.id)) {
        return { ...job, stepsSummary: existing.stepsSummary }
      }
      return job
    })
    currentJobsHasNext.value = response.jobs.length === currentJobsLimit.value
  } catch (error) {
    if (request !== currentJobsRequestVersion) return
    currentJobs.value = []
    currentJobsHasNext.value = false
    ElMessage.error(error instanceof Error ? error.message : t('jobs.loadCurrentError'))
  } finally {
    if (request === currentJobsRequestVersion) isLoadingCurrentJobs.value = false
  }
}

async function loadSchedules(resetPage = false) {
  if (!selectedScheduleService.value) return

  if (resetPage && schedulesPage.value !== 0) {
    schedulesPage.value = 0
    return
  }

  const request = ++schedulesRequestVersion
  isLoadingSchedules.value = true
  try {
    const response = await getServiceJobSchedules(selectedScheduleService.value, {
      page: schedulesPage.value,
      size: schedulesLimit.value,
      systemNames: scheduleJobSystemNames.value,
      nextRunFrom: scheduleNextRunRange.value?.[0]
        ? toUtcDateTimeString(scheduleNextRunRange.value[0])
        : null,
      nextRunTo: scheduleNextRunRange.value?.[1]
        ? toUtcDateTimeString(scheduleNextRunRange.value[1])
        : null,
      sortBy: toSortExpressions(schedulesSortBy.value),
    })
    if (request !== schedulesRequestVersion) return
    schedules.value = response.schedules
    schedulesHasNext.value = response.schedules.length === schedulesLimit.value
  } catch (error) {
    if (request !== schedulesRequestVersion) return
    schedules.value = []
    schedulesHasNext.value = false
    ElMessage.error(error instanceof Error ? error.message : t('jobs.loadSchedulesError'))
  } finally {
    if (request === schedulesRequestVersion) isLoadingSchedules.value = false
  }
}

async function loadUploads(reset = true) {
  isLoadingUploads.value = true
  try {
    const response = await getUploads({
      cursor: reset ? null : uploadsCursor.value,
      size: 1000,
    })
    uploads.value = reset ? response.files : [...uploads.value, ...response.files]
    uploadsCursor.value = response.nextCursor
    uploadsHasMore.value = response.hasMore
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.loadUploadsError'))
  } finally {
    isLoadingUploads.value = false
  }
}

async function loadUploadsOnOpen(isOpen: boolean) {
  if (isOpen && uploads.value.length === 0) {
    await loadUploads(true)
  }
}

async function loadCurrenciesIfNeeded() {
  if (currencies.value.length > 0 || isLoadingCurrencies.value) return

  isLoadingCurrencies.value = true
  try {
    const response = await getCurrencies()
    currencies.value = response.currencies
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.loadError'))
  } finally {
    isLoadingCurrencies.value = false
  }
}

async function loadProducts(query = '', reset = true) {
  if (isLoadingProducts.value) return
  if (reset) {
    productsQuery.value = query
    productsPage.value = 0
    productsHasNext.value = true
    products.value = []
  }
  if (!productsHasNext.value) return

  isLoadingProducts.value = true
  try {
    const response = await searchProducts({
      query: productsQuery.value.trim() || undefined,
      page: productsPage.value,
      size: productsLimit.value,
      sortBy: ['id_asc'],
    })
    const existingIds = new Set(products.value.map((product) => product.id))
    products.value.push(...response.products.filter((product) => !existingIds.has(product.id)))
    productsHasNext.value = response.products.length === productsLimit.value
    productsPage.value += 1
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.loadError'))
  } finally {
    isLoadingProducts.value = false
  }
}

async function loadProductsIfNeeded() {
  if (products.value.length > 0 || isLoadingProducts.value) return
  await loadProducts()
}

function namedObjectsCacheKey(serviceKey: string, groupName: string) {
  return `${serviceKey}:${groupName}`
}

async function loadNamedObjects(groupName: string) {
  const serviceKey = selectedJob.value?.serviceKey
  if (!serviceKey) return

  const key = namedObjectsCacheKey(serviceKey, groupName)
  if (namedObjects.value[key]?.length || loadingNamedObjectGroups.value.has(key)) return

  loadingNamedObjectGroups.value = new Set([...loadingNamedObjectGroups.value, key])
  try {
    const response = await getServiceNamedObjects(serviceKey, groupName)
    namedObjects.value = {
      ...namedObjects.value,
      [key]: response.namedObjects,
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.loadError'))
  } finally {
    const next = new Set(loadingNamedObjectGroups.value)
    next.delete(key)
    loadingNamedObjectGroups.value = next
  }
}

async function loadEntityOptionsOnOpen(field: JobSchemaField, isOpen: boolean) {
  if (!isOpen) return
  await loadEntityOptions(field)
}

async function loadEntityOptions(field: JobSchemaField) {
  if (field.dependsOnEntity === 'Currency') {
    await loadCurrenciesIfNeeded()
    return
  }

  if (field.dependsOnEntity === 'Product') {
    await loadProductsIfNeeded()
    return
  }

  if (field.dependsOnEntity === 'Storage') {
    await loadStoragesIfNeeded()
    return
  }

  if (field.control === 'NamedObjectSelector' && field.dependsOnEntity) {
    await loadNamedObjects(field.dependsOnEntity)
  }
}

function searchEntityOptions(field: JobSchemaField, query: string) {
  if (field.dependsOnEntity === 'Product') {
    void loadProducts(query, true)
  } else if (field.dependsOnEntity === 'Storage') {
    searchStorages(query)
  }
}

async function loadMoreEntityOptions(field: JobSchemaField) {
  if (field.dependsOnEntity === 'Product') {
    await loadProducts(productsQuery.value, false)
  } else if (field.dependsOnEntity === 'Storage') {
    await loadMoreStorages()
  }
}

async function loadSchemaEntities() {
  await Promise.all(schemaFields.value
    .filter((field) => (
      field.control === 'EntitySelector'
      || field.control === 'EnumSelector'
      || field.control === 'NamedObjectSelector'
    ) && isSupportedEntitySelector(field))
    .map((field) => loadEntityOptions(field)))
}

function openJob(item: ServiceJobDefinition) {
  selectedJob.value = item
  selectedSchedule.value = null
  drawerMode.value = 'run'
  maxAttempts.value = 3
  resetInputState()
  parseSchema(item.job.initStateSchema)
  void loadSchemaEntities()
  drawerOpen.value = true
}

function serviceJobDefinition(serviceKey: string, systemName: string): ServiceJobDefinition | null {
  const service = services.value[serviceKey]
  const job = service?.jobs.find((item) => item.systemName === systemName)
  if (!service || !job) return null

  return {
    serviceKey,
    service,
    job,
  }
}

function resetScheduleForm() {
  scheduleForm.jobSystemName = ''
  scheduleForm.name = ''
  scheduleForm.description = ''
  setCronBuilderFromExpression('0 9 * * *')
  scheduleForm.enabled = true
  scheduleForm.maxAttempts = 3
}

function openCreateScheduleDrawer(systemName?: string) {
  if (!selectedScheduleService.value) return
  const targetSystemName = systemName ?? scheduleJobSystemNames.value[0] ?? scheduleServiceAvailableJobs.value[0]?.systemName
  if (!targetSystemName) {
    ElMessage.warning(t('jobs.selectJobForSchedule'))
    return
  }

  const definition = serviceJobDefinition(selectedScheduleService.value, targetSystemName)
  if (!definition) {
    ElMessage.warning(t('jobs.selectJobForSchedule'))
    return
  }

  selectedJob.value = definition
  selectedSchedule.value = null
  drawerMode.value = 'schedule-create'
  resetScheduleForm()
  scheduleForm.jobSystemName = definition.job.systemName
  applyScheduleJobDefinition(definition, false)
  drawerOpen.value = true
}

function openEditScheduleDrawer(schedule: JobScheduleModel) {
  if (!selectedScheduleService.value) return
  const definition = serviceJobDefinition(selectedScheduleService.value, schedule.jobSystemName)
  if (!definition) {
    ElMessage.warning(t('jobs.jobDefinitionNotFound'))
    return
  }

  selectedJob.value = definition
  selectedSchedule.value = schedule
  drawerMode.value = 'schedule-edit'
  resetScheduleForm()
  scheduleForm.jobSystemName = schedule.jobSystemName
  scheduleForm.name = schedule.name
  scheduleForm.description = schedule.description ?? ''
  setCronBuilderFromExpression(schedule.cron)
  scheduleForm.enabled = schedule.enabled
  scheduleForm.maxAttempts = schedule.maxAttempts
  resetInputState()
  parseSchema(definition.job.initStateSchema)
  hydrateInputState(schedule.inputState)
  void loadSchemaEntities()
  drawerOpen.value = true
}

function onScheduleJobChanged(value: string | number | boolean) {
  if (!selectedScheduleService.value) return
  const definition = serviceJobDefinition(selectedScheduleService.value, String(value))
  if (!definition) return

  applyScheduleJobDefinition(definition, true)
}

function applyScheduleJobDefinition(definition: ServiceJobDefinition, resetName: boolean) {
  selectedJob.value = definition
  if (resetName && !scheduleForm.name.trim()) {
    scheduleForm.name = definition.job.name
  }
  resetInputState()
  parseSchema(definition.job.initStateSchema)
  void loadSchemaEntities()
}

function parseCronTime(hour: string, minute: string) {
  if (!/^\d{1,2}$/.test(hour) || !/^\d{1,2}$/.test(minute)) return null

  const parsedHour = Number(hour)
  const parsedMinute = Number(minute)
  if (parsedHour < 0 || parsedHour > 23 || parsedMinute < 0 || parsedMinute > 59) return null

  return `${String(parsedHour).padStart(2, '0')}:${String(parsedMinute).padStart(2, '0')}`
}

function parseLocalTimeParts(time: string) {
  const [hour = '9', minute = '0'] = time.split(':')
  return {
    hour: Math.min(Math.max(Number(hour) || 0, 0), 23),
    minute: Math.min(Math.max(Number(minute) || 0, 0), 59),
  }
}

function formatTimeFromDate(date: Date, useUtc = false) {
  const hour = useUtc ? date.getUTCHours() : date.getHours()
  const minute = useUtc ? date.getUTCMinutes() : date.getMinutes()
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function localTimeToUtcParts(time: string) {
  const { hour, minute } = parseLocalTimeParts(time)
  const date = new Date(2026, 0, 15, hour, minute)
  return {
    hour: String(date.getUTCHours()),
    minute: String(date.getUTCMinutes()),
  }
}

function localWeekDayToUtcDay(day: number, time: string) {
  const { hour, minute } = parseLocalTimeParts(time)
  const mondayIndex = day === 0 ? 6 : day - 1
  const date = new Date(2026, 0, 5 + mondayIndex, hour, minute)
  return date.getUTCDay()
}

function utcWeekDayToLocalDay(day: number, time: string) {
  const [hour = '0', minute = '0'] = time.split(':')
  const date = new Date(Date.UTC(2026, 0, 4 + day, Number(hour), Number(minute)))
  return date.getDay()
}

function localMonthDayToUtcDay(day: number, time: string) {
  const { hour, minute } = parseLocalTimeParts(time)
  const date = new Date(2026, 0, day, hour, minute)
  return date.getUTCDate()
}

function utcMonthDayToLocalDay(day: number, time: string) {
  const [hour = '0', minute = '0'] = time.split(':')
  const date = new Date(Date.UTC(2026, 0, day, Number(hour), Number(minute)))
  return date.getDate()
}

function sortWeekDays(days: number[]) {
  const order = [1, 2, 3, 4, 5, 6, 0]
  return [...new Set(days)].sort((a, b) => order.indexOf(a) - order.indexOf(b))
}

function buildCronFromBuilder() {
  const { hour, minute } = localTimeToUtcParts(cronBuilder.time)

  if (cronBuilder.mode === 'daily') {
    return `${minute} ${hour} * * *`
  }
  if (cronBuilder.mode === 'weekly') {
    if (cronBuilder.weekDays.length === 0) return ''
    const utcDays = sortWeekDays(cronBuilder.weekDays.map((day) => localWeekDayToUtcDay(day, cronBuilder.time)))
    return `${minute} ${hour} * * ${utcDays.join(',')}`
  }
  if (cronBuilder.mode === 'monthly') {
    return `${minute} ${hour} ${localMonthDayToUtcDay(cronBuilder.monthDay, cronBuilder.time)} * *`
  }
  if (cronBuilder.mode === 'intervalMinutes') {
    return `*/${cronBuilder.intervalMinutes} * * * *`
  }
  if (cronBuilder.mode === 'intervalHours') {
    return `0 */${cronBuilder.intervalHours} * * *`
  }

  return scheduleForm.cron.trim()
}

function syncCronFromBuilder() {
  if (cronBuilder.mode === 'advanced') return
  scheduleForm.cron = buildCronFromBuilder()
}

function setCronBuilderFromExpression(cron: string) {
  const normalizedCron = cron.trim() || '0 9 * * *'
  const parts = normalizedCron.split(/\s+/)
  scheduleForm.cron = normalizedCron

  if (parts.length !== 5) {
    cronBuilder.mode = 'advanced'
    return
  }

  const [minute = '', hour = '', dayOfMonth = '', month = '', dayOfWeek = ''] = parts
  const utcTime = parseCronTime(hour, minute)
  const localDateForUtcTime = utcTime
    ? new Date(Date.UTC(2026, 0, 15, Number(hour), Number(minute)))
    : null
  const localTime = localDateForUtcTime ? formatTimeFromDate(localDateForUtcTime) : null
  const everyMinutes = minute.match(/^\*\/(\d+)$/)
  const everyHours = hour.match(/^\*\/(\d+)$/)

  if (everyMinutes && hour === '*' && dayOfMonth === '*' && month === '*' && dayOfWeek === '*') {
    cronBuilder.mode = 'intervalMinutes'
    cronBuilder.intervalMinutes = Math.min(Math.max(Number(everyMinutes[1]) || 5, 1), 59)
    return
  }

  if (minute === '0' && everyHours && dayOfMonth === '*' && month === '*' && dayOfWeek === '*') {
    cronBuilder.mode = 'intervalHours'
    cronBuilder.intervalHours = Math.min(Math.max(Number(everyHours[1]) || 1, 1), 23)
    return
  }

  if (localTime && dayOfMonth === '*' && month === '*' && dayOfWeek === '*') {
    cronBuilder.mode = 'daily'
    cronBuilder.time = localTime
    return
  }

  if (utcTime && localTime && dayOfMonth === '*' && month === '*' && dayOfWeek !== '*') {
    const days = dayOfWeek
      .split(',')
      .map((value) => Number(value))
      .filter((value) => value >= 0 && value <= 6)
    if (days.length > 0) {
      cronBuilder.mode = 'weekly'
      cronBuilder.time = localTime
      cronBuilder.weekDays = sortWeekDays(days.map((day) => utcWeekDayToLocalDay(day, utcTime)))
      return
    }
  }

  if (utcTime && localTime && month === '*' && dayOfWeek === '*' && /^\d{1,2}$/.test(dayOfMonth)) {
    const parsedDay = Number(dayOfMonth)
    if (parsedDay >= 1 && parsedDay <= 31) {
      cronBuilder.mode = 'monthly'
      cronBuilder.time = localTime
      cronBuilder.monthDay = Math.min(Math.max(utcMonthDayToLocalDay(parsedDay, utcTime), 1), 31)
      return
    }
  }

  cronBuilder.mode = 'advanced'
}

function hydrateInputState(rawState: string) {
  if (!rawState) return

  try {
    const parsed = JSON.parse(rawState) as Record<string, unknown>
    schemaFields.value.forEach((field) => {
      const value = parsed[field.name]
      if (value === undefined) return
      inputState[field.name] = isStructuredSchemaField(field)
        ? formatStructuredSchemaValue(value)
        : value as FieldValue
    })
  } catch {
    ElMessage.warning(t('jobs.stateParseError'))
  }
}

function parseSchema(schema: JobInitStateSchema) {
  schemaError.value = null
  schemaFields.value = []
  csvSchemaFields.value = []

  if (!schema) return

  schemaFields.value = toSchemaUiFields(schema.fields)
  csvSchemaFields.value = schema.csvSchema?.columns ?? []
  schemaFields.value.forEach((field) => {
    inputState[field.name] = defaultValue(field)
  })
}

function csvColumnLabel(column: JobCsvSchemaField) {
  return column.label || column.propertyName
}

function resetInputState() {
  Object.keys(inputState).forEach((key) => {
    delete inputState[key]
  })
}

function defaultValue(field: JobSchemaField) {
  if (isStructuredSchemaField(field)) return formatStructuredSchemaValue(null)
  if (field.control === 'EnumSelector' && field.dependsOnEntity === 'ProductEventParts') return 'All'
  if (field.control === 'TextField') return ''
  if (field.control === 'DatePicker' || field.control === 'MonthPicker') return ''
  if (field.control === 'EntitySelector' || field.control === 'EnumSelector' || field.control === 'NamedObjectSelector') return null
  if (field.type === 'Boolean') return false
  if (isNumberField(field)) return 0
  return ''
}

function isNumberField(field: JobSchemaField) {
  if (['TextField', 'DatePicker', 'MonthPicker', 'EntitySelector', 'EnumSelector', 'NamedObjectSelector'].includes(field.control ?? '')) return false
  return ['int', 'integer', 'long', 'float', 'double', 'decimal', 'number'].includes(field.type.toLowerCase())
}

function normalizedInputState() {
  return Object.fromEntries(schemaFields.value.flatMap((field): [string, unknown][] => {
    const value = inputState[field.name]
    if (!field.required && isEmptyValue(value)) return []
    return [[field.name, value == null ? null : parseSchemaInputValue(field, value)]]
  }))
}

function serializeInputState(): string | null {
  const invalidPartsField = schemaFields.value.find((field) => field.control === 'EnumSelector'
    && field.dependsOnEntity === 'ProductEventParts'
    && parseProductEventParts(inputState[field.name]).length === 0)
  if (invalidPartsField) {
    ElMessage.warning(t('jobs.productEventPartsRequired'))
    return null
  }

  try {
    return JSON.stringify(normalizedInputState())
  } catch {
    const invalidField = schemaFields.value.find((field) => {
      if (!field.required && isEmptyValue(inputState[field.name])) return false
      try {
        parseSchemaInputValue(field, inputState[field.name])
        return false
      } catch {
        return true
      }
    })
    ElMessage.warning(t('schemaInputs.invalidField', { field: invalidField ? fieldLabel(invalidField) : '' }))
    return null
  }
}

function fieldLabel(field: JobSchemaField) {
  return field.label || field.name
}

function isSupportedEntitySelector(field: JobSchemaField) {
  return field.dependsOnEntity === 'Currency'
    || field.dependsOnEntity === 'Product'
    || field.dependsOnEntity === 'Storage'
    || field.dependsOnEntity === 'ExchangeRateProvider'
    || (field.control === 'NamedObjectSelector' && Boolean(field.dependsOnEntity))
}

function isEntityLoading(field: JobSchemaField) {
  if (field.dependsOnEntity === 'Currency') return isLoadingCurrencies.value
  if (field.dependsOnEntity === 'Product') return isLoadingProducts.value
  if (field.dependsOnEntity === 'Storage') return isStoragesLoading.value
  if (field.control === 'NamedObjectSelector' && field.dependsOnEntity && selectedJob.value) {
    return loadingNamedObjectGroups.value.has(namedObjectsCacheKey(selectedJob.value.serviceKey, field.dependsOnEntity))
  }
  return false
}

function entityOptions(field: JobSchemaField): EntitySelectorOption[] {
  if (field.dependsOnEntity === 'Currency') return currencies.value
  if (field.dependsOnEntity === 'Product') return products.value
  if (field.dependsOnEntity === 'Storage') return storages.value
  if (field.control === 'NamedObjectSelector' && field.dependsOnEntity && selectedJob.value) {
    return namedObjects.value[namedObjectsCacheKey(selectedJob.value.serviceKey, field.dependsOnEntity)] ?? []
  }
  if (field.dependsOnEntity === 'ExchangeRateProvider') {
    return [
      { value: 'Cbr', label: t('common.exchangeRateProviders.Cbr') },
      { value: 'MoneyConvert', label: t('common.exchangeRateProviders.MoneyConvert') },
    ]
  }
  return []
}

function entityOptionValue(field: JobSchemaField, option: EntitySelectorOption): string | number {
  if ('value' in option) return option.value
  if ('systemName' in option) return option.systemName
  if (field.dependsOnEntity === 'Storage') return (option as StorageModel).code

  const key = field.dependsOnField ?? 'id'
  const value = option[key as keyof EntitySelectorOption]
  if (typeof value === 'number' || typeof value === 'string') return value
  return 'id' in option ? option.id : ''
}

function entityOptionLabel(field: JobSchemaField, option: EntitySelectorOption) {
  if ('label' in option) return option.label
  if ('systemName' in option) return option.name || option.systemName

  if (field.dependsOnEntity === 'Currency') {
    const currency = option as CurrencyModel
    return `${currency.shortName} (${currency.currencySign})`
  }

  if (field.dependsOnEntity === 'Product') {
    const product = option as ProductSearchModel
    return `${product.sku} - ${product.name}`
  }

  if (field.dependsOnEntity === 'Storage') {
    return (option as StorageModel).code
  }

  return String(entityOptionValue(field, option))
}

async function uploadSelectedFile(field: DynamicSchemaField, file: File) {
  const accepts = field.accepts?.map((item) => item.toLowerCase()) ?? []
  if (accepts.length > 0 && !accepts.some((accept) => file.name.toLowerCase().endsWith(accept))) {
    ElMessage.warning(t('jobs.fileAccepts', { accepts: accepts.join(', ') }))
    return
  }

  uploadingField.value = field.name
  try {
    const uploaded = await uploadFile(file)
    inputState[field.name] = uploaded.key
    await loadUploads(true)
    ElMessage.success(t('jobs.fileUploaded'))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.uploadError'))
  } finally {
    uploadingField.value = null
  }
}

async function submitJob() {
  if (!selectedJob.value) return
  const serviceKey = selectedJob.value.serviceKey
  const systemName = selectedJob.value.job.systemName

  const missingField = schemaFields.value.find((field) => field.required && isEmptyValue(inputState[field.name]))
  if (missingField) {
    ElMessage.warning(t('jobs.fillField', { field: fieldLabel(missingField) }))
    return
  }

  const payloadState = serializeInputState()
  if (payloadState === null) return

  isCreatingJob.value = true
  try {
    await createServiceJob(serviceKey, {
      systemName,
      inputState: payloadState,
      maxAttempts: maxAttempts.value,
    })
    ElMessage.success(t('jobs.created'))
    drawerOpen.value = false
    if (selectedCurrentService.value === serviceKey) {
      await loadCurrentJobs(true)
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.createError'))
  } finally {
    isCreatingJob.value = false
  }
}

async function submitDrawer() {
  if (drawerMode.value === 'run') {
    await submitJob()
    return
  }

  await submitSchedule()
}

async function submitSchedule() {
  if (!selectedJob.value) return

  if (!scheduleForm.jobSystemName) {
    ElMessage.warning(t('jobs.selectJobForSchedule'))
    return
  }

  const missingField = schemaFields.value.find((field) => field.required && isEmptyValue(inputState[field.name]))
  if (missingField) {
    ElMessage.warning(t('jobs.fillField', { field: fieldLabel(missingField) }))
    return
  }

  if (!scheduleForm.name.trim()) {
    ElMessage.warning(t('jobs.scheduleNameRequired'))
    return
  }

  syncCronFromBuilder()

  if (!scheduleForm.cron.trim()) {
    ElMessage.warning(t('jobs.cronRequired'))
    return
  }

  const payloadState = serializeInputState()
  if (payloadState === null) return

  isSavingSchedule.value = true
  try {
    if (drawerMode.value === 'schedule-create') {
      const response = await createServiceJobSchedule(selectedJob.value.serviceKey, {
        name: scheduleForm.name.trim(),
        description: scheduleForm.description.trim() || null,
        jobSystemName: scheduleForm.jobSystemName,
        inputState: payloadState,
        maxAttempts: scheduleForm.maxAttempts,
        cron: scheduleForm.cron.trim(),
        enabled: scheduleForm.enabled,
      })
      addOrReplaceSchedule(response.schedule)
      ElMessage.success(t('jobs.scheduleCreated'))
    } else if (selectedSchedule.value) {
      const response = await updateServiceJobSchedule(selectedJob.value.serviceKey, selectedSchedule.value.id, {
        name: patchField(scheduleForm.name.trim()),
        description: patchField(scheduleForm.description.trim() || null),
        inputState: patchField(payloadState),
        maxAttempts: patchField(scheduleForm.maxAttempts),
        cron: patchField(scheduleForm.cron.trim()),
        enabled: patchField(scheduleForm.enabled),
      })
      addOrReplaceSchedule(response.schedule)
      ElMessage.success(t('jobs.scheduleUpdated'))
    }

    drawerOpen.value = false
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.scheduleSaveError'))
  } finally {
    isSavingSchedule.value = false
  }
}

function addOrReplaceSchedule(schedule: JobScheduleModel) {
  ++schedulesRequestVersion
  isLoadingSchedules.value = false
  const index = schedules.value.findIndex((item) => item.id === schedule.id)
  if (index >= 0) {
    schedules.value.splice(index, 1, schedule)
    return
  }

  schedules.value.unshift(schedule)
  if (schedules.value.length > schedulesLimit.value) {
    schedules.value.pop()
    schedulesHasNext.value = true
  }
}

function ensureCurrentServiceSelected() {
  if (selectedCurrentService.value && services.value[selectedCurrentService.value]?.available) return
  selectedCurrentService.value = serviceCards.value.find((service) => service.available)?.key ?? null
}

function ensureScheduleServiceSelected() {
  if (selectedScheduleService.value && services.value[selectedScheduleService.value]?.available) return
  selectedScheduleService.value = serviceCards.value.find((service) => service.available)?.key ?? null
}

async function syncJobUpdatesConnection() {
  const serviceKey = activeJobsTab.value === 'current'
    ? selectedCurrentService.value
    : null

  if (!serviceKey) {
    await stopJobUpdatesConnection()
    return
  }

  const withWorkflows = services.value[serviceKey]?.workflowsAvailable === true
  const key = `${serviceKey}:${withWorkflows}`
  if (jobUpdatesConnection && jobUpdatesKey === key) return

  await stopJobUpdatesConnection()

  const request = jobConnectionVersion
  try {
    const connection = await startJobUpdates(serviceKey, event => {
      if (request === jobConnectionVersion) handleJobStatusUpdated(event)
    }, () => {
      if (request !== jobConnectionVersion) return
      jobRealtimeUnavailable.value = false
      if (!isLoadingCurrentJobs.value) void loadCurrentJobs()
      if (workflowOpen.value) void loadWorkflow(true)
    }, () => {
      if (request === jobConnectionVersion) jobRealtimeUnavailable.value = true
    }, withWorkflows)
    if (request !== jobConnectionVersion) { await connection.stop(); return }
    jobUpdatesConnection = connection
    jobUpdatesKey = key
  } catch {
    jobUpdatesConnection = null
    jobUpdatesKey = null
    ElNotification.warning({
      title: t('common.messages.realtimeUnavailableTitle'),
      message: t('jobs.realtimeUnavailable', { service: serviceLabel(serviceKey) }),
    })
  }
}

async function stopJobUpdatesConnection() {
  ++jobConnectionVersion
  jobRealtimeUnavailable.value = true
  const connection = jobUpdatesConnection
  jobUpdatesConnection = null
  jobUpdatesKey = null
  await connection?.stop()
}

function handleJobStatusUpdated(event: JobStatusUpdatedEvent) {
  const eventId = event.jobId.toLowerCase()
  const root = currentJobs.value.find(item => item.id.toLowerCase() === eventId)
  if (root) {
    ++jobEventRevision
    if (event.job) applyJobUpdate(root, event.job)
    else Object.assign(root, { status: event.status, attempts: event.attempts, updatedAt: new Date().toISOString() })
  }

  const incoming = event.job
  if (!incoming) return
  const parentId = incoming.multiStepJobId?.toLowerCase()
  const parent = currentJobs.value.find(item => item.id.toLowerCase() === parentId)
  if (parent && event.parentSummary) parent.stepsSummary = event.parentSummary
  if (selectedStateJob.value?.id.toLowerCase() === eventId) applyJobUpdate(selectedStateJob.value, incoming)

  const workflow = activeWorkflow.value
  if (!workflowOpen.value || !workflow) return
  const workflowId = workflow.id.toLowerCase()
  if (workflowId !== eventId && workflowId !== parentId) return
  ++workflowEventRevision
  const previous = workflowEvents.get(eventId)
  if (!previous || Date.parse(previous.updatedAt) <= Date.parse(incoming.updatedAt)) {
    workflowEvents.set(eventId, incoming)
  }
  const detail = workflowData.value
  const workflowJob = detail?.job ?? workflow
  if (workflowId === eventId) {
    applyJobUpdate(workflowJob, incoming)
  } else {
    if (event.parentSummary) workflowJob.stepsSummary = event.parentSummary
    const step = detail?.steps.find(item => item.id.toLowerCase() === eventId)
    if (step) applyJobUpdate(step, incoming)
    else if (!workflowLoading.value) void refreshWorkflowSteps()
  }
  if (detail && workflowJob.stepsSummary && workflowJob.stepsSummary.total !== detail.steps.length) {
    void refreshWorkflowSteps()
  }
}

function applyJobUpdate(job: JobModel, incoming: JobModel) {
  if (Date.parse(incoming.updatedAt) < Date.parse(job.updatedAt)) return
  const stepsSummary = incoming.stepsSummary ?? job.stepsSummary
  Object.assign(job, incoming, { stepsSummary })
}

function openWorkflow(job: JobModel, nested = false) {
  workflowPath.value = nested ? [...workflowPath.value, job] : [job]
  workflowOpen.value = true
}

async function loadWorkflow(background = false) {
  const service = selectedCurrentService.value
  const active = activeWorkflow.value
  if (!service || !active || !workflowOpen.value || workflowLoading.value) return

  const request = ++workflowRequestVersion
  const revision = workflowEventRevision
  workflowLoading.value = true
  if (!background) workflowLoadError.value = ''
  try {
    const detail = await getServiceJobWorkflow(service, active.id)
    if (request !== workflowRequestVersion) return
    const previous = workflowData.value?.job ?? active
    if (revision !== workflowEventRevision && previous.stepsSummary) {
      detail.job.stepsSummary = previous.stepsSummary
    }
    for (const job of [detail.job, ...detail.steps]) {
      const incoming = workflowEvents.get(job.id.toLowerCase())
      if (incoming) applyJobUpdate(job, { ...incoming, stepsSummary: incoming.id === detail.job.id ? job.stepsSummary : incoming.stepsSummary })
    }
    workflowData.value = detail
    workflowLoadError.value = ''
    if (revision !== workflowEventRevision && detail.job.stepsSummary?.total !== detail.steps.length) {
      void refreshWorkflowSteps()
    }
  } catch (error) {
    if (request !== workflowRequestVersion || (background && workflowData.value)) return
    workflowLoadError.value = error instanceof Error ? error.message : t('jobs.workflow.loadError')
  } finally {
    if (request === workflowRequestVersion) workflowLoading.value = false
  }
}

function handleCurrentJobsSortToggle(field: string, event: MouseEvent) {
  toggleCurrentJobsSort(field, event)
}

function handleSchedulesSortToggle(field: string, event: MouseEvent) {
  toggleSchedulesSort(field, event)
}

function resetScheduleFilters() {
  scheduleJobSystemNames.value = []
  scheduleNextRunRange.value = []
}

function resetCurrentJobFilters() {
  currentJobStatuses.value = []
  currentJobSystemNames.value = []
}

async function toggleScheduleEnabled(row: JobScheduleModel, enabled: boolean) {
  if (!selectedScheduleService.value) return

  updatingScheduleId.value = row.id
  try {
    const response = await updateServiceJobSchedule(selectedScheduleService.value, row.id, {
      enabled: patchField(enabled),
    })
    addOrReplaceSchedule(response.schedule)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.scheduleSaveError'))
  } finally {
    updatingScheduleId.value = null
  }
}

async function deleteSchedule(row: JobScheduleModel) {
  if (!selectedScheduleService.value) return

  try {
    await ElMessageBox.confirm(t('jobs.deleteScheduleConfirm'), t('jobs.deleteScheduleTitle'), {
      confirmButtonText: t('common.actions.delete'),
      cancelButtonText: t('common.actions.cancel'),
      confirmButtonClass: 'el-button--danger',
      type: 'warning',
    })
  } catch {
    return
  }

  deletingScheduleId.value = row.id
  try {
    await deleteServiceJobSchedule(selectedScheduleService.value, row.id)
    schedules.value = schedules.value.filter((schedule) => schedule.id !== row.id)
    if (selectedSchedule.value?.id === row.id) {
      selectedSchedule.value = null
      drawerOpen.value = false
    }
    ElMessage.success(t('jobs.scheduleDeleted'))
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.scheduleDeleteError'))
  } finally {
    deletingScheduleId.value = null
  }
}

function canCancelJob(row: JobModel) {
  return canCancelJobs.value
    && row.isStep === false
    && ['Pending', 'Locked', 'Processing', 'Waiting', 'Blocked'].includes(row.status)
}

async function cancelJob(row: JobModel) {
  if (!selectedCurrentService.value || !canCancelJob(row)) return
  const serviceKey = selectedCurrentService.value

  try {
    await ElMessageBox.confirm(t('jobs.cancelJobConfirm'), t('jobs.cancelJobTitle'), {
      confirmButtonText: t('jobs.cancelJob'),
      cancelButtonText: t('common.actions.cancel'),
      confirmButtonClass: 'el-button--danger',
      type: 'warning',
    })
  } catch {
    return
  }

  if (!canCancelJob(row)) return
  const cancelsImmediately = ['Pending', 'Waiting', 'Blocked'].includes(row.status)

  cancellingJobId.value = row.id
  const revision = jobEventRevision
  try {
    await cancelServiceJob(serviceKey, row.id)
    if (revision === jobEventRevision) row.status = cancelsImmediately ? 'Cancelled' : 'CancellationRequested'
    ElMessage.success(t(cancelsImmediately ? 'jobs.cancelled' : 'jobs.cancelRequested'))
    if (selectedCurrentService.value === serviceKey) await loadCurrentJobs()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : t('jobs.cancelJobError'))
  } finally {
    cancellingJobId.value = null
  }
}

async function openJobState(row: JobModel) {
  if (!selectedCurrentService.value) return
  const request = ++stateRequestVersion

  selectedStateJob.value = row
  jobState.value = ''
  jobOutput.value = null
  stateDialogOpen.value = true
  isLoadingJobState.value = true
  loadingStateJobId.value = row.id

  try {
    const response = await getServiceJobState(selectedCurrentService.value, row.id)
    if (request !== stateRequestVersion) return
    jobState.value = response.state
    jobOutput.value = response.output ?? null
  } catch (error) {
    if (request !== stateRequestVersion) return
    stateDialogOpen.value = false
    ElMessage.error(error instanceof Error ? error.message : t('jobs.stateLoadError'))
  } finally {
    if (request === stateRequestVersion) { isLoadingJobState.value = false; loadingStateJobId.value = null }
  }
}

function jobDefinitionName(systemName: string) {
  if (!systemName) return t('jobs.unknownDefinition')
  return currentServiceAvailableJobs.value.find((job) => job.systemName === systemName)?.name ?? systemName
}

function jobDisplayName(job: JobModel) {
  return job.name || jobDefinitionName(job.systemName)
}

function formatWorkflowProgress(job: JobModel) {
  const summary = job.stepsSummary
  return summary?.total
    ? t('jobs.workflow.progress', { done: summary.succeeded, total: summary.total })
    : t('jobs.workflow.title')
}

function scheduleJobDefinitionName(systemName: string) {
  return scheduleServiceAvailableJobs.value.find((job) => job.systemName === systemName)?.name ?? systemName
}

function scheduleSubtitle(row: JobScheduleModel) {
  const base = row.description || row.id
  return `${base} · ${t('common.labels.attempts')}: ${row.maxAttempts}`
}

function jobStatusLabel(status: JobStatus | string) {
  return jobStatusOptions.value.find((item) => item.value === status)?.label ?? status
}

function jobStatusTagType(status: JobStatus | string) {
  const types: Record<JobStatus, '' | 'success' | 'warning' | 'info' | 'danger'> = {
    Pending: 'info',
    Locked: 'warning',
    Processing: 'warning',
    Waiting: 'warning',
    Blocked: 'info',
    Failed: 'danger',
    Succeeded: 'success',
    CancellationRequested: 'warning',
    Cancelled: 'info',
  }

  return types[status as JobStatus] ?? ''
}

function jobStatusTagClass(status: JobStatus | string) {
  if (status === 'Cancelled') return 'job-status-tag--cancelled'
  if (status === 'CancellationRequested') return 'job-status-tag--cancellation-requested'
  return ''
}

function formatDateTime(value?: string | null) {
  if (!value) return '-'
  return new Intl.DateTimeFormat(locale.value, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function isEmptyValue(value: unknown) {
  return value === null || value === undefined || value === ''
}

function setInputStateField(name: string, value: FieldValue) {
  inputState[name] = value
}

function serviceLabel(key: string) {
  const labels: Record<string, string> = {
    main: 'Main',
    search: 'Search',
    pricing: 'Pricing',
  }

  return labels[key] ?? key
}

function serviceErrorText(service: ServiceCard) {
  if (service.error) return service.error
  if (service.statusCode) return `HTTP ${service.statusCode}`
  return t('common.messages.serviceUnavailable')
}


const draftGuard0 = useDialogGuard(drawerOpen, computed(() => isCreatingJob.value || isSavingSchedule.value), () => [scheduleForm, inputState, maxAttempts.value, cronBuilder])
</script>

<style scoped>
.jobs-page {
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - var(--app-viewport-offset, 56px));
  background: #f7f8fa;
}

.jobs-content {
  padding: 24px;
}

.service-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.service-card {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
  padding: 14px;
}

.service-card.unavailable {
  background: #f8fafc;
  border-color: #e2e8f0;
  opacity: 0.72;
}

.service-card-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: #111827;
  font-weight: 650;
}

.service-card-meta {
  margin-top: 8px;
  color: #64748b;
  font-size: 13px;
}

.jobs-tabs {
  flex: 0 0 auto;
  margin-bottom: 14px;
}

.current-jobs-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
}

.current-jobs-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
  padding: 14px;
}

.current-jobs-toolbar--split {
  justify-content: space-between;
}

.current-jobs-toolbar-main,
.current-jobs-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.current-jobs-toolbar-main {
  min-width: 0;
}

.current-jobs-toolbar-actions {
  justify-content: flex-end;
  margin-left: auto;
}

.current-service-select {
  width: 190px;
}

.schedule-range-picker {
  width: 360px;
}

.job-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.job-option small {
  color: #94a3b8;
}

.current-jobs-table {
  flex: 1 1 auto;
  width: 100%;
}

.current-job-title {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}

.current-job-title strong {
  color: #111827;
  font-weight: 650;
}

.current-job-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}

:deep(.el-tag.job-status-tag--cancelled) {
  --el-tag-bg-color: #f8fafc;
  --el-tag-border-color: #cbd5e1;
  --el-tag-text-color: #475569;
  border-color: #ddd6fe !important;
  background-color: #f5f3ff !important;
  color: #6d28d9 !important;
}

:deep(.el-tag.job-status-tag--cancellation-requested) {
  --el-tag-bg-color: #fffbeb;
  --el-tag-border-color: #fde68a;
  --el-tag-text-color: #92400e;
  border-color: #fde68a !important;
  background-color: #fffbeb !important;
  color: #92400e !important;
}

:deep(.jobs-filters-drawer .el-drawer__header) {
  margin-bottom: 0;
  border-bottom: 1px solid #e2e8f0;
  padding: 18px 20px;
}

:deep(.jobs-filters-drawer .el-drawer__body) {
  padding: 0;
}

.drawer-content {
  display: flex;
  height: 100%;
  flex-direction: column;
}

.drawer-body {
  flex: 1;
  overflow: auto;
  padding: 10px 20px 24px;
}

.drawer-section {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #ffffff;
  padding: 14px;
}

.drawer-section + .drawer-section {
  margin-top: 14px;
}

.drawer-section-title {
  margin-bottom: 12px;
  color: #334155;
  font-size: 15px;
  font-weight: 600;
}

.filter-field {
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
}

.filter-field > span {
  color: #334155;
  font-size: 13px;
  font-weight: 650;
}

.filter-field :deep(.el-date-editor) {
  max-width: 100%;
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  border-top: 1px solid #e2e8f0;
  background: #ffffff;
  padding: 14px 20px;
}

.current-job-title > span {
  overflow: hidden;
  color: #64748b;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workflow-link { align-self: flex-start; justify-self: start; height: auto; margin: 0; padding: 2px 0; }
.workflow-detail { display: grid; gap: 12px; }
.workflow-detail-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.workflow-detail-header h2 { margin: 0 0 3px; font-size: 18px; font-weight: 650; }
.workflow-detail-header > div > span { color: var(--app-text-muted); }
.workflow-step-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.workflow-step-actions > span:first-child { color: var(--app-text-muted); font-size: 12px; }
.workflow-definition { margin-bottom: 12px; }
.workflow-definition > summary { cursor: pointer; font-weight: 600; }

.table-header-stack {
  display: inline-flex;
  flex-direction: column;
  gap: 2px;
  line-height: 1.2;
}

.table-header-stack small {
  color: #64748b;
  font-size: 11px;
  font-weight: 500;
}

.schedule-row-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.schedule-row-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.current-jobs-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.current-jobs-footer--left {
  justify-content: flex-start;
}

.state-dialog-meta {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}

.state-dialog-meta div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 3px;
}

.state-dialog-meta span,
.state-dialog-meta small {
  color: #64748b;
  font-size: 12px;
}

.state-dialog-meta strong {
  color: #111827;
  font-weight: 650;
}

.state-preview {
  max-height: min(68vh, 720px);
  overflow: auto;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #0f172a;
  color: #e2e8f0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  font-size: 12px;
  line-height: 1.55;
  margin: 0;
  padding: 14px;
  white-space: pre;
}

.available-jobs-panel {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.available-jobs-toolbar {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) 220px max-content;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid #e2e8f0;
  padding: 12px 14px;
}

.available-jobs-search,
.available-jobs-service {
  min-width: 0;
}

.available-jobs-checkbox {
  white-space: nowrap;
}

.available-jobs-list {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.job-row {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr) max-content;
  width: 100%;
  align-items: center;
  gap: 14px;
  border: 0;
  border-bottom: 1px solid #e2e8f0;
  border-radius: 0;
  background: #fff;
  padding: 14px 16px;
  text-align: left;
  transition: background-color .15s ease;
}

.job-row:hover {
  background: #fbfcfd;
}

.job-row:last-child {
  border-bottom: 0;
}

.job-row-service {
  overflow: hidden;
  color: #64748b;
  font-size: 13px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.job-row-main {
  min-width: 0;
}

.job-row-title {
  overflow: hidden;
  color: #111827;
  font-size: 15px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.job-row-title :deep(.el-tag) { margin-inline-start: 4px; }

.job-row-main p {
  overflow: hidden;
  margin: 4px 0 0;
  color: #64748b;
  font-size: 13px;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.job-row-action {
  flex: 0 0 auto;
  color: #047857;
  font-size: 14px;
  font-weight: 600;
}

.unavailable-list {
  display: flex;
  flex-direction: column;
  border-top: 1px solid #e2e8f0;
}

.unavailable-row {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr) max-content;
  align-items: center;
  gap: 14px;
  border-bottom: 1px solid #fee2e2;
  background: #fffafa;
  padding: 12px 16px;
}

.unavailable-row strong {
  color: #991b1b;
  font-size: 13px;
}

.unavailable-row span {
  overflow: hidden;
  color: #b91c1c;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 900px) {
  .available-jobs-toolbar,
  .job-row,
  .unavailable-row {
    grid-template-columns: 1fr;
  }

  .available-jobs-checkbox {
    justify-self: start;
  }

  .job-row-action {
    justify-self: start;
  }

  .job-row-main p,
  .unavailable-row span {
    white-space: normal;
  }
}

.job-drawer-content {
  display: flex;
  min-height: 100%;
  flex-direction: column;
}

.job-drawer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  border-bottom: 1px solid #e2e8f0;
  padding: 22px 24px 18px;
}

.job-drawer-header span {
  color: #64748b;
  font-size: 13px;
  font-weight: 650;
}

.job-drawer-header h2 {
  margin: 5px 0 0;
  color: #111827;
  font-size: 22px;
  font-weight: 700;
}

.job-drawer-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 18px;
  overflow: auto;
  padding: 20px 24px;
}

.job-description {
  margin: 0;
  color: #475569;
  font-size: 14px;
  line-height: 1.5;
}

.job-form {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.schedule-form {
  margin-bottom: 0;
}

.cron-builder {
  display: grid;
  width: 100%;
  gap: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #f8fafc;
  padding: 12px;
}

.cron-mode-tabs {
  overflow-x: auto;
  justify-self: stretch;
  max-width: 100%;
}

.cron-mode-tabs :deep(.el-segmented__group) {
  min-width: max-content;
}

.cron-mode-tabs :deep(.el-segmented__item) {
  padding: 0 10px;
}

.cron-builder-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  color: #334155;
  font-size: 13px;
}

.cron-builder-stack {
  display: grid;
  gap: 10px;
}

.cron-time-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cron-weekdays {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.cron-preview {
  display: grid;
  gap: 4px;
  border-top: 1px solid #e2e8f0;
  padding-top: 10px;
}

.cron-preview span {
  color: #64748b;
  font-size: 12px;
}

.cron-preview strong {
  color: #111827;
  font-size: 13px;
  font-weight: 650;
}

.cron-preview code {
  width: fit-content;
  border-radius: 6px;
  background: #e2e8f0;
  color: #334155;
  font-size: 12px;
  padding: 3px 7px;
}

.schedule-options-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 14px;
}

.schedule-option-attempts {
  width: 150px;
}

.schedule-enabled-control {
  display: grid;
  gap: 8px;
  min-width: 170px;
}

.schedule-enabled-control > span {
  color: #606266;
  font-size: 14px;
  font-weight: 700;
}

.schedule-enabled-control > div {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;
}

.schedule-enabled-control strong {
  color: #111827;
  font-size: 13px;
  font-weight: 650;
}

.input-state-heading {
  border-top: 1px solid #e2e8f0;
  border-bottom: 1px solid #e2e8f0;
  margin: 10px 0 16px;
  padding: 16px 0;
}

.input-state-heading span {
  color: #111827;
  font-size: 15px;
  font-weight: 700;
}

.input-state-heading p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 13px;
  line-height: 1.4;
}

.csv-schema-panel {
  display: grid;
  gap: 12px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #f8fafc;
  margin: 4px 0 16px;
  padding: 12px;
}

.csv-schema-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.csv-schema-header h3 {
  margin: 0;
  color: #111827;
  font-size: 14px;
  font-weight: 700;
}

.csv-schema-header p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 12px;
  line-height: 1.4;
}

.csv-schema-table {
  display: grid;
  overflow-x: auto;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.csv-schema-row {
  display: grid;
  grid-template-columns: minmax(140px, 1.2fr) minmax(210px, 1.6fr) 90px 130px;
  gap: 10px;
  align-items: center;
  min-width: 620px;
  border-top: 1px solid #e2e8f0;
  padding: 10px 12px;
  color: #334155;
  font-size: 13px;
}

.csv-schema-row:first-child {
  border-top: 0;
}

.csv-schema-row--head {
  background: #f1f5f9;
  color: #64748b;
  font-size: 12px;
  font-weight: 700;
}

.csv-schema-row strong,
.csv-schema-row small {
  display: block;
}

.csv-schema-row small {
  margin-top: 3px;
  color: #64748b;
  font-size: 12px;
  line-height: 1.35;
}

.csv-schema-aliases {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.csv-schema-aliases code {
  border-radius: 6px;
  background: #e2e8f0;
  color: #334155;
  font-size: 12px;
  padding: 2px 6px;
}

.job-drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  border-top: 1px solid #e2e8f0;
  padding: 16px 24px;
}

@media (max-width: 900px) {
  .jobs-content {
    padding: 16px;
  }

  .csv-schema-row {
    min-width: 620px;
  }

  .jobs-workspace {
    grid-template-columns: 1fr;
  }

  .current-jobs-toolbar > * {
    width: 100%;
  }

  .current-jobs-toolbar-main,
  .current-jobs-toolbar-actions {
    width: 100%;
  }

  .current-jobs-toolbar-actions {
    display: grid;
    grid-template-columns: 1fr;
    margin-left: 0;
  }

  .current-jobs-toolbar-actions :deep(.el-button) {
    width: 100%;
    margin-left: 0;
  }

  .current-service-select,
  .schedule-range-picker {
    width: 100%;
  }

  .schedule-option-attempts,
  .schedule-enabled-control {
    width: 100%;
  }
}
</style>
