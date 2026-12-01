/**
 * 组件测试共用的插件装配（只给 *.test.ts 用，不进生产包）。
 */
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Router } from 'vue-router'

import i18n, { setLang } from '@/i18n'

/** 测试里固定中文，断言文案稳定 */
export function pinZh() {
  setLang('zh-CN')
}

export async function testPlugins(path = '/') {
  const router: Router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'dashboard', component: { render: () => null } },
      { path: '/services', name: 'services', component: { render: () => null } },
      { path: '/login', name: 'login', component: { render: () => null } },
      { path: '/register', name: 'register', component: { render: () => null } },
    ],
  })
  await router.push(path)
  return { global: { plugins: [createPinia(), i18n, router] }, router }
}