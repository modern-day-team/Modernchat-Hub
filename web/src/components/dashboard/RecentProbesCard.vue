<script setup lang="ts">
/**
 * 概览：最近探测，一条「最新探测时间 / 批量探测汇总」的数据卡片，
 * 下挂服务卡片（ServiceCard 只读态）。排序按最近探测时间倒序。
 *
 * 不再另写一套表格（原 DashboardView.vue:208–235）——服务只有一种渲染。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import ServiceCard from '@/components/services/ServiceCard.vue'
import { relativeTime } from '@/components/services/service-meta'
import type { ProbeAllResultSummary, ServiceInstance } from '@/types'

const props = withDefaults(
  defineProps<{
    instances: ServiceInstance[]
    /** 最近一次批量探测汇总（没有批量探测时为 null） */
    summary?: ProbeAllResultSummary | null
    /** 展示条数上限 */
    limit?: number
  }>(),
  { summary: null, limit: 4 },
)

const { t } = useI18n()

const sorted = computed(() =>
  [...props.instances]
    .sort((a, b) => (new Date(b.lastCheckAt ?? 0).getTime() || 0) - (new Date(a.lastCheckAt ?? 0).getTime() || 0))
    .slice(0, props.limit),
)

/** 最新探测时间（所有服务里最近的一次） */
const latest = computed(() => {
  let at = ''
  let ms = 0
  for (const i of props.instances) {
    if (!i.lastCheckAt) continue
    const v = new Date(i.lastCheckAt).getTime()
    if (!Number.isNaN(v) && v > ms) {
      ms = v
      at = i.lastCheckAt
    }
  }
  return at
})

const latestText = computed(() => {
  if (!latest.value) return t('dash.none')
  const r = relativeTime(latest.value)
  if (r.absolute) return r.absolute
  return r.n === undefined ? t(r.key) : t(r.key, { n: r.n })
})

const summaryText = computed(() =>
  props.summary ? t('dash.checkAllDone', { ok: props.summary.ok, fail: props.summary.fail }) : '',
)
</script>

<template>
  <section class="recent mc-stack mc-stack--wide" :aria-label="t('dash.recentTitle')">
    <div class="mc-panel recent__head">
      <div class="recent__head-main">
        <span class="recent__label">{{ t('dash.lastCheck') }}</span>
        <span class="recent__value">{{ latestText }}</span>
      </div>
      <span v-if="summaryText" class="recent__summary">{{ summaryText }}</span>
    </div>

    <div class="recent__grid svc-cols">
      <ServiceCard v-for="inst in sorted" :key="inst.id" :instance="inst" :actions="false" />
    </div>
  </section>
</template>

<style scoped>
.recent {
  min-width: 0;
}

.recent__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--mc-sp-1) var(--mc-sp-4);
  padding: var(--mc-sp-3) var(--mc-sp-5);
}

.recent__head-main {
  display: flex;
  align-items: baseline;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.recent__label {
  font-size: var(--mc-fs-body);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.recent__value {
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
  overflow-wrap: anywhere;
}

.recent__summary {
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

/* 卡片断点走 .svc-cols（与 ServiceGridState 共用同一份定义，避免两处漂移） */
</style>