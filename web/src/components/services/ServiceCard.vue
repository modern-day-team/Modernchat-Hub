<script setup lang="ts">
/**
 * 服务实例卡片 —— 全站唯一的服务渲染件。
 *
 * - 服务管理页：可写（`actions` 默认 true），底部操作区含危险动作「删除」；
 * - 概览页「最近探测」：只读（`:actions="false"`），不再另写一套表格。
 *
 * 危险动作（删除）不由本组件弹确认：抛出 `delete` 事件，由页面统一走
 * DialogPlugin.confirm（danger）——设计准则「危险动作唯一出口」。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import UiButton from '@/components/ui/UiButton.vue'
import UiTag from '@/components/ui/UiTag.vue'
import type { ServiceInstance } from '@/types'
import { absoluteTime, relativeTime, statusTheme } from './service-meta'

const props = withDefaults(
  defineProps<{
    instance: ServiceInstance
    /** 是否渲染操作区（只读态 = false） */
    actions?: boolean
    /** 行内探测中（按钮 loading） */
    checking?: boolean
    /** 支持在线更新（由页面按 kind 判定） */
    canUpdate?: boolean
    /** 支持远程管理 / 运营 */
    canAdmin?: boolean
  }>(),
  { actions: true, checking: false, canUpdate: false, canAdmin: false },
)

const emit = defineEmits<{
  check: [instance: ServiceInstance]
  edit: [instance: ServiceInstance]
  delete: [instance: ServiceInstance]
  update: [instance: ServiceInstance]
  admin: [instance: ServiceInstance]
  ops: [instance: ServiceInstance]
}>()

const { t } = useI18n()

const statusText = computed(() => {
  const s = props.instance.lastStatus
  return s === 'ok' ? t('svc.statusOk') : s === 'fail' ? t('svc.statusFail') : t('svc.statusUnknown')
})

const rel = computed(() => relativeTime(props.instance.lastCheckAt))
const relText = computed(() => {
  const r = rel.value
  if (r.absolute) return r.absolute
  if (!r.key) return ''
  return r.n === undefined ? t(r.key) : t(r.key, { n: r.n })
})
const absTime = computed(() => absoluteTime(props.instance.lastCheckAt))
const version = computed(() => props.instance.lastVersion || t('svc.notProbed'))
</script>

<template>
  <article class="svc-card mc-panel" :aria-label="instance.name">
    <header class="svc-card__head">
      <div class="svc-card__title-wrap">
        <h3 class="svc-card__title" :title="instance.name">{{ instance.name }}</h3>
        <UiTag v-if="instance.kind !== 'generic'" theme="primary" variant="outline" size="small">
          {{ instance.kind }}
        </UiTag>
        <UiTag v-if="!instance.enabled" theme="default" size="small">{{ t('svc.disabledTag') }}</UiTag>
      </div>
      <UiTag :theme="statusTheme(instance.lastStatus)">{{ statusText }}</UiTag>
    </header>

    <dl class="svc-card__body">
      <div class="svc-card__row">
        <dt>{{ t('svc.baseUrl') }}</dt>
        <dd class="svc-card__url">{{ instance.baseUrl }}</dd>
      </div>
      <div class="svc-card__row">
        <dt>{{ t('svc.version') }}</dt>
        <dd>{{ version }}</dd>
      </div>
      <div class="svc-card__row">
        <dt>{{ t('svc.lastCheck') }}</dt>
        <dd :title="absTime">{{ relText }}</dd>
      </div>
    </dl>

    <p v-if="instance.note" class="svc-card__note">{{ instance.note }}</p>

    <footer v-if="actions" class="svc-card__ops">
      <UiButton variant="outline" size="large" :loading="checking" :disabled="checking" @click="emit('check', instance)">
        {{ checking ? t('svc.checking') : t('svc.check') }}
      </UiButton>
      <UiButton v-if="canUpdate" variant="text" theme="primary" size="large" @click="emit('update', instance)">
        {{ t('svc.rowUpdate') }}
      </UiButton>
      <UiButton v-if="canAdmin" variant="text" theme="primary" size="large" @click="emit('admin', instance)">
        {{ t('svc.rowAdmin') }}
      </UiButton>
      <UiButton v-if="canAdmin" variant="text" theme="primary" size="large" @click="emit('ops', instance)">
        {{ t('svc.rowOps') }}
      </UiButton>
      <div class="svc-card__ops-right">
        <UiButton variant="text" size="large" @click="emit('edit', instance)">{{ t('svc.rowEdit') }}</UiButton>
        <UiButton variant="text" theme="danger" size="large" @click="emit('delete', instance)">
          {{ t('svc.rowDelete') }}
        </UiButton>
      </div>
    </footer>
  </article>
</template>

<style scoped>
.svc-card {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-3);
  padding: var(--mc-sp-4);
  min-width: 0;
  transition:
    border-color var(--mc-dur-instant) var(--mc-ease-out),
    box-shadow var(--mc-dur-instant) var(--mc-ease-out);
}

.svc-card:hover {
  border-color: var(--mc-brand-ring);
  box-shadow: var(--mc-elev-2);
}

.svc-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.svc-card__title-wrap {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.svc-card__title {
  margin: 0;
  min-width: 0;
  font-size: var(--mc-fs-title);
  font-weight: 600;
  line-height: var(--mc-lh-snug);
  color: var(--td-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.svc-card__body {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1);
  font-size: var(--mc-fs-sm);
}

.svc-card__row {
  display: flex;
  align-items: baseline;
  gap: var(--mc-sp-3);
  min-width: 0;
}

.svc-card__row dt {
  flex-shrink: 0;
  width: 4.5em;
  color: var(--td-text-color-secondary);
}

.svc-card__row dd {
  margin: 0;
  min-width: 0;
  flex: 1;
  color: var(--td-text-color-primary);
  overflow-wrap: anywhere;
}

/* URL 属于数据而非文案：不换等宽字体（等宽只给日志 / 凭据 / 代码） */
.svc-card__url {
  color: var(--td-text-color-secondary);
}

.svc-card__note {
  margin: 0;
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-bg-color-page);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.svc-card__ops {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--mc-sp-1);
  padding-top: var(--mc-sp-2);
  border-top: 1px solid var(--mc-hairline);
}

.svc-card__ops-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: var(--mc-sp-1);
}

@media (prefers-reduced-motion: reduce) {
  .svc-card,
  .svc-card:hover {
    transition: none;
  }
}
</style>