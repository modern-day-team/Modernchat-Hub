<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { MessagePlugin } from 'tdesign-vue-next'

import { ApiError } from '@/api/client'
import { servicesApi, type ServiceUpsert } from '@/api'
import UiButton from '@/components/ui/UiButton.vue'
import UiCheckbox from '@/components/ui/UiCheckbox.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiTag from '@/components/ui/UiTag.vue'
import ServiceAdminDialog from '@/components/ServiceAdminDialog.vue'
import ServiceOpsDialog from '@/components/ServiceOpsDialog.vue'
import { useInstancesStore } from '@/stores/instances'
import type { ServiceInstance, UpdateCheck, UpdateStatus } from '@/types'

const { t } = useI18n()
const instances = useInstancesStore()

onMounted(() => {
  void instances.fetchAll()
})

// ── 新增/编辑共用表单弹窗 ──
const dialogVisible = ref(false)
const editing = ref<ServiceInstance | null>(null) // null = 新增
const saving = ref(false)
const form = reactive({
  kind: 'generic',
  name: '',
  baseUrl: '',
  authType: 'none' as 'none' | 'bearer',
  token: '',
  healthPath: '',
  versionPath: '',
  enabled: true,
  note: '',
})

/** 编辑态且已配置过凭据时，token 留空表示保持不变 */
const tokenKeepHint = computed(() => editing.value !== null && editing.value.hasToken)

function openCreate() {
  editing.value = null
  Object.assign(form, {
    kind: 'generic',
    name: '',
    baseUrl: '',
    authType: 'none' as const,
    token: '',
    healthPath: '',
    versionPath: '',
    enabled: true,
    note: '',
  })
  dialogVisible.value = true
}

function openEdit(inst: ServiceInstance) {
  editing.value = inst
  Object.assign(form, {
    kind: inst.kind,
    name: inst.name,
    baseUrl: inst.baseUrl,
    authType: inst.authType,
    token: '', // 永不回填凭据明文
    healthPath: inst.healthPath,
    versionPath: inst.versionPath,
    enabled: inst.enabled,
    note: inst.note ?? '',
  })
  dialogVisible.value = true
}

async function save() {
  if (saving.value) return
  if (!form.name.trim() || !form.baseUrl.trim()) {
    MessagePlugin.warning(t('svc.required'))
    return
  }
  saving.value = true
  const body: ServiceUpsert = {
    kind: form.kind,
    name: form.name,
    baseUrl: form.baseUrl,
    authType: form.authType,
    token: form.token || undefined,
    healthPath: form.healthPath,
    versionPath: form.versionPath,
    enabled: form.enabled,
    note: form.note || undefined,
  }
  try {
    if (editing.value) {
      await instances.update(editing.value.id, body)
      MessagePlugin.success(t('svc.updated'))
    } else {
      await instances.create(body)
      MessagePlugin.success(t('svc.created'))
    }
    dialogVisible.value = false
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    saving.value = false
  }
}

// ── 行内探测 ──
const checkingId = ref<number | null>(null)

// 支持"更新管理"的实例类型：对应后端已注册 Updater 的 adapter（modernchat-new / modernchat-sso）
const updateKinds = ['modernchat-new', 'modernchat-sso']

function canUpdate(kind: string): boolean {
  return updateKinds.includes(kind)
}

async function checkRow(inst: ServiceInstance) {
  checkingId.value = inst.id
  try {
    const r = await instances.check(inst.id)
    MessagePlugin[r.lastStatus === 'ok' ? 'success' : 'warning'](
      r.lastStatus === 'ok' ? t('svc.checkedOk') : t('svc.checkedFail'),
    )
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    checkingId.value = null
  }
}

// ── 删除确认 ──
const deleteTarget = ref<ServiceInstance | null>(null)
const deleting = ref(false)

async function confirmDelete() {
  if (!deleteTarget.value || deleting.value) return
  deleting.value = true
  try {
    await instances.remove(deleteTarget.value.id)
    MessagePlugin.success(t('svc.deleted'))
    deleteTarget.value = null
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    deleting.value = false
  }
}

function statusTheme(s: ServiceInstance['lastStatus']): 'success' | 'danger' | 'default' {
  return s === 'ok' ? 'success' : s === 'fail' ? 'danger' : 'default'
}

