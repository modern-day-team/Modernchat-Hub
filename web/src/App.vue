<script setup lang="ts">
/**
 * 应用根：主题初始化 + 按路由选择外壳 + 两个 feedback 挂载点。
 *
 * - 认证页（/login、/register）用 AuthLayout；其余用 DashboardLayout。
 * - <UiMessageHost /> 与 <UiDialogHost /> 必须挂在这里：feedback.ts 的
 *   MessagePlugin / DialogPlugin 只改状态，没有 host 就什么都不显示（原 App.vue 缺这两个，
 *   所有确认框与提示都静默失效）。
 * - 当前用户由 App 在（重新）进入面板时补拉：刷新页面、刚登录、401 后重新登录都覆盖。
 */
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'

import UiDialogHost from '@/components/ui/UiDialogHost.vue'
import UiMessageHost from '@/components/ui/UiMessageHost.vue'
import { initTheme } from '@/composables/useTheme'
import AuthLayout from '@/layouts/AuthLayout.vue'
import DashboardLayout from '@/layouts/DashboardLayout.vue'
import { useAuthStore } from '@/stores/auth'

initTheme()

const route = useRoute()
const auth = useAuthStore()

const isAuthPage = computed(() => route.meta.authPage === true)

async function syncUser() {
  // 认证页不需要用户信息，也不应为一次失败的 /users/me 打断登录流程
  if (isAuthPage.value || !auth.isLoggedIn) return
  await auth.fetchMe()
}

watch(
  () => [route.meta.authPage, auth.isLoggedIn] as const,
  () => void syncUser(),
  { immediate: true },
)
</script>

<template>
  <component :is="isAuthPage ? AuthLayout : DashboardLayout" />
  <UiMessageHost />
  <UiDialogHost />
</template>