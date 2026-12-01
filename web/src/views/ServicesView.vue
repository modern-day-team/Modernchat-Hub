<script setup lang="ts">
/**
 * 服务管理页（装配）：把头栏、三态卡片网格、表单 / 更新 / 管理与运营弹窗拼起来。
 * 卡片渲染只有一份（ServiceCard）；删除确认只有一条出口（DialogPlugin.confirm, danger）。
 */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { DialogPlugin, MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import ServiceAdminDialog from '@/components/admin/ServiceAdminDialog.vue'
import ServiceOpsDialog from '@/components/admin/ServiceOpsDialog.vue'
import ServiceCard from '@/components/services/ServiceCard.vue'
import ServiceFormDialog from '@/components/services/ServiceFormDialog.vue'
import ServiceGridState from '@/components/services/ServiceGridState.vue'
import ServiceUpdateDialog from '@/components/services/ServiceUpdateDialog.vue'
import { canAdmin, canUpdate } from '@/components/services/service-meta'
import { useInstancesStore } from '@/stores/instances'
import type { ServiceInstance } from '@/types'

const { t } = useI18n()
const instances = useInstancesStore()

const loaded = ref(false)
const loadError = ref('')
const checkingId = ref<number | null>(null)

/** 首次进入用缓存（有就不再请求）；retryFromUser 为「重试」按钮，强制刷新 */
async function load(retryFromUser = false) {
  loadError.value = ''
  try {
    await instances.ensureLoaded(retryFromUser)
  } catch (e) {
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    loaded.value = true
  }
}

onMounted(load)

// ── 行内探测 ──
async function checkRow(inst: ServiceInstance) {
  if (checkingId.value !== null) return
  checkingId.value = inst.id
  try {
    const r = await instances.check(inst.id)
    if (r.lastStatus === 'ok') MessagePlugin.success(t('svc.checkedOk'))
    else MessagePlugin.warning(t('svc.checkedFail'))
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    checkingId.value = null
  }
}

// ── 新增 / 编辑 ──
const formVisible = ref(false)
const editing = ref<ServiceInstance | null>(null)

function openCreate() {
  editing.value = null
  formVisible.value = true
}

function openEdit(inst: ServiceInstance) {
  editing.value = inst
  formVisible.value = true
}

async function onSaved(_inst: ServiceInstance, created: boolean) {
  await load(true)
  MessagePlugin.success(created ? t('svc.created') : t('svc.updated'))
}

// ── 删除：唯一出口 = DialogPlugin.confirm(danger) ──
function askDelete(inst: ServiceInstance) {
  const handle = DialogPlugin.confirm({
    header: t('svc.deleteTitle'),
    body: t('svc.deleteMsg', { name: inst.name }),
    theme: 'danger',
    confirmBtn: { content: t('svc.rowDelete'), theme: 'danger' },
    cancelBtn: t('common.cancel'),
    async onConfirm() {
      try {
        await instances.remove(inst.id)
        MessagePlugin.success(t('svc.deleted'))
        handle.destroy()
        await load(true)
      } catch (e) {
        MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
      }
    },
  })
}

// ── 更新 / 管理 / 运营 ──
const updateTarget = ref<ServiceInstance | null>(null)
const adminTarget = ref<ServiceInstance | null>(null)
const opsTarget = ref<ServiceInstance | null>(null)
</script>

<template>
  <div class="mc-page mc-page--wide">
    <div class="mc-page-head">
      <div>
        <h1 class="mc-page-head__title">{{ t('svc.title') }}</h1>
        <p class="mc-page-head__desc">{{ t('svc.subtitle') }}</p>
      </div>
      <div class="mc-page-head__actions">
        <UiButton theme="primary" size="large" @click="openCreate">{{ t('svc.add') }}</UiButton>
      </div>
    </div>

    <ServiceGridState
      :loading="!loaded || instances.loading"
      :error="loadError"
      :has-items="instances.list.length > 0"
      :empty-title="t('svc.emptyTitle')"
      :empty-hint="t('svc.emptyHint')"
      :empty-action="t('svc.emptyAction')"
      :loading-text="t('svc.loading')"
      :retry-text="t('dash.retry')"
      @retry="load(true)"
      @create="openCreate"
    >
      <ServiceCard
        v-for="inst in instances.list"
        :key="inst.id"
        :instance="inst"
        :checking="checkingId === inst.id"
        :can-update="canUpdate(inst.kind)"
        :can-admin="canAdmin(inst.kind)"
        @check="checkRow"
        @edit="openEdit"
        @delete="askDelete"
        @update="updateTarget = $event"
        @admin="adminTarget = $event"
        @ops="opsTarget = $event"
      />
    </ServiceGridState>

    <ServiceFormDialog
      :visible="formVisible"
      :instance="editing"
      @update:visible="formVisible = $event"
      @saved="onSaved"
      @failed="() => undefined"
    />
    <ServiceUpdateDialog
      :visible="updateTarget !== null"
      :instance="updateTarget"
      @update:visible="(v: boolean) => { if (!v) updateTarget = null }"
    />
    <ServiceAdminDialog
      :visible="adminTarget !== null"
      :instance="adminTarget"
      @update:visible="(v: boolean) => { if (!v) adminTarget = null }"
    />
    <ServiceOpsDialog
      :visible="opsTarget !== null"
      :instance="opsTarget"
      @update:visible="(v: boolean) => { if (!v) opsTarget = null }"
    />
  </div>
</template>