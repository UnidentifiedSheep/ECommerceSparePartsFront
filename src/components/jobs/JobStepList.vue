<template>
  <ol class="job-step-list">
    <li v-for="step in orderedSteps" :key="step.key" class="job-step">
      <div class="job-step-info">
        <strong>{{ step.name }}</strong>
        <span v-if="step.dependsOn.length" class="job-step-dependencies">
          {{ t('jobs.workflow.after', { steps: step.dependsOn.map(key => byKey.get(key)?.name ?? key).join(', ') }) }}
        </span>
        <span v-if="step.run?.errorMessage" class="job-step-error">{{ step.run.errorMessage }}</span>
      </div>
      <slot v-if="step.run" :run="step.run" />
    </li>
  </ol>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/i18n'
import type { JobStepDefinition, JobStepModel } from '@/services/api/jobs'

type Step = JobStepDefinition & { run?: JobStepModel }
const props = defineProps<{ steps: Step[] }>()
const { t } = useI18n()
const byKey = computed(() => new Map(props.steps.map(step => [step.key, step])))
const orderedSteps = computed(() => {
  const ordered: Step[] = []
  const visited = new Set<string>()

  function visit(step: Step) {
    if (visited.has(step.key)) return
    visited.add(step.key)
    for (const key of step.dependsOn) {
      const dependency = byKey.value.get(key)
      if (dependency) visit(dependency)
    }
    ordered.push(step)
  }

  props.steps.forEach(visit)
  return ordered
})
</script>

<style scoped>
.job-step-list { display: grid; margin: 0; padding: 0; list-style: none; }
.job-step {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--app-border);
}
.job-step-info { display: grid; flex: 1 1 185px; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.job-step-dependencies { color: var(--app-text-muted); font-size: 12px; }
.job-step-error { color: var(--el-color-danger-dark-2); }
</style>
