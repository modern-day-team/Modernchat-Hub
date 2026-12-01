<script setup lang="ts">
/**
 * 概览：健康总览，四块统计卡 + 一条健康分布（不做装饰，强调只给「异常」与主数字）。
 * 空态（无服务）由页面用 CTA 卡片承担，这里在无数据时不渲染分布条。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ServiceInstance } from '@/types'
import { healthCounts, healthPercent } from './health-stats'

const props = defineProps<{ instances: ServiceInstance[] }>()

const { t } = useI18n()

const counts = computed(() => healthCounts(props.instances))
const pct = computed(() => healthPercent(counts.value))

const legend = computed(() => [
  { key: 'ok', label: t('dash.healthy'), n: counts.value.ok, pct: pct.value.ok },
  { key: 'fail', label: t('dash.abnormal'), n: counts.value.fail, pct: pct.value.fail },
  { key: 'unknown', label: t('dash.unknown'), n: counts.value.unknown, pct: pct.value.unknown },
])

const ariaLabel = computed(
  () =>
    `${t('dash.healthDist')} | ${t('dash.healthy')} ${counts.value.ok} | ${t('dash.abnormal')} ${counts.value.fail} | ${t('dash.unknown')} ${counts.value.unknown}`,
)
</script>

<template>
  <section class="health mc-stack mc-stack--wide" :aria-label="t('dash.healthDist')">
    <div class="health__stats">
      <div class="mc-stat">
        <div class="mc-stat__value">{{ counts.total }}</div>
        <div class="mc-stat__label">{{ t('dash.total') }}</div>
      </div>
      <div class="mc-stat mc-stat--ok">
        <div class="mc-stat__value">{{ counts.ok }}</div>
        <div class="mc-stat__label">{{ t('dash.healthy') }}</div>
      </div>
      <div class="mc-stat" :class="{ 'mc-stat--danger': counts.fail > 0 }">
        <div class="mc-stat__value">{{ counts.fail }}</div>
        <div class="mc-stat__label">{{ t('dash.abnormal') }}</div>
      </div>
      <div class="mc-stat">
        <div class="mc-stat__value">{{ counts.unknown }}</div>
        <div class="mc-stat__label">{{ t('dash.unknown') }}</div>
      </div>
    </div>

    <div v-if="counts.total > 0" class="mc-panel health__dist">
      <div class="health__head">
        <span class="health__label">{{ t('dash.healthDist') }}</span>
        <span class="health__enabled">
          {{ t('dash.enabled', { n: counts.enabled }) }} | {{ t('dash.disabled', { n: counts.disabled }) }}
        </span>
      </div>
      <div class="health__bar" role="img" :aria-label="ariaLabel">
        <div class="health__seg is-ok" :style="{ width: pct.ok + '%' }" />
        <div class="health__seg is-fail" :style="{ width: pct.fail + '%' }" />
        <div class="health__seg is-unknown" :style="{ width: pct.unknown + '%' }" />
      </div>
      <ul class="health__legend">
        <li v-for="item in legend" :key="item.key">
          <span class="health__dot" :class="`is-${item.key}`" aria-hidden="true" />
          <span>{{ item.label }}</span>
          <strong class="health__n">{{ item.n }}</strong>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.health {
  min-width: 0;
}

/* 统计卡：窄屏两列、≥640 四列；任何主区宽度都不溢出 */
.health__stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--mc-gutter-y) var(--mc-gutter);
}

@media (min-width: 640px) {
  .health__stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

.health__dist {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
  padding: var(--mc-sp-4) var(--mc-sp-5);
}

.health__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--mc-sp-2);
}

.health__label {
  font-size: var(--mc-fs-body);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.health__enabled {
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

.health__bar {
  display: flex;
  height: var(--mc-sp-2);
  border-radius: var(--mc-radius-pill);
  overflow: hidden;
  background: var(--td-bg-color-secondarycontainer);
}

.health__seg {
  height: 100%;
  transition: width var(--mc-dur-slow) var(--mc-ease-out);
}

.health__seg.is-ok,
.health__dot.is-ok {
  background: var(--td-success-color);
}

.health__seg.is-fail,
.health__dot.is-fail {
  background: var(--td-error-color);
}

.health__seg.is-unknown,
.health__dot.is-unknown {
  background: var(--td-text-color-placeholder);
}

.health__legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--mc-sp-1) var(--mc-sp-4);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

.health__legend li {
  display: inline-flex;
  align-items: center;
  gap: var(--mc-sp-1);
}

.health__dot {
  width: var(--mc-sp-2);
  height: var(--mc-sp-2);
  border-radius: 50%;
  flex-shrink: 0;
}

.health__n {
  font-variant-numeric: tabular-nums;
  color: var(--td-text-color-primary);
}

@media (prefers-reduced-motion: reduce) {
  .health__seg {
    transition: none;
  }
}
</style>