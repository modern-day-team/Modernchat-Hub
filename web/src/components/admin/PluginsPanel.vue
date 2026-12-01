<script setup lang="ts">
/**
 * 运营：插件，列表 + 全局下架 / 恢复。
 * 全局下架影响所有安装者（危险）→ DialogPlugin.confirm(danger)；恢复是恢复性动作，直接执行。
 * 加载中 / 空 / 错误（可重试）三态齐全。
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { DialogPlugin, MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import UiTag from '@/components/ui/UiTag.vue'
import type { TargetAdminPlugin } from '@/types'

const props = defineProps<{
  serviceId: number
  /** 打开面板时递增（外壳用它触发首次加载与刷新） */
  session: number
}>()

const { t } = useI18n()

const plugins = ref<TargetAdminPlugin[]>([])
const total = ref(0)
const loading = ref(false)
const loadError = ref('')
const busy = ref(false)

async function load() {
  if (!props.serviceId) return
  loading.value = true
  loadError.value = ''
  try {
    const p = await servicesApi.adminPlugins(props.serviceId, 1, 100)
    plugins.value = p.plugins ?? []
    total.value = p.total
  } catch (e) {
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    loading.value = false
  }
}

watch(() => props.session, load, { immediate: true })

async function setDisabled(p: TargetAdminPlugin, disabled: boolean) {
  if (busy.value) return
  busy.value = true
  try {
    const r = await servicesApi.adminSetPlugin(props.serviceId, p.name, disabled)
    MessagePlugin.success(t('ops.pluginDone', { name: p.name, count: r.affected }))
    await load()
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    busy.value = false
  }
}

function askToggle(p: TargetAdminPlugin) {
  if (!p.globalDisabled) {
    // 全局下架：影响所有安装者
    const handle = DialogPlugin.confirm({
      header: t('ops.disableTitle'),
      body: t('ops.disableMsg', { name: p.name, count: p.installCount }),
      theme: 'danger',
      confirmBtn: { content: t('ops.disable'), theme: 'danger' },
      cancelBtn: t('common.cancel'),
      async onConfirm() {
        await setDisabled(p, true)
        handle.destroy()
      },
    })
    return
  }
  void setDisabled(p, false)
}

defineExpose({ refresh: load })
</script>

<template>
  <div class="plugins">
    <div v-if="loadError" class="plugins__state" role="alert">
      <p class="plugins__state-text">{{ loadError }}</p>
      <UiButton variant="outline" size="large" @click="load">{{ t('dash.retry') }}</UiButton>
    </div>
    <p v-else-if="loading && plugins.length === 0" class="plugins__state" aria-busy="true">{{ t('dash.loading') }}</p>
    <p v-else-if="plugins.length === 0" class="plugins__state">{{ t('ops.empty') }}</p>
    <ul v-else class="plugins__list">
      <li v-for="p in plugins" :key="p.name" class="plugins__row">
        <div class="plugins__main">
          <div class="plugins__name">{{ p.name }}</div>
          <div class="plugins__meta">
            v{{ p.version }} | {{ p.installCount }} {{ t('ops.installs') }} | {{ t('ops.enabledCount', { n: p.enabledCount }) }}
          </div>
        </div>
        <UiTag :theme="p.globalDisabled ? 'default' : 'success'" size="small">
          {{ p.globalDisabled ? t('ops.disabled') : t('ops.enabled') }}
        </UiTag>
        <UiButton
          variant="outline"
          :theme="p.globalDisabled ? 'default' : 'danger'"
          size="large"
          :disabled="busy"
          @click="askToggle(p)"
        >
          {{ p.globalDisabled ? t('ops.restore') : t('ops.disable') }}
        </UiButton>
      </li>
    </ul>
    <p v-if="total > plugins.length" class="plugins__meta">
      {{ t('adm.totalN', { n: plugins.length }) }} / {{ total }}
    </p>
  </div>
</template>

<style scoped>
.plugins {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.plugins__state {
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

/* 错误文案是 <p class="plugins__state-text">：样式落在节点本身，不依赖父级 */
.plugins__state-text {
  margin: 0;
}

.plugins__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.plugins__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mc-sp-3);
  flex-wrap: wrap;
  padding: var(--mc-sp-2) 0;
  border-bottom: 1px solid var(--mc-hairline);
}

.plugins__main {
  flex: 1 1 10em;
  min-width: 0;
}

.plugins__name {
  font-weight: 600;
  overflow-wrap: anywhere;
}

.plugins__meta {
  margin: 0;
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}
</style>