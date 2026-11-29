<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { MessagePlugin } from 'tdesign-vue-next'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiTag from '@/components/ui/UiTag.vue'
import { useAuthStore } from '@/stores/auth'
import { useInstancesStore } from '@/stores/instances'
import type { ServiceInstance } from '@/types'

const { t } = useI18n()
const router = useRouter()
const instances = useInstancesStore()
const auth = useAuthStore()
const loaded = ref(false)
const loadError = ref('')
const checkingAll = ref(false)

async function load() {
  loadError.value = ''
  try {
    await instances.fetchAll()
  } catch (e) {
    // 列表加载失败给页面级错误态 + 重试入口，不能只靠 toast
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    loaded.value = true
  }
}

onMounted(load)

const counts = computed(() => {
  const total = instances.list.length
  const ok = instances.list.filter((i) => i.lastStatus === 'ok').length
  const fail = instances.list.filter((i) => i.lastStatus === 'fail').length
  return { total, ok, fail, unknown: total - ok - fail }
})

/** 健康分布百分比（total=0 时全为 0，避免 NaN） */
const healthPct = computed(() => {
  const total = counts.value.total || 1
  return {
    ok: Math.round((counts.value.ok / total) * 100),
    fail: Math.round((counts.value.fail / total) * 100),
    unknown: Math.round((counts.value.unknown / total) * 100),
  }
})

/** 已启用 / 已停用（管理视角的分布） */
const enabledCount = computed(() => instances.list.filter((i) => i.enabled).length)
const disabledCount = computed(() => instances.list.length - enabledCount.value)

/** 探测耗时最近一次（用于「最近探测」列的相对时间） */
function relTime(iso?: string): string {
  if (!iso) return t('dash.none')
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return t('dash.justNow')
  if (mins < 60) return t('dash.minutesAgo', { n: mins })
  const hours = Math.floor(mins / 60)
  if (hours < 24) return t('dash.hoursAgo', { n: hours })
  return fmtTime(iso)
}

/** 一键批量探测（后端有界并发），完成即刷新统计 */
/** 空态 CTA：去服务管理页（新增按钮在那里） */
function goAdd() {
  void router.push('/services')
}

async function checkAll() {
  if (checkingAll.value) return
  checkingAll.value = true
  try {
    const summary = await instances.checkAll()
    MessagePlugin.success(t('dash.checkAllDone', { ok: summary.ok, fail: summary.fail }))
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    checkingAll.value = false
  }
}

function statusTheme(s: ServiceInstance['lastStatus']): 'success' | 'danger' | 'default' {
  return s === 'ok' ? 'success' : s === 'fail' ? 'danger' : 'default'
}

function statusText(s: ServiceInstance['lastStatus']) {
  return s === 'ok' ? t('svc.statusOk') : s === 'fail' ? t('svc.statusFail') : t('svc.statusUnknown')
}

function fmtTime(iso?: string) {
  return iso ? new Date(iso).toLocaleString() : t('dash.none')
}

// ── OAuth 客户端注册（统一登录中心；仅管理员可见）──
const oauthClientID = ref('')
const oauthRedirect = ref('')
const oauthScopes = ref('profile')
const oauthSecret = ref('')
const registeringOAuth = ref(false)

async function registerOAuthClient() {
  if (registeringOAuth.value) return
  if (!oauthClientID.value.trim() || !oauthRedirect.value.trim()) {
    MessagePlugin.warning(t('oauth.required'))
    return
  }
  registeringOAuth.value = true
  try {
    const r = await servicesApi.registerOAuthClient({
      clientId: oauthClientID.value.trim(),
      redirectUri: oauthRedirect.value.trim(),
      scopes: oauthScopes.value.trim() || undefined,
    })
    oauthSecret.value = r.clientSecret
    MessagePlugin.success(t('oauth.created'))
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    registeringOAuth.value = false
  }
}
</script>

<template>
  <div class="mc-page mc-page--wide">
    <div class="mc-page-head">
      <div>
        <h1 class="mc-page-head__title">{{ t('dash.title') }}</h1>
        <p class="mc-page-head__desc">{{ t('dash.subtitle') }}</p>
      </div>
      <div class="mc-page-head__actions">
        <UiButton variant="outline" size="small" :loading="checkingAll" :disabled="loaded && instances.list.length === 0" @click="checkAll">
          {{ checkingAll ? t('dash.checkingAll') : t('dash.checkAll') }}
        </UiButton>
      </div>
    </div>

    <!-- 统计卡：auto-fit 网格，任何主区宽度都不溢出 -->
    <div class="dash__stats">
      <div class="mc-stat">
        <div class="mc-stat__value">{{ counts.total }}</div>
        <div class="mc-stat__label">{{ t('dash.total') }}</div>
      </div>
      <div class="mc-stat mc-stat--ok">
        <div class="mc-stat__value">{{ counts.ok }}</div>
        <div class="mc-stat__label">{{ t('dash.healthy') }}</div>
      </div>
      <div class="mc-stat mc-stat--danger">
        <div class="mc-stat__value">{{ counts.fail }}</div>
        <div class="mc-stat__label">{{ t('dash.abnormal') }}</div>
      </div>
      <div class="mc-stat">
        <div class="mc-stat__value">{{ counts.unknown }}</div>
        <div class="mc-stat__label">{{ t('dash.unknown') }}</div>
      </div>
    </div>

    <!-- 健康分布条 -->
    <div v-if="counts.total > 0" class="mc-panel dash__health">
      <div class="dash__health-head">
        <span class="ui-label">{{ t('dash.healthDist') }}</span>
        <span class="dash__health-pct">{{ healthPct.ok }}% {{ t('dash.healthy') }}</span>
      </div>
      <div class="dash__health-bar" role="img" :aria-label="t('dash.healthDist', { ok: counts.ok, fail: counts.fail, unknown: counts.unknown })">
        <div class="dash__health-seg dash__health-seg--ok" :style="{ width: healthPct.ok + '%' }" />
        <div class="dash__health-seg dash__health-seg--fail" :style="{ width: healthPct.fail + '%' }" />
        <div class="dash__health-seg dash__health-seg--unknown" :style="{ width: healthPct.unknown + '%' }" />
      </div>
      <div class="dash__health-legend mc-row">
        <span><i class="dash__dot dash__dot--ok" />{{ t('dash.healthy') }} {{ counts.ok }}</span>
        <span><i class="dash__dot dash__dot--fail" />{{ t('dash.abnormal') }} {{ counts.fail }}</span>
        <span><i class="dash__dot dash__dot--unknown" />{{ t('dash.unknown') }} {{ counts.unknown }}</span>
        <span class="dash__health-enabled">
          {{ t('dash.enabled', { n: enabledCount }) }} | {{ t('dash.disabled', { n: disabledCount }) }}
        </span>
      </div>
    </div>

    <!-- 服务状态简表 -->
    <div class="mc-panel dash__panel">
      <!-- 加载失败：页面级错误态 + 重试 -->
      <div v-if="loadError" class="dash__empty" role="alert">
        <p>{{ loadError }}</p>
        <UiButton variant="outline" size="small" class="dash__go" @click="load">{{ t('dash.retry') }}</UiButton>
      </div>
      <!-- 首次加载中 -->
      <div v-else-if="!loaded" class="dash__empty">
        <p>{{ t('dash.loading') }}</p>
      </div>
      <div v-else-if="instances.list.length === 0" class="dash__empty">
        <p class="dash__empty-title">{{ t('dash.noServices') }}</p>
        <p class="dash__empty-hint">{{ t('dash.emptyHint') }}</p>
        <UiButton theme="primary" @click="goAdd">{{ t('dash.goAdd') }}</UiButton>
      </div>
      <!-- 窄屏表格横向滚动，不撑破面板 -->
      <div v-else class="dash__scroll">
        <table class="dash__table">
          <thead>
            <tr>
              <th>{{ t('dash.name') }}</th>
              <th>{{ t('dash.status') }}</th>
              <th>{{ t('dash.version') }}</th>
              <th>{{ t('dash.lastCheck') }}</th>
              <th>{{ t('svc.kind') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="inst in instances.list" :key="inst.id">
              <td class="dash__name">
                <span class="dash__name-text">{{ inst.name }}</span>
                <UiTag v-if="!inst.enabled" theme="default" variant="outline" size="small">{{ t('dash.disabled') }}</UiTag>
              </td>
              <td><UiTag :theme="statusTheme(inst.lastStatus)">{{ statusText(inst.lastStatus) }}</UiTag></td>
              <td>
                <span v-if="inst.lastVersion">{{ inst.lastVersion }}</span>
                <span v-else class="dash__time">{{ t('dash.versionUnknown') }}</span>
              </td>
              <td class="dash__time">{{ relTime(inst.lastCheckAt) }}</td>
              <td class="dash__time">{{ inst.kind === 'modernchat-new' ? t('svc.kindModernchatNew') : t('svc.kindGeneric') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 统一登录中心：OAuth 客户端注册（仅管理员） -->
    <div v-if="auth.user?.role === 'admin'" class="mc-panel oauth">
      <h2 class="mc-panel__title">{{ t('oauth.title') }}</h2>
      <p class="mc-panel__desc oauth__hint">{{ t('oauth.hint') }}</p>
      <!-- ≥1024：三个字段 + 按钮各占 3 列；<1024 逐个堆叠 -->
      <div class="mc-grid oauth__form">
        <label class="mc-col-3 oauth__field">
          <span class="ui-label">client_id</span>
          <UiInput v-model="oauthClientID" :placeholder="t('oauth.clientIdPlaceholder')" />
        </label>
        <label class="mc-col-3 oauth__field">
          <span class="ui-label">redirect_uri</span>
          <UiInput v-model="oauthRedirect" :placeholder="t('oauth.redirectPlaceholder')" />
        </label>
        <label class="mc-col-3 oauth__field">
          <span class="ui-label">scope</span>
          <UiInput v-model="oauthScopes" :placeholder="t('oauth.scopePlaceholder')" />
        </label>
        <div class="mc-col-3 oauth__action">
          <UiButton theme="primary" block :loading="registeringOAuth" @click="registerOAuthClient">
            {{ t('oauth.register') }}
          </UiButton>
        </div>
      </div>
      <div v-if="oauthSecret" class="oauth__secret">
        <p class="oauth__hint oauth__hint--tight">{{ t('oauth.secretHint') }}</p>
        <code>{{ oauthSecret }}</code>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* 统计卡：auto-fit 网格不溢出 + hover 轻微提层 */
.dash__stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(180px, 100%), 1fr));
  gap: var(--mc-sp-4);
}

.dash__stats .mc-stat {
  transition:
    border-color var(--mc-dur-instant) var(--mc-ease-out),
    box-shadow var(--mc-dur-instant) var(--mc-ease-out);
}

.dash__stats .mc-stat:hover {
  border-color: color-mix(in srgb, var(--td-brand-color) 40%, transparent);
  box-shadow: var(--mc-elev-2);
}

/* 表格面板：比默认面板更紧的上下内边距，左右与面板一致 */
.dash__panel {
  padding: var(--mc-sp-2) var(--mc-sp-5);
}

.dash__scroll {
  overflow-x: auto;
}

.dash__table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--mc-fs-body);
}

.dash__table th {
  text-align: left;
  font-weight: 500;
  color: var(--td-text-color-secondary);
  padding: var(--mc-sp-3) var(--mc-sp-2);
  border-bottom: 1px solid var(--mc-hairline);
}

.dash__table td {
  padding: var(--mc-sp-3) var(--mc-sp-2);
  border-bottom: 1px solid var(--mc-hairline);
}

.dash__table th,
.dash__table td {
  white-space: nowrap;
}

.dash__table tbody tr {
  transition: background-color var(--mc-dur-instant) var(--mc-ease-out);
}

.dash__table tbody tr:hover {
  background: var(--td-bg-color-container-hover);
}

.dash__table tr:last-child td {
  border-bottom: none;
}

.dash__name {
  font-weight: 500;
}

.dash__time {
  color: var(--td-text-color-secondary);
  font-size: var(--mc-fs-sm);
}

.dash__name-text {
  font-weight: 500;
}

/* 健康分布条 */
.dash__health {
  padding: var(--mc-sp-4) var(--mc-sp-5);
}

.dash__health-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: var(--mc-sp-2);
}

.dash__health-pct {
  font-size: var(--mc-fs-sm);
  color: var(--td-success-color);
  font-variant-numeric: tabular-nums;
}

.dash__health-bar {
  display: flex;
  height: 8px;
  border-radius: var(--mc-radius-pill);
  overflow: hidden;
  background: var(--td-bg-color-component);
}

.dash__health-seg {
  height: 100%;
  transition: width var(--mc-dur-slow) var(--mc-ease-out);
}

.dash__health-seg--ok {
  background: var(--td-success-color);
}

.dash__health-seg--fail {
  background: var(--td-error-color);
}

.dash__health-seg--unknown {
  background: var(--td-gray-color-3);
}

.dash__health-legend {
  margin-top: var(--mc-sp-2);
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
  gap: var(--mc-sp-4);
  flex-wrap: wrap;
}

.dash__health-legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dash__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dash__dot--ok {
  background: var(--td-success-color);
}

.dash__dot--fail {
  background: var(--td-error-color);
}

.dash__dot--unknown {
  background: var(--td-gray-color-3);
}

.dash__health-enabled {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
}

.dash__empty {
  padding: var(--mc-sp-10) var(--mc-sp-4);
  text-align: center;
}

.dash__empty-title {
  margin: 0 0 var(--mc-sp-2);
  font-size: var(--mc-fs-title);
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.dash__empty-hint {
  margin: 0 0 var(--mc-sp-5);
  max-width: var(--mc-container-narrow);
  margin-inline: auto;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

/* OAuth 注册表单 */
.oauth__hint {
  max-width: var(--mc-container-compact);
  margin-bottom: var(--mc-sp-4);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.oauth__hint--tight {
  margin-bottom: var(--mc-sp-1);
}

/* 移动优先：<1024 全部占满一行 */
.oauth__form > * {
  grid-column: 1 / -1;
}

/* ≥1024：第一行 client_id + scope（各 6 列），第二行 redirect_uri 全宽；
   按钮单独一行左对齐（不再被三字段挤压溢出） */
@media (min-width: 1024px) {
  .oauth__form > :nth-child(1),
  .oauth__form > :nth-child(3) {
    grid-column: span 6;
  }

  .oauth__form > :nth-child(2) {
    grid-column: 1 / -1;
  }
}

.oauth__field {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1);
}

.oauth__action {
  padding-top: calc(var(--mc-fs-body) * var(--mc-lh-normal) + var(--mc-sp-1));
}

.oauth__secret {
  margin-top: var(--mc-sp-4);
  padding: var(--mc-sp-3);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
}

.oauth__secret code {
  font-size: var(--mc-fs-sm);
  word-break: break-all;
}
</style>
