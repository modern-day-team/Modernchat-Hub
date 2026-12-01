import { createRouter, createWebHistory } from 'vue-router'
import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: { auth: true } },
    { path: '/services', name: 'services', component: () => import('@/views/ServicesView.vue'), meta: { auth: true } },
    // authPage：App.vue 用它选择认证外壳（AuthLayout）；「需要登录」仍由下面的守卫决定
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { authPage: true } },
    { path: '/register', name: 'register', component: () => import('@/views/RegisterView.vue'), meta: { authPage: true } },
  ],
})

/**
 * 登录态守卫：未登录访问面板 → 登录页（带 redirect）；已登录访问登录 / 注册 → 概览。
 * 导出为具名函数 + 单独注册：单测直接调用它，不必再重新拼装一份路由表。
 */
export function authGuard(to: RouteLocationNormalized): true | RouteLocationRaw {
  const auth = useAuthStore()
  const isAuthPage = to.meta.authPage === true
  if (!isAuthPage && !auth.isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  if (isAuthPage && auth.isLoggedIn) {
    return { name: 'dashboard' }
  }
  return true
}

router.beforeEach(authGuard)

export default router