function statusText(s: ServiceInstance['lastStatus']) {
  return s === 'ok' ? t('svc.statusOk') : s === 'fail' ? t('svc.statusFail') : t('svc.statusUnknown')
}

function fmtTime(iso?: string) {
  return iso ? new Date(iso).toLocaleString() : t('svc.notProbed')
}

// ── 更新管理（kind 有对应 adapter 时可用，经后端代理目标服务）──
const updTarget = ref<ServiceInstance | null>(null)
const updStatus = ref<UpdateStatus | null>(null)
const updCheck = ref<UpdateCheck | null>(null)
const updChecking = ref(false)
const updStarting = ref(false)
let updTimer: ReturnType<typeof setInterval> | null = null

async function refreshUpdateStatus(id: number) {
  try {
    updStatus.value = await servicesApi.updateStatus(id)
  } catch (e) {
    updStatus.value = null
    if (updTarget.value) MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  }
}

function openUpdate(inst: ServiceInstance) {
  updTarget.value = inst
  updCheck.value = null
  void refreshUpdateStatus(inst.id)
  // 更新任务是异步的：打开期间每 3s 轮询一次状态
  updTimer = setInterval(() => {
    void refreshUpdateStatus(inst.id)
  }, 3000)
}

function closeUpdate() {
  updTarget.value = null
  updStatus.value = null
  updCheck.value = null
  if (updTimer) {
    clearInterval(updTimer)
    updTimer = null
  }
}

onBeforeUnmount(closeUpdate)

async function doCheck() {
  if (!updTarget.value || updChecking.value) return
  updChecking.value = true
  try {
    updCheck.value = await servicesApi.updateCheck(updTarget.value.id)
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    updChecking.value = false
  }
}

async function doStart() {
  if (!updTarget.value || updStarting.value) return
  updStarting.value = true
  try {
    await servicesApi.updateStart(updTarget.value.id)
    MessagePlugin.success(t('upd.started'))
    void refreshUpdateStatus(updTarget.value.id)
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    updStarting.value = false
  }
}

function modeText(mode: string) {
  return mode === 'release' ? t('upd.modeRelease') : mode === 'source' ? t('upd.modeSource') : mode
}

