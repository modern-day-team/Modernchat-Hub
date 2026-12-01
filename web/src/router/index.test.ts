import type { RouteLocationNormalized } from 'vue-router'
import { createMemoryHistory } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * 路由守卫：未登录访问面板 → /login?redirect=…；已登录访问登录 / 注册 → 概览。
 * 守卫是导出的纯函数，直接喂构造的 RouteLocation 调用；另用内存历史核对真实路由表的
 * authPage / 路径解析结果（不加载真实页面组件，也就不会触发页面里的网络请求）。
 */
let loggedIn = false
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get isLoggedIn() {
      return loggedIn
    },
  }),
}))

const { default: router, authGuard } = await import('./index')

function to(path: string, meta: Record<string, unknown> = {}, fullPath = path): RouteLocationNormalized {
  return {
    path,
    fullPath,
    meta,
    hash: '',
    query: {},
    params: {},
    matched: [],
    name: undefined,
    redirectedFrom: undefined,
  } as unknown as RouteLocationNormalized
}

beforeEach(() => {
  loggedIn = false
})

describe('authGuard', () => {
  it('未登录访问面板 → 登录页并带 redirect（含查询串）', () => {
    expect(authGuard(to('/services', { auth: true }, '/services?tab=1'))).toEqual({
      name: 'login',
      query: { redirect: '/services?tab=1' },
    })
  })

  it('已登录访问面板 / 认证页：放行 / 回概览', () => {
    loggedIn = true
    expect(authGuard(to('/', { auth: true }))).toBe(true)
    expect(authGuard(to('/login', { authPage: true }))).toEqual({ name: 'dashboard' })
    expect(authGuard(to('/register', { authPage: true }))).toEqual({ name: 'dashboard' })
  })

  it('未登录访问认证页：放行', () => {
    expect(authGuard(to('/login', { authPage: true }))).toBe(true)
    expect(authGuard(to('/register', { authPage: true }))).toBe(true)
  })
})

describe('route table', () => {
  it('认证页带 authPage 标记，面板页不带', () => {
    expect(router.resolve('/login').meta.authPage).toBe(true)
    expect(router.resolve('/register').meta.authPage).toBe(true)
    expect(router.resolve('/').meta.authPage).toBeUndefined()
    expect(router.resolve('/services').meta.authPage).toBeUndefined()
  })

  it('面板路由分别解析为 dashboard / services', () => {
    expect(router.resolve('/').name).toBe('dashboard')
    expect(router.resolve('/services').name).toBe('services')
  })

  it('内存历史下带守卫跳转真实生效', async () => {
    const { createRouter } = await import('vue-router')
    const r = createRouter({ history: createMemoryHistory(), routes: router.options.routes })
    r.beforeEach(authGuard)
    await r.push('/services')
    expect(r.currentRoute.value.name).toBe('login')
    expect(r.currentRoute.value.query.redirect).toBe('/services')
  })
})