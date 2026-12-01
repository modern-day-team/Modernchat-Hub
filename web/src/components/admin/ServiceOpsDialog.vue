<script setup lang="ts">
/**
 * 远程运营（外壳）：四个页签各自独立加载 / 空 / 错误 + 重试，危险的全局下架 / 公告
 * 与重置类动作在各自面板内先确认（DialogPlugin.confirm）。
 *
 * 切页签用 .mc-dtabs（main.css），不再手写 active 类按钮组。
 * WAI-ARIA Tabs 完整语义：每个 tab 的 aria-controls 指向真实 tabpanel（aria-labelledby 回指），
 * 方向键 / Home / End 切换并让焦点跟随（见 components/ops/tabs.ts）。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import UiDialog from '@/components/ui/UiDialog.vue'
import { nextTabOnKey, panelId, tabId, type OpsTabKey } from '@/components/ops/tabs'
import type { ServiceInstance } from '@/types'
import AnnouncePanel from './AnnouncePanel.vue'
import AuditsPanel from './AuditsPanel.vue'
import PluginsPanel from './PluginsPanel.vue'
import SettingsJsonPanel from './SettingsJsonPanel.vue'

type Tab = OpsTabKey

const props = withDefaults(
  defineProps<{
    visible?: boolean
    instance?: ServiceInstance | null
  }>(),
  { visible: false, instance: null },
)

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

const { t } = useI18n()

const tab = ref<Tab>('plugins')
const session = ref(0)
// 弹窗同时只有一个实例（同一时刻最多打开一个），id 用固定前缀即可
const tid = tabId
const pid = panelId
const tabEls = ref<Partial<Record<Tab, HTMLElement | null>>>({})

const tabs = computed(() => [
  { key: 'plugins' as const, label: t('ops.plugins') },
  { key: 'announce' as const, label: t('ops.announce') },
  { key: 'audits' as const, label: t('ops.audits') },
  { key: 'settings' as const, label: t('ops.settings') },
])

const header = computed(() => `${t('ops.title')} | ${props.instance?.name ?? ''}`)
// 模板里每个页签都有对应的 tabpanel（id 与 aria-controls 成对）；只渲染当前页签的内容，
// 这样切换页签才真正重新加载数据（session 每次打开弹窗 +1）。
const serviceId = computed(() => props.instance?.id ?? 0)

watch(
  () => props.visible,
  (v) => {
    if (!v) return
    tab.value = 'plugins'
    session.value += 1
  },
  { immediate: true },
)

function setTabEl(k: Tab, el: unknown) {
  tabEls.value[k] = (el as HTMLElement | null) ?? null
}

function select(k: Tab, focus = false) {
  tab.value = k
  if (focus) void nextTick(() => tabEls.value[k]?.focus())
}

function onTabKey(e: KeyboardEvent) {
  const next = nextTabOnKey(tab.value, e.key)
  if (!next) return
  e.preventDefault()
  select(next, true)
}

function close() {
  emit('update:visible', false)
}
</script>

<template>
  <UiDialog :visible="visible" :header="header" :width="'min(880px, 100%)'" :footer="false" @update:visible="close">
    <div v-if="instance" class="mc-dtabs">
      <div class="mc-dtabs__bar" role="tablist" :aria-label="t('ops.title')">
        <button
          v-for="item in tabs"
          :key="item.key"
          :ref="(el) => setTabEl(item.key, el)"
          type="button"
          role="tab"
          class="mc-dtabs__item"
          :class="{ 'is-active': tab === item.key }"
          :aria-selected="tab === item.key"
          :tabindex="tab === item.key ? 0 : -1"
          :id="tid(item.key)"
          :aria-controls="pid(item.key)"
          @click="select(item.key)"
          @keydown="onTabKey"
        >
          {{ item.label }}
        </button>
      </div>
      <div
        v-for="item in tabs"
        v-show="tab === item.key"
        :id="pid(item.key)"
        :key="item.key"
        class="mc-dtabs__body"
        role="tabpanel"
        tabindex="0"
        :aria-labelledby="tid(item.key)"
      >
        <div v-if="tab === item.key" class="ops-panel">
          <PluginsPanel v-if="item.key === 'plugins'" :service-id="serviceId" :session="session" />
          <AnnouncePanel v-else-if="item.key === 'announce'" :service-id="serviceId" :session="session" />
          <AuditsPanel v-else-if="item.key === 'audits'" :service-id="serviceId" :session="session" />
          <SettingsJsonPanel v-else :service-id="serviceId" :session="session" />
        </div>
      </div>
    </div>
  </UiDialog>
</template>

<style scoped>
.mc-dtabs__body:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: 2px;
  border-radius: var(--mc-radius-sm);
}

.ops-panel {
  min-width: 0;
}
</style>