// ── 远程管理（统一管理后台，kind 有对应 adminer 时可用） ──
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
        <UiButton theme="primary" @click="openCreate">{{ t('svc.add') }}</UiButton>
      </div>
    </div>

    <!-- 服务卡片网格 -->
    <div class="svc__grid">
      <!-- 加载中 -->
      <div v-if="instances.loading && instances.list.length === 0" class="svc__loading">
        <span class="svc__spinner" aria-hidden="true" />
        <span>{{ t('svc.loading') }}</span>
      </div>
      <!-- 空态 -->
      <div v-else-if="instances.list.length === 0" class="svc__empty mc-panel">
        <div class="svc__empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14" /></svg>
        </div>
        <h2 class="svc__empty-title">{{ t('svc.emptyTitle') }}</h2>
        <p class="svc__empty-hint">{{ t('svc.emptyHint') }}</p>
        <UiButton theme="primary" @click="openCreate">{{ t('svc.emptyAction') }}</UiButton>
      </div>
      <!-- 卡片网格 -->
      <template v-else>
        <div v-for="inst in instances.list" :key="inst.id" class="svc__card mc-panel">
          <!-- 卡片头：名称 + 状态 -->
          <div class="svc__card-head">
            <div class="svc__card-name">
              <span class="svc__card-title">{{ inst.name }}</span>
              <UiTag v-if="inst.kind !== 'generic'" theme="primary" variant="outline" size="small">{{ inst.kind }}</UiTag>
            </div>
            <UiTag :theme="statusTheme(inst.lastStatus)">{{ statusText(inst.lastStatus) }}</UiTag>
          </div>
          <!-- 卡片体：URL + 鉴权 + 版本 + 探测 -->
          <div class="svc__card-body">
            <div class="svc__card-row">
              <span class="svc__card-label">{{ t('svc.baseUrl') }}</span>
              <span class="svc__card-value svc__url">{{ inst.baseUrl }}</span>
            </div>
            <div class="svc__card-row">
              <span class="svc__card-label">{{ t('svc.authType') }}</span>
              <span class="svc__card-value">
                <UiTag theme="default" variant="outline" size="small">{{ inst.authType === 'bearer' ? t('svc.authBearer') : t('svc.authNone') }}</UiTag>
                <span class="svc__path">{{ inst.healthPath }}</span>
              </span>
            </div>
            <div class="svc__card-row">
              <span class="svc__card-label">{{ t('svc.version') }}</span>
              <span class="svc__card-value">{{ inst.lastVersion || t('svc.notProbed') }}</span>
            </div>
            <div class="svc__card-row">
              <span class="svc__card-label">{{ t('svc.lastCheck') }}</span>
              <span class="svc__card-value">{{ fmtTime(inst.lastCheckAt) }}</span>
            </div>
          </div>
          <!-- 备注 -->
          <div v-if="inst.note" class="svc__note">{{ inst.note }}</div>
          <!-- 卡片操作区 -->
          <div class="svc__card-ops">
            <UiButton variant="outline" size="small" :loading="checkingId === inst.id" @click="checkRow(inst)">
              {{ checkingId === inst.id ? t('svc.checking') : t('svc.check') }}
            </UiButton>
            <UiButton v-if="canUpdate(inst.kind)" variant="text" theme="primary" size="small" @click="openUpdate(inst)">
              {{ t('svc.rowUpdate') }}
            </UiButton>
            <UiButton v-if="inst.kind === 'modernchat-new'" variant="text" theme="primary" size="small" @click="adminTarget = inst">
              {{ t('svc.rowAdmin') }}
            </UiButton>
            <UiButton v-if="inst.kind === 'modernchat-new'" variant="text" theme="primary" size="small" @click="opsTarget = inst">
              {{ t('svc.rowOps') }}
            </UiButton>
            <div class="svc__card-ops-right">
              <UiButton variant="text" size="small" @click="openEdit(inst)">{{ t('svc.rowEdit') }}</UiButton>
              <UiButton variant="text" theme="danger" size="small" @click="deleteTarget = inst">{{ t('svc.rowDelete') }}</UiButton>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- 新增/编辑弹窗 -->
    <UiDialog
      v-model:visible="dialogVisible"
      :header="editing ? t('svc.edit') : t('svc.add')"
      :width="460"
      :confirm-text="t('common.save')"
      :confirm-loading="saving"
      :cancel-text="t('common.cancel')"
      @confirm="save"
    >
      <form class="svc-form" @submit.prevent>
        <div class="svc-form__field">
          <span class="ui-label">{{ t('svc.kind') }}</span>
          <select v-model="form.kind" class="svc-form__select">
            <option value="generic">{{ t('svc.kindGeneric') }}</option>
            <option value="modernchat-new">{{ t('svc.kindModernchatNew') }}</option>
            <option value="modernchat-sso">{{ t('svc.kindModernchatSso') }}</option>
          </select>
          <span class="ui-hint">{{ t('svc.kindHint') }}</span>
        </div>
        <label class="svc-form__field">
          <span class="ui-label">{{ t('svc.name') }}</span>
          <UiInput v-model="form.name" :placeholder="t('svc.namePlaceholder')" :maxlength="30" clearable />
        </label>
        <label class="svc-form__field">
          <span class="ui-label">{{ t('svc.baseUrl') }}</span>
          <UiInput v-model="form.baseUrl" :placeholder="t('svc.baseUrlPlaceholder')" clearable />
        </label>
        <div class="svc-form__field">
          <span class="ui-label">{{ t('svc.authType') }}</span>
          <select v-model="form.authType" class="svc-form__select">
            <option value="none">{{ t('svc.authNone') }}</option>
            <option value="bearer">{{ t('svc.authBearer') }}</option>
          </select>
        </div>
        <label v-if="form.authType === 'bearer'" class="svc-form__field">
          <span class="ui-label">{{ t('svc.token') }}</span>
          <UiInput v-model="form.token" type="password" :placeholder="t('svc.token')" clearable />
          <span class="ui-hint">{{ tokenKeepHint ? t('svc.tokenKeepHint') : t('svc.tokenNewHint') }}</span>
        </label>
        <label class="svc-form__field">
          <span class="ui-label">{{ t('svc.healthPath') }}</span>
          <UiInput v-model="form.healthPath" :placeholder="t('svc.healthPathPlaceholder')" clearable />
        </label>
        <label class="svc-form__field">
          <span class="ui-label">{{ t('svc.versionPath') }}</span>
          <UiInput v-model="form.versionPath" :placeholder="t('svc.versionPathPlaceholder')" clearable />
        </label>
        <div class="svc-form__field">
          <UiCheckbox v-model="form.enabled">{{ t('svc.enabled') }}</UiCheckbox>
        </div>
        <label class="svc-form__field">
          <span class="ui-label">{{ t('svc.note') }}</span>
          <UiInput v-model="form.note" :placeholder="t('svc.notePlaceholder')" clearable />
        </label>
      </form>
    </UiDialog>

    <!-- 删除确认 -->
    <UiDialog
      :visible="deleteTarget !== null"
      :header="t('svc.deleteTitle')"
      :width="380"
      confirm-theme="danger"
      :confirm-text="t('common.confirm')"
      :confirm-loading="deleting"
      :cancel-text="t('common.cancel')"
      @update:visible="(v: boolean) => { if (!v) deleteTarget = null }"
      @confirm="confirmDelete"
      @close="deleteTarget = null"
    >
      {{ deleteTarget ? t('svc.deleteMsg', { name: deleteTarget.name }) : '' }}
    </UiDialog>

    <!-- 更新管理（经后端 adapter 代理目标服务的在线更新） -->
    <UiDialog
      :visible="updTarget !== null"
      :header="t('upd.title')"
      :width="520"
      :footer="false"
      @update:visible="(v: boolean) => { if (!v) closeUpdate() }"
      @close="closeUpdate"
    >
      <div v-if="updTarget" class="upd">
        <div class="upd__row">
          <span class="svc__name">{{ updTarget.name }}</span>
          <UiTag v-if="updTarget.lastVersion" theme="default" variant="outline" size="small">
            {{ t('svc.version') }} {{ updTarget.lastVersion }}
          </UiTag>
        </div>
        <div class="upd__row">
          <span class="ui-label">{{ t('upd.status') }}</span>
          <UiTag
            v-if="updStatus"
            :theme="!updStatus.available ? 'default' : updStatus.busy ? 'warning' : 'success'"
            size="small"
          >
            {{ !updStatus.available ? t('upd.unsupportedShort') : updStatus.busy ? t('upd.busy') : t('upd.idle') }}
          </UiTag>
          <span v-if="updStatus?.mode" class="upd__mode">{{ modeText(updStatus.mode) }}</span>
          <span class="upd__phase">{{ updStatus?.phase }}</span>
        </div>
        <div v-if="updStatus?.error" class="upd__error">{{ updStatus.error }}</div>
        <div v-if="updCheck" class="upd__check">
          <span>{{ t('upd.current') }}: {{ updCheck.currentVersion || '—' }}</span>
          <span>{{ t('upd.latest') }}: {{ updCheck.latestVersion || '—' }}</span>
          <UiTag :theme="updCheck.updateAvailable ? 'warning' : 'success'" size="small">
            {{ updCheck.updateAvailable ? t('upd.available') : t('upd.upToDate') }}
          </UiTag>
        </div>
        <div v-if="updStatus?.lines?.length" class="upd__lines">
          <div v-for="(line, i) in updStatus.lines" :key="i" class="upd__line">{{ line }}</div>
        </div>
        <div class="upd__ops">
          <UiButton variant="outline" size="small" :loading="updChecking" @click="doCheck">
            {{ t('upd.check') }}
          </UiButton>
          <UiButton theme="primary" size="small" :loading="updStarting" @click="doStart">
            {{ t('upd.start') }}
          </UiButton>
        </div>
        <p class="ui-hint">{{ t('upd.hint') }}</p>
      </div>
    </UiDialog>

    <!-- 远程管理（统一管理后台：代理目标服务站长 API） -->
    <ServiceAdminDialog :visible="adminTarget !== null" :instance="adminTarget" @update:visible="(v: boolean) => { if (!v) adminTarget = null }" />
    <ServiceOpsDialog :visible="opsTarget !== null" :instance="opsTarget" @update:visible="(v: boolean) => { if (!v) opsTarget = null }" />
  </div>
</template>

<style scoped>
/* 页面骨架（限宽 / 留白 / 区块节奏）由根节点的 .mc-page--wide 提供 */
.svc__panel {
  padding: var(--mc-sp-2) var(--mc-sp-4);
}

.svc__loading {
  min-height: 280px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--mc-sp-2);
  color: var(--td-text-color-secondary);
  font-size: var(--mc-fs-sm);
}

.svc__spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 1.5px solid var(--mc-hairline);
  border-top-color: var(--td-brand-color);
  animation: svc-spin 700ms linear infinite;
}

.svc__empty {
  min-height: 280px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--mc-sp-6);
  text-align: center;
}

.svc__empty-icon {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--mc-radius-lg);
  background: var(--mc-brand-soft);
  color: var(--td-brand-color);
  font-size: 24px;
  font-weight: 300;
  line-height: 1;
}

.svc__empty-title {
  margin: var(--mc-sp-4) 0 var(--mc-sp-1);
  font-size: var(--mc-fs-emphasis);
  font-weight: 600;
}

.svc__empty-hint {
  margin: 0 0 var(--mc-sp-4);
  max-width: var(--mc-container-narrow);
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
  line-height: var(--mc-lh-normal);
}

@keyframes svc-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .svc__spinner {
    animation: none;
  }
}

/* 服务卡片网格 */
.svc__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--mc-sp-4);
}

.svc__card {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-3);
  padding: var(--mc-sp-4);
  transition:
    border-color var(--mc-dur-instant) var(--mc-ease-out),
    box-shadow var(--mc-dur-instant) var(--mc-ease-out);
}

.svc__card:hover {
  border-color: color-mix(in srgb, var(--td-brand-color) 30%, transparent);
  box-shadow: var(--mc-elev-2);
}

.svc__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mc-sp-2);
}

.svc__card-name {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.svc__card-title {
  font-size: var(--mc-fs-title);
  font-weight: 600;
  line-height: var(--mc-lh-snug);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.svc__card-body {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
}

.svc__card-row {
  display: flex;
  align-items: baseline;
  gap: var(--mc-sp-3);
  font-size: var(--mc-fs-sm);
}

.svc__card-label {
  flex-shrink: 0;
  width: 64px;
  color: var(--td-text-color-placeholder);
}

.svc__card-value {
  flex: 1;
  min-width: 0;
  color: var(--td-text-color-secondary);
  overflow-wrap: anywhere;
}

.svc__path {
  margin-left: var(--mc-sp-2);
  color: var(--td-text-color-placeholder);
}

.svc__note {
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-placeholder);
  line-height: var(--mc-lh-normal);
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-bg-color-page);
}

.svc__card-ops {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-1);
  padding-top: var(--mc-sp-2);
  border-top: 1px solid var(--mc-hairline);
  flex-wrap: wrap;
}

.svc__card-ops-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: var(--mc-sp-1);
}

.svc__ops {
  text-align: right;
  white-space: nowrap;
}

.svc__ops .ui-btn + .ui-btn {
  margin-left: 4px;
}

/* 表单：弹窗内部纵向排布，间距归刻度 */
.svc-form {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-4);
  /* 弹窗内部绝不横向溢出 */
  width: 100%;
  min-width: 0;
}

.svc-form > * {
  min-width: 0;
}

.svc-form__field {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1);
}

.svc-form__select {
  /* 撑满字段列：select 默认宽度随内容，长 option 会把弹窗 body 撑出横向滚动条 */
  width: 100%;
  box-sizing: border-box;
  height: var(--mc-ctl);
  padding: 0 var(--mc-sp-2);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-primary);
  font-size: var(--mc-fs-body);
  outline: none;
  cursor: pointer;
}

.svc-form__select:focus {
  border-color: var(--td-brand-color);
}

.svc-form__select:focus-visible {
  outline: 2px solid var(--td-brand-color);
  outline-offset: 1px;
}

/* 更新管理对话框 */
.upd {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-3);
}

.upd__row {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  font-size: var(--mc-fs-body);
}

.upd__mode {
  color: var(--td-text-color-secondary);
  font-size: var(--mc-fs-sm);
}

.upd__phase {
  color: var(--td-text-color-placeholder);
  font-size: var(--mc-fs-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.upd__error {
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-error-color);
  color: var(--td-text-color-anti);
  font-size: var(--mc-fs-sm);
  word-break: break-all;
}

.upd__check {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-3);
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
  font-size: var(--mc-fs-body);
}

.upd__lines {
  max-height: 180px;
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
  gap: var(--mc-sp-2);
}
</style>
