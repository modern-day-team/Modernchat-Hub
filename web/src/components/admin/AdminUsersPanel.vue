<script setup lang="ts">
/**
 * 目标服务用户管理：筛选（UiSelect）+ 用户表（窄屏改用行卡片，不横向溢出）+ 分页。
 *
 * - 加载 / 空 / 错误（可重试）三态齐全；
 * - 危险动作（封禁 / 强制下线 / 重置密码）不由本组件直接执行，统一抛事件给外壳：
 *   外壳走 DialogPlugin.confirm(danger) 或表单弹窗 ——「危险动作唯一出口」；
 * - 解封是恢复性动作，直接执行。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import UiTag from '@/components/ui/UiTag.vue'
import type { TargetAdminUser } from '@/types'
import { clampPage, isBanned, totalPagesOf } from './admin-meta'

const props = defineProps<{
  serviceId: number
  /** 打开面板时递增：外壳用它会话式地重置筛选与页码 */
  session: number
}>()

const emit = defineEmits<{
  ban: [user: TargetAdminUser]
  kick: [user: TargetAdminUser]
  reset: [user: TargetAdminUser]
  /** 数据有变化（封禁 / 解封后外壳可刷新统计） */
  changed: []
}>()

const { t } = useI18n()

const PAGE_SIZE = 20

const users = ref<TargetAdminUser[]>([])
const total = ref(0)
const page = ref(1)
const kw = ref('')
const role = ref('')
const status = ref('')
const loading = ref(false)
const loadError = ref('')
const actingId = ref<number | null>(null)

const roleOptions = computed(() => [
  { label: t('adm.allRoles'), value: '' },
  { label: t('adm.roleUser'), value: 'user' },
  { label: t('adm.roleAdmin'), value: 'admin' },
])
const statusOptions = computed(() => [
  { label: t('adm.allStatus'), value: '' },
  { label: t('adm.stActive'), value: 'active' },
  { label: t('adm.stBanned'), value: 'banned' },
])

const totalPages = computed(() => totalPagesOf(total.value, PAGE_SIZE))

async function reload() {
  if (!props.serviceId) return
  loading.value = true
  loadError.value = ''
  try {
    const p = await servicesApi.adminUsers(props.serviceId, {
      page: page.value,
      pageSize: PAGE_SIZE,
      kw: kw.value.trim() || undefined,
      role: role.value || undefined,
      status: status.value || undefined,
    })
    users.value = p.users
    total.value = p.total
  } catch (e) {
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    loading.value = false
  }
}

function search() {
  page.value = 1
  void reload()
}

function goto(p: number) {
  page.value = clampPage(p, totalPages.value)
  void reload()
}

// 换了一个服务：筛选与页码归零后重新拉取
watch(
  () => props.session,
  () => {
    kw.value = ''
    role.value = ''
    status.value = ''
    page.value = 1
    users.value = []
    total.value = 0
    void reload()
  },
  { immediate: true },
)

async function unban(u: TargetAdminUser) {
  if (actingId.value !== null) return
  actingId.value = u.id
  try {
    await servicesApi.adminUnban(props.serviceId, u.id)
    MessagePlugin.success(t('adm.unbanDone', { name: u.username }))
    emit('changed')
    await reload()
  } catch (e) {
    MessagePlugin.error(e instanceof ApiError ? e.message : t('svc.failed'))
  } finally {
    actingId.value = null
  }
}

function fmtDate(iso?: string) {
  return iso ? new Date(iso).toLocaleString() : '—'
}

defineExpose({ reload })
</script>

