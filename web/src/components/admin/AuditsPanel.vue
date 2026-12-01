<script setup lang="ts">
/**
 * 运营：审计日志，按操作类型就地筛选（目标端无服务端筛选），分页。
 * 加 / 空 / 错误（可重试）三态齐全。日志内容用等宽字体（允许场景之一）。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import UiButton from '@/components/ui/UiButton.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import type { TargetAdminAudit } from '@/types'
import { clampPage, totalPagesOf } from './admin-meta'

const props = defineProps<{
  serviceId: number
  session: number
}>()

const { t } = useI18n()

const PAGE_SIZE = 20
const audits = ref<TargetAdminAudit[]>([])
const total = ref(0)
const page = ref(1)
const filter = ref('')
const loading = ref(false)
const loadError = ref('')

const totalPages = computed(() => totalPagesOf(total.value, PAGE_SIZE))
const actions = computed(() => [...new Set(audits.value.map((a) => a.action))])
const filterOptions = computed(() => [
  { label: t('ops.allActions'), value: '' },
  ...actions.value.map((a) => ({ label: a, value: a })),
])
const filtered = computed(() => (filter.value ? audits.value.filter((a) => a.action === filter.value) : audits.value))

async function load() {
  if (!props.serviceId) return
  loading.value = true
  loadError.value = ''
  try {
    const p = await servicesApi.adminAudits(props.serviceId, page.value, PAGE_SIZE)
    audits.value = p.audits ?? []
    total.value = p.total
  } catch (e) {
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    loading.value = false
  }
}

function goto(p: number) {
  page.value = clampPage(p, totalPages.value)
  void load()
}

watch(
  () => props.session,
  () => {
    page.value = 1
    filter.value = ''
    void load()
  },
  { immediate: true },
)

defineExpose({ refresh: load })
</script>

<template>
  <div class="audits">
    <div class="audits__filter">
      <div class="audits__select">
        <UiSelect v-model="filter" :options="filterOptions" :aria-label="t('ops.actions')" size="small" />
      </div>
      <span class="audits__meta">{{ audits.length }} {{ t('ops.auditTotal') }}</span>
    </div>

    <div v-if="loadError" class="audits__state" role="alert">
      <p class="audits__state-text">{{ loadError }}</p>
      <UiButton variant="outline" size="large" @click="load">{{ t('dash.retry') }}</UiButton>
    </div>
    <p v-else-if="loading && audits.length === 0" class="audits__state" aria-busy="true">{{ t('dash.loading') }}</p>
    <p v-else-if="filtered.length === 0" class="audits__state">{{ t('ops.empty') }}</p>
    <ul v-else class="audits__list">
      <li v-for="a in filtered" :key="a.id" class="audits__row">
        <div class="audits__head">
          <strong class="audits__action">{{ a.action }}</strong>
          <span class="audits__meta">{{ a.createdAt }}</span>
        </div>
        <div class="audits__meta">
          {{ a.targetType }} {{ a.targetName }} | {{ a.ip }}
        </div>
        <div v-if="a.detail" class="audits__detail">{{ a.detail }}</div>
      </li>
    </ul>

    <div v-if="totalPages > 1" class="audits__pager">
      <UiButton variant="outline" size="large" :disabled="page <= 1 || loading" @click="goto(page - 1)">
        {{ t('adm.prev') }}
      </UiButton>
      <span class="audits__meta">{{ page }} / {{ totalPages }}</span>
      <UiButton variant="outline" size="large" :disabled="page >= totalPages || loading" @click="goto(page + 1)">
        {{ t('adm.next') }}
      </UiButton>
    </div>
  </div>
</template>

<style scoped>
.audits {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.audits__filter {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-3);
  flex-wrap: wrap;
}

.audits__select {
  width: 12em;
  max-width: 100%;
}

.audits__meta {
  margin: 0;
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

.audits__state {
  margin: 0;
  padding: var(--mc-sp-8) var(--mc-sp-3);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--mc-sp-3);
  text-align: center;
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

/* 错误文案是 <p class="audits__state-text">：样式落在节点本身，不依赖父级 */
.audits__state-text {
  margin: 0;
}

.audits__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.audits__row {
  padding: var(--mc-sp-2) 0;
  border-bottom: 1px solid var(--mc-hairline);
  min-width: 0;
}

.audits__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--mc-sp-2);
  flex-wrap: wrap;
}

/* 日志：允许等宽字体 */
.audits__action {
  font-family: var(--mc-font-mono);
  font-size: var(--mc-fs-sm);
}

.audits__detail {
  margin-top: var(--mc-sp-1);
  font-family: var(--mc-font-mono);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
  overflow-wrap: anywhere;
}

.audits__pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--mc-sp-2);
}
</style>