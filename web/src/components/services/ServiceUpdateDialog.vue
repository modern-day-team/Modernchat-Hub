<script setup lang="ts">
/**
 * 更新管理弹窗：经后端 adapter 代理目标服务的在线更新。
 *
 * - 打开期间每 3s 轮询状态（关闭即停，重复打开不叠加定时器）；
 * - 加载失败 → 面板内错误 + 重试（不再只 toast 后留白）；
 * - 「开始更新」是危险动作：先 DialogPlugin.confirm（danger），并提示「进行中不可重复」。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { DialogPlugin, MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiTag from '@/components/ui/UiTag.vue'
import type { ServiceInstance, UpdateCheck, UpdateStatus } from '@/types'
import { updateModeKey } from './service-meta'

const props = withDefaults(
  defineProps<{
    visible?: boolean
    instance?: ServiceInstance | null
  }>(),
  { visible: false, instance: null },
)

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

const { t } = useI18n()

const status = ref<UpdateStatus | null>(null)
const check = ref<UpdateCheck | null>(null)
const loading = ref(false)
const loadError = ref('')
const checking = ref(false)
const starting = ref(false)
let timer: ReturnType<typeof setInterval> | null = null

const modeText = computed(() => {
  const m = status.value?.mode
  if (!m) return ''
  const key = updateModeKey(m)
  return key ? t(key) : m
})

const statusTag = computed(() => {
  const s = status.value
  if (!s) return { theme: 'default' as const, text: '' }
  if (!s.available) return { theme: 'default' as const, text: t('upd.unsupportedShort') }
  return s.busy ? { theme: 'warning' as const, text: t('upd.busy') } : { theme: 'success' as const, text: t('upd.idle') }
})

function stopPolling() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

async function load() {
  if (!props.instance) return
  loading.value = true
  loadError.value = ''
  try {
    status.value = await servicesApi.updateStatus(props.instance.id)
  } catch (e) {
    status.value = null
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    loading.value = false
  }
}

/** 轮询：失败不覆盖已有状态（避免每 3s 闪一次错误），只在首次加载用错误态 */
async function poll() {
  if (!props.instance) return
  try {
    status.value = await servicesApi.updateStatus(props.instance.id)
    loadError.value = ''
  } catch {
    /* 轮询期间的瞬时失败静默：下一次轮询会恢复；用户可手动「刷新」 */
  }
}

watch(
  () => props.visible,
  (v) => {
    stopPolling()
    if (v) {
      status.value = null
      check.value = null
      loadError.value = ''
      void load()
      timer = setInterval(() => void poll(), 3000)
    }
  },
  // 打开时就处于可见状态（父组件 v-if 挂载本组件）时也要拉一次
  { immediate: true },
)

onBeforeUnmount(stopPolling)

async function doCheck() {
  if (!props.instance || checking.value) return
  checking.value = true
  loadError.value = ''
  try {
    check.value = await servicesApi.updateCheck(props.instance.id)
  } catch (e) {
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    checking.value = false
  }
}

/** 开始更新：先确认（danger），确认中按钮保持 loading，成功后立刻刷新状态 */
function confirmStart() {
  if (!props.instance || starting.value) return
  const inst = props.instance
  const handle = DialogPlugin.confirm({
    header: t('upd.startTitle'),
    body: t('upd.startMsg', { name: inst.name }),
    theme: 'danger',
    confirmBtn: { content: t('upd.start'), theme: 'danger' },
    cancelBtn: t('common.cancel'),
    async onConfirm() {
      starting.value = true
      try {
        await servicesApi.updateStart(inst.id)
        MessagePlugin.success(t('upd.started'))
        await load()
        handle.destroy()
      } catch (e) {
        MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
      } finally {
        starting.value = false
      }
    },
  })
}

function close() {
  stopPolling()
  emit('update:visible', false)
}
</script>

<template>
  <UiDialog :visible="visible" :header="t('upd.title')" :width="'min(560px, 100%)'" :footer="false" @update:visible="close">
    <div v-if="instance" class="upd mc-stack mc-stack--wide">
      <div class="upd__row">
        <span class="upd__name">{{ instance.name }}</span>
        <UiTag v-if="instance.lastVersion" theme="default" variant="outline" size="small">
          {{ t('svc.version') }} {{ instance.lastVersion }}
        </UiTag>
      </div>

      <!-- 加载失败：就地错误 + 重试 -->
      <div v-if="loadError" class="upd__error" role="alert">
        <p>{{ loadError }}</p>
        <UiButton variant="outline" size="large" @click="load">{{ t('dash.retry') }}</UiButton>
      </div>
      <div v-else-if="loading && !status" class="upd__muted" aria-busy="true">{{ t('dash.loading') }}</div>

      <template v-else-if="status">
        <div class="upd__row">
          <span class="upd__label">{{ t('upd.status') }}</span>
          <UiTag :theme="statusTag.theme" size="small">{{ statusTag.text }}</UiTag>
          <span v-if="modeText" class="upd__muted">{{ modeText }}</span>
        </div>
        <p v-if="status.phase" class="upd__muted upd__phase">{{ status.phase }}</p>
        <div v-if="status.error" class="upd__error" role="alert">
          <p>{{ status.error }}</p>
        </div>

        <div v-if="check" class="upd__check">
          <span>{{ t('upd.current') }}: {{ check.currentVersion || '—' }}</span>
          <span>{{ t('upd.latest') }}: {{ check.latestVersion || '—' }}</span>
          <UiTag :theme="check.updateAvailable ? 'warning' : 'success'" size="small">
            {{ check.updateAvailable ? t('upd.available') : t('upd.upToDate') }}
          </UiTag>
        </div>

        <div v-if="status.lines?.length" class="upd__lines" role="log">
          <div v-for="(line, i) in status.lines" :key="i" class="upd__line">{{ line }}</div>
        </div>

        <div class="upd__ops">
          <UiButton variant="text" size="large" @click="load">{{ t('common.refresh') }}</UiButton>
          <UiButton variant="outline" size="large" :loading="checking" @click="doCheck">{{ t('upd.check') }}</UiButton>
          <UiButton
            theme="primary"
            size="large"
            :loading="starting"
            :disabled="!status.available || status.busy"
            @click="confirmStart"
          >
            {{ t('upd.start') }}
          </UiButton>
        </div>
        <p class="upd__muted">{{ t('upd.hint') }}</p>
      </template>
    </div>
  </UiDialog>
</template>

<style scoped>
.upd {
  min-width: 0;
}

.upd__row {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  flex-wrap: wrap;
  min-width: 0;
}

.upd__name {
  font-size: var(--mc-fs-title);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.upd__label {
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

.upd__muted {
  margin: 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.upd__phase {
  overflow-wrap: anywhere;
}

.upd__error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mc-sp-3);
  flex-wrap: wrap;
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-error-color-1);
  border: 1px solid var(--td-error-color-3);
  color: var(--td-error-color);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  overflow-wrap: anywhere;
}

.upd__error p {
  margin: 0;
}

.upd__check {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-3);
  flex-wrap: wrap;
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
  font-size: var(--mc-fs-body);
}

/* 更新日志是「日志」：唯一允许等宽字体的场景之一 */
.upd__lines {
  max-height: calc(var(--mc-sp-16) * 3);
  overflow: auto;
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-md);
  background: var(--td-bg-color-page);
  font-family: var(--mc-font-mono);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.upd__line {
  white-space: pre-wrap;
  word-break: break-all;
}

.upd__ops {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--mc-sp-2);
}
</style>