<template>
  <div class="adm-users">
    <div class="adm-users__toolbar">
      <div class="adm-users__search">
        <UiInput v-model="kw" :placeholder="t('adm.search')" aria-label="search users" clearable @enter="search" />
      </div>
      <div class="adm-users__filter">
        <UiSelect v-model="role" :options="roleOptions" trigger-id="adm-role" :aria-label="t('adm.role')" @change="search" />
      </div>
      <div class="adm-users__filter">
        <UiSelect
          v-model="status"
          :options="statusOptions"
          trigger-id="adm-status"
          :aria-label="t('adm.status')"
          @change="search"
        />
      </div>
      <UiButton variant="outline" size="large" @click="search">{{ t('adm.searchBtn') }}</UiButton>
    </div>

    <!-- 错误可重试 -->
    <div v-if="loadError" class="adm-users__state" role="alert">
      <p class="adm-users__state-text">{{ loadError }}</p>
      <UiButton variant="outline" size="large" @click="reload">{{ t('dash.retry') }}</UiButton>
    </div>
    <p v-else-if="loading && users.length === 0" class="adm-users__state" aria-busy="true">{{ t('adm.loading') }}</p>
    <template v-else>
      <p v-if="users.length === 0" class="adm-users__state">{{ t('adm.empty') }}</p>

      <!-- ≥640：表格；<640：行卡片（不横向滚动） -->
      <table v-else class="adm-users__table">
        <thead>
          <tr>
            <th>{{ t('adm.colUser') }}</th>
            <th>{{ t('adm.colRole') }}</th>
            <th class="adm-users__col-email">{{ t('adm.colEmail') }}</th>
            <th>{{ t('adm.colStatus') }}</th>
            <th class="adm-users__col-created">{{ t('adm.colCreatedAt') }}</th>
            <th class="adm-users__col-ops" scope="col"><span class="adm-users__sr">{{ t('adm.colOps') }}</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in users" :key="u.id">
            <td data-label="user">
              <div class="adm-users__name">{{ u.nickname }}</div>
              <div class="adm-users__uname">@{{ u.username }}</div>
              <div v-if="u.banReason" class="adm-users__reason">{{ u.banReason }}</div>
            </td>
            <td data-label="role">
              <UiTag :theme="u.role === 'admin' ? 'primary' : 'default'" size="small">
                {{ u.role === 'admin' ? t('adm.roleAdmin') : t('adm.roleUser') }}
              </UiTag>
            </td>
            <td class="adm-users__muted adm-users__col-email" data-label="email">{{ u.email || '—' }}</td>
            <td data-label="status">
              <template v-if="isBanned(u)">
                <UiTag theme="danger" size="small">{{ t('adm.stBanned') }}</UiTag>
                <div class="adm-users__until">{{ t('adm.bannedUntil') }} {{ fmtDate(u.bannedUntil) }}</div>
              </template>
              <span v-else class="adm-users__muted">{{ t('adm.stActive') }}</span>
            </td>
            <td class="adm-users__muted adm-users__col-created" data-label="created">{{ fmtDate(u.createdAt) }}</td>
            <td class="adm-users__ops">
              <template v-if="isBanned(u)">
                <UiButton variant="outline" size="large" :disabled="actingId === u.id" @click="unban(u)">
                  {{ t('adm.unban') }}
                </UiButton>
              </template>
              <UiButton v-else variant="outline" theme="danger" size="large" @click="emit('ban', u)">
                {{ t('adm.ban') }}
              </UiButton>
              <UiButton variant="text" size="large" @click="emit('kick', u)">{{ t('adm.kick') }}</UiButton>
              <UiButton variant="text" size="large" @click="emit('reset', u)">{{ t('adm.resetPwd') }}</UiButton>
            </td>
          </tr>
        </tbody>
      </table>

      <div class="adm-users__pager">
        <span class="adm-users__muted">{{ t('adm.totalN', { n: total }) }}</span>
        <div class="mc-row">
          <UiButton variant="outline" size="large" :disabled="page <= 1 || loading" @click="goto(page - 1)">
            {{ t('adm.prev') }}
          </UiButton>
          <span class="adm-users__page">{{ page }} / {{ totalPages }}</span>
          <UiButton
            variant="outline"
            size="large"
            :disabled="page >= totalPages || loading"
            @click="goto(page + 1)"
          >
            {{ t('adm.next') }}
          </UiButton>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.adm-users {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-3);
  min-width: 0;
}

.adm-users__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mc-sp-2);
}

.adm-users__search {
  flex: 1 1 12em;
  min-width: 0;
}

.adm-users__filter {
  flex: 0 1 10em;
  min-width: 8em;
}

.adm-users__state {
  margin: 0;
  padding: var(--mc-sp-6) var(--mc-sp-3);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--mc-sp-3);
  text-align: center;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

/* 错误文案是 <p class="adm-users__state-text">：样式落在节点本身，不依赖父级 */
.adm-users__state-text {
  margin: 0;
}

/* 操作列表头的读屏文案（视觉上只有一排按钮） */
.adm-users__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* ── ≥640 表格 ── */
@media (min-width: 640px) {
  .adm-users__table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--mc-fs-body);
  }

  .adm-users__table th {
    text-align: left;
    font-weight: 500;
    color: var(--td-text-color-secondary);
    padding: var(--mc-sp-2);
    border-bottom: 1px solid var(--mc-hairline);
    white-space: nowrap;
  }

  .adm-users__table td {
    padding: var(--mc-sp-2);
    border-bottom: 1px solid var(--mc-hairline);
    vertical-align: top;
  }

  .adm-users__ops {
    text-align: right;
    white-space: nowrap;
  }
}

/* ── <640：一列「卡片」，标签由 data-label 提供 ── */
@media (max-width: 639.98px) {
  .adm-users__table,
  .adm-users__table tbody {
    display: block;
    width: 100%;
  }

  .adm-users__table thead {
    display: none;
  }

  .adm-users__table tr {
    display: flex;
    flex-direction: column;
    gap: var(--mc-sp-1);
    padding: var(--mc-sp-3);
    margin-bottom: var(--mc-sp-2);
    border: 1px solid var(--mc-hairline);
    border-radius: var(--mc-radius-md);
  }

  .adm-users__table td {
    display: flex;
    align-items: baseline;
    gap: var(--mc-sp-2);
    padding: 0;
    border: none;
    min-width: 0;
  }

  .adm-users__table td[data-label]::before {
    content: attr(data-label);
    flex: 0 0 4.5em;
    font-size: var(--mc-fs-caption);
    color: var(--td-text-color-secondary);
  }

  .adm-users__table td[data-label='user'] {
    flex-direction: column;
    gap: 0;
  }

  .adm-users__table td[data-label='user']::before {
    content: none;
  }

  .adm-users__col-email,
  .adm-users__col-created {
    display: none !important;
  }

  .adm-users__ops {
    flex-wrap: wrap;
    padding-top: var(--mc-sp-2) !important;
    border-top: 1px solid var(--mc-hairline) !important;
  }
}

.adm-users__name {
  font-weight: 600;
  color: var(--td-text-color-primary);
}

.adm-users__uname {
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

.adm-users__reason {
  margin-top: var(--mc-sp-1);
  font-size: var(--mc-fs-sm);
  color: var(--td-error-color);
  overflow-wrap: anywhere;
}

.adm-users__muted {
  color: var(--td-text-color-secondary);
  font-size: var(--mc-fs-sm);
}

.adm-users__until {
  margin-top: var(--mc-sp-1);
  font-size: var(--mc-fs-caption);
  color: var(--td-text-color-secondary);
}

.adm-users__pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--mc-sp-2);
  font-size: var(--mc-fs-sm);
}

.adm-users__page {
  padding: 0 var(--mc-sp-2);
  font-variant-numeric: tabular-nums;
  color: var(--td-text-color-secondary);
}
</style>