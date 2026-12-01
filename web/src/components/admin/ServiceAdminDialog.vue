<script setup lang="ts">
/**
 * 远程管理（外壳）：概览统计 + 用户管理，经后端 adapter 代理目标服务站长 API。
 *
 * - 危险动作统一出口：强制下线 / 重置密码 → DialogPlugin.confirm(danger)；
 *   封禁 → BanUserDialog（表单）+ 其自身的危险确认按钮；
 *   重置结果 → DialogPlugin.alert（一次性明文只展示这一次，不落库不进日志）。
 * - 统计与用户列表各自有加载 / 错误态；用户列表可重试。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { DialogPlugin, MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import type { ServiceInstance, TargetAdminStats, TargetAdminUser } from '@/types'
import AdminStatsCards from './AdminStatsCards.vue'
import AdminUsersPanel from './AdminUsersPanel.vue'
import BanUserDialog from './BanUserDialog.vue'

const props = withDefaults(
  defineProps<{
    visible?: boolean
    instance?: ServiceInstance | null
  }>(),
  { visible: false, instance: null },
)

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

const { t } = useI18n()

const stats = ref<TargetAdminStats | null>(null)
const statsLoading = ref(false)
const statsError = ref('')
/** 每次打开递增：用户面板据此重置筛选与页码 */
const session = ref(0)
const banTarget = ref<TargetAdminUser | null>(null)

const title = computed(() => `${t('adm.title')} | ${props.instance?.name ?? ''}`)
const serviceId = computed(() => props.instance?.id ?? 0)

async function loadStats() {
  if (!props.instance) return
  statsLoading.value = true
  statsError.value = ''
  try {
    stats.value = await servicesApi.adminStats(props.instance.id)
  } catch (e) {
    stats.value = null
    statsError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    statsLoading.value = false
  }
}

watch(
  () => props.visible,
  (v) => {
    if (!v) return
    stats.value = null
    statsError.value = ''
    session.value += 1
    void loadStats()
  },
  { immediate: true },
)

function close() {
  emit('update:visible', false)
}

// ── 封禁：表单弹窗；提交由外壳执行 ──
function openBan(u: TargetAdminUser) {
  banTarget.value = u
}

async function submitBan(payload: { days: number; reason?: string }): Promise<true | { error: string }> {
  const target = banTarget.value
  if (!target || !props.instance) return { error: t('svc.failed') }
  try {
    await servicesApi.adminBan(props.instance.id, target.id, payload)
    MessagePlugin.success(t('adm.banDone', { name: target.username }))
    void loadStats()
    return true
  } catch (e) {
    return { error: e instanceof ApiError ? e.message : t('svc.failed') }
  }
}

// ── 强制下线：危险确认 ──
// 先取出服务 id：异步确认期间弹窗可能被关闭（instance 变 null），不能再用 props
function askKick(u: TargetAdminUser) {
  const id = props.instance?.id
  if (id === undefined) return
  const handle = DialogPlugin.confirm({
    header: t('adm.kickTitle'),
    body: t('adm.kickMsg', { name: u.username }),
    theme: 'danger',
    confirmBtn: { content: t('adm.kick'), theme: 'danger' },
    cancelBtn: t('common.cancel'),
    async onConfirm() {
      try {
        const r = await servicesApi.adminKick(id, u.id)
        MessagePlugin.success(
          r.wasOnline ? t('adm.kickedOnline', { name: u.username }) : t('adm.kickedOffline', { name: u.username }),
        )
        handle.destroy()
      } catch (e) {
        MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
      }
    },
  })
}

// ── 重置密码：危险确认 → 结果用 alert 展示（一次性明文） ──
function askReset(u: TargetAdminUser) {
  const id = props.instance?.id
  if (id === undefined) return
  const handle = DialogPlugin.confirm({
    header: t('adm.resetConfirmTitle'),
    body: t('adm.resetConfirmMsg', { name: u.username }),
    theme: 'danger',
    confirmBtn: { content: t('adm.resetPwd'), theme: 'danger' },
    cancelBtn: t('common.cancel'),
    async onConfirm() {
      try {
        const r = await servicesApi.adminResetPassword(id, u.id)
        handle.destroy()
        DialogPlugin.alert({
          header: t('adm.resetTitle'),
          body: t('adm.resetResult', { name: u.username, password: r.newPassword }),
          confirmBtn: { content: t('common.confirm') },
        })
      } catch (e) {
        MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
      }
    },
  })
}

function onUsersChanged() {
  void loadStats()
}
</script>

<template>
  <UiDialog :visible="visible" :header="title" :width="'min(880px, 100%)'" :footer="false" @update:visible="close">
    <div v-if="instance" class="adm mc-stack mc-stack--wide">
      <div v-if="statsError" class="adm__error" role="alert">
        <p>{{ statsError }}</p>
        <UiButton variant="outline" size="large" @click="loadStats">{{ t('dash.retry') }}</UiButton>
      </div>
      <AdminStatsCards v-else :stats="stats" :loading="statsLoading" />

      <AdminUsersPanel
        :service-id="serviceId"
        :session="session"
        @ban="openBan"
        @kick="askKick"
        @reset="askReset"
        @changed="onUsersChanged"
      />
    </div>
  </UiDialog>

  <BanUserDialog
    :visible="banTarget !== null"
    :user="banTarget"
    :submit="submitBan"
    @update:visible="(v: boolean) => { if (!v) banTarget = null }"
  />
</template>

<style scoped>
.adm {
  min-width: 0;
}

.adm__error {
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
}

.adm__error p {
  margin: 0;
}
</style>