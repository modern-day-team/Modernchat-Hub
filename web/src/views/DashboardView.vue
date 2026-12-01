<script setup lang="ts">
/**
 * 概览页（装配）：头栏 + 健康总览 + 最近探测（ServiceCard 只读态）+ 空态 CTA + OAuth 面板（仅 admin）。
 *
 * - 空态主操作直接打开「新增服务」弹窗（不再只是跳去服务管理页）；
 * - 批量探测完成以 toast 做回执，成功结果同时写入「最近探测」卡片；
 * - 服务列表只有一份渲染（ServiceCard），不再有独立表格。
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import ServiceFormDialog from '@/components/services/ServiceFormDialog.vue'
import HealthOverviewPanel from '@/components/dashboard/HealthOverviewPanel.vue'
import OAuthClientPanel from '@/components/dashboard/OAuthClientPanel.vue'
import RecentProbesCard from '@/components/dashboard/RecentProbesCard.vue'
import { useAuthStore } from '@/stores/auth'
import { useInstancesStore } from '@/stores/instances'
import type { ProbeAllResultSummary, ServiceInstance } from '@/types'

const { t } = useI18n()
const instances = useInstancesStore()
const auth = useAuthStore()

const loaded = ref(false)
const loadError = ref('')
const checkingAll = ref(false)
const summary = ref<ProbeAllResultSummary | null>(null)

const isAdmin = computed(() => auth.user?.role === 'admin')
const isEmpty = computed(() => loaded.value && instances.list.length === 0)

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

async function checkAll() {
  if (checkingAll.value) return
  checkingAll.value = true
  try {
    summary.value = await instances.checkAll()
    MessagePlugin.success(t('dash.checkAllDone', { ok: summary.value.ok, fail: summary.value.fail }))
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    checkingAll.value = false
  }
}

// ── 空态 CTA：直接新增服务 ──
const formVisible = ref(false)

async function onSaved(_inst: ServiceInstance, created: boolean) {
  await load(true)
  MessagePlugin.success(created ? t('svc.created') : t('svc.updated'))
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
        <UiButton variant="outline" size="large" @click="load(true)">{{ t('dash.retry') }}</UiButton>
        <UiButton
          theme="primary"
          size="large"
          :loading="checkingAll"
          :disabled="!loaded || instances.list.length === 0"
          @click="checkAll"
        >
          {{ checkingAll ? t('dash.checkingAll') : t('dash.checkAll') }}
        </UiButton>
      </div>
    </div>

    <!-- 错误可重试；不在错误时展示空态，避免「空」被误读为数据本身为空 -->
    <div v-if="loadError" class="dash-error mc-panel" role="alert">
      <p class="dash-error__text">{{ loadError }}</p>
      <UiButton variant="outline" size="large" @click="load(true)">{{ t('dash.retry') }}</UiButton>
    </div>

    <template v-else>
      <p v-if="!loaded" class="dash-loading mc-panel" aria-busy="true">{{ t('dash.loading') }}</p>

      <!-- 空态：CTA 卡片（不是表格空行） -->
      <section v-else-if="isEmpty" class="dash-empty mc-panel">
        <span class="dash-empty__icon" aria-hidden="true"><i class="i-lucide-server" /></span>
        <h2 class="dash-empty__title">{{ t('dash.noServices') }}</h2>
        <p class="dash-empty__hint">{{ t('dash.emptyHint') }}</p>
        <UiButton theme="primary" size="large" @click="formVisible = true">{{ t('svc.emptyAction') }}</UiButton>
      </section>

      <template v-else>
        <HealthOverviewPanel :instances="instances.list" />
        <RecentProbesCard :instances="instances.list" :summary="summary" />
      </template>
    </template>

    <OAuthClientPanel v-if="isAdmin" />

    <ServiceFormDialog
      :visible="formVisible"
      :instance="null"
      @update:visible="formVisible = $event"
      @saved="onSaved"
      @failed="() => undefined"
    />
  </div>
</template>

<style scoped>
.dash-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--mc-sp-3);
  border-color: var(--td-error-color-3);
}

.dash-error__text {
  margin: 0;
  font-size: var(--mc-fs-body);
  color: var(--td-error-color);
  overflow-wrap: anywhere;
}

.dash-loading {
  margin: 0;
  padding: var(--mc-sp-10) var(--mc-sp-4);
  text-align: center;
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

.dash-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--mc-sp-3);
  padding: var(--mc-sp-12) var(--mc-sp-6);
  text-align: center;
}

.dash-empty__icon {
  width: var(--mc-sp-12);
  height: var(--mc-sp-12);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--mc-radius-lg);
  background: var(--mc-brand-soft);
  color: var(--td-brand-color);
  font-size: var(--mc-fs-heading);
}

.dash-empty__title {
  margin: 0;
  font-size: var(--mc-fs-title);
  font-weight: 600;
}

.dash-empty__hint {
  margin: 0;
  max-width: var(--mc-container-narrow);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}
</style>