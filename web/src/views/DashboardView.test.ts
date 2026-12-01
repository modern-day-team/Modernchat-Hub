import { flushPromises, mount } from '@vue/test-utils'
import { setActivePinia } from 'pinia'
import { h } from 'vue'
import type { Pinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import ServiceFormDialog from '@/components/services/ServiceFormDialog.vue'
import UiMessageHost from '@/components/ui/UiMessageHost.vue'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import { useAuthStore } from '@/stores/auth'
import type { ServiceInstance, User } from '@/types'
import DashboardView from './DashboardView.vue'

pinZh()

/**
 * 概览页行为测试。
 *
 * 关键约束：管理员/普通用户一律由**真实** auth store 的 user 决定（与 App.vue 登录后
 * fetchMe 写入的是同一份状态），并用 fetchMe 桩回填同一用户证明这一点；
 * 只有网络层（servicesApi）被替换。否则 isAdmin 恒为 false，
 * 「空态 CTA 打开新增弹窗」「OAuth 仅管理员可见 / clientSecret 只显示一次」就测不到。
 */

function user(role: User['role']): User {
  return {
    id: 7,
    username: role === 'admin' ? 'root' : 'alice',
    nickname: role === 'admin' ? '管理员' : 'Alice',
    // 头像色只当字符串透传、不参与任何断言，因此不必用真实色值（避免在测试里写原生颜色）
    avatarColor: 'brand',
    role,
    createdAt: '2026-11-01T00:00:00Z',
  }
}

function svc(p: Partial<ServiceInstance> & { id: number }): ServiceInstance {
  return {
    name: `s${p.id}`,
    baseUrl: 'https://chat.example.com',
    kind: 'generic',
    authType: 'none',
    hasToken: false,
    healthPath: '/api/health',
    versionPath: '/api/version',
    enabled: true,
    lastStatus: 'ok',
    createdAt: '2026-11-01T00:00:00Z',
    ...p,
  }
}

async function mountDash(role: User['role'] | null = null) {
  const { global } = await testPlugins('/')
  // 与 mount 时 app.use(pinia) 用的是同一个 Pinia：
  // 否则测试里拿到的 auth store 不是页面读到的那一份，isAdmin 永远是 false（正是被复核的缺陷）
  setActivePinia(global.plugins[0] as Pinia)
  const auth = useAuthStore()
  auth.token = 'hub-token'
  if (role) {
    const u = user(role)
    auth.user = u
    // 模拟登录后 / 刷新后 App.vue 的会话恢复：拿到的仍是同一用户
    vi.spyOn(auth, 'fetchMe').mockImplementation(async () => {
      auth.user = u
    })
    await auth.fetchMe()
  }
  // 与 App.vue 的挂载方式一致：页面 + UiMessageHost（toast 的唯一挂载点）
  const wrapper = mount(
    { render: () => [h(DashboardView), h(UiMessageHost)] },
    { global, attachTo: document.body },
  )
  await flushPromises()
  return { wrapper, auth }
}

async function waitFor(predicate: () => boolean, max = 60) {
  for (let i = 0; i < max; i++) {
    if (predicate()) return
    await flushPromises()
  }
}

afterEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('DashboardView：加载 / 错误 / 数据', () => {
  it('加载失败：错误可重试，不在错误态同时给出空态', async () => {
    const list = vi
      .spyOn(servicesApi, 'list')
      .mockRejectedValueOnce(new ApiError(500, '服务端错误'))
      .mockResolvedValueOnce([])
    const { wrapper } = await mountDash('user')
    await waitFor(() => wrapper.find('.dash-error').exists())
    expect(wrapper.get('.dash-error').text()).toContain('服务端错误')
    expect(wrapper.find('.dash-empty').exists()).toBe(false)
    await wrapper.get('.dash-error button').trigger('click')
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(2)
    expect(wrapper.find('.dash-empty').exists()).toBe(true)
    wrapper.unmount()
  })

  it('有数据：统计卡 + 只读 ServiceCard（按最新探测排序、无操作区、没有表格）', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([
      svc({ id: 2, name: 'SSO', lastStatus: 'fail', lastCheckAt: '2026-11-30T11:00:00Z' }),
      svc({ id: 1, name: '主站', lastStatus: 'ok', lastCheckAt: '2026-11-30T10:00:00Z' }),
    ])
    const { wrapper } = await mountDash('user')
    const stats = wrapper.findAll('.health__stats .mc-stat')
    expect(stats.map((s) => s.text())).toEqual(['2服务总数', '1健康', '1异常', '0未探测'])
    expect(wrapper.find('.health__bar').exists()).toBe(true)
    const cards = wrapper.findAll('article.svc-card')
    expect(cards.map((c) => c.find('.svc-card__title').text())).toEqual(['SSO', '主站'])
    expect(wrapper.findAll('.svc-card__ops')).toHaveLength(0)
    expect(wrapper.find('table').exists()).toBe(false)
    wrapper.unmount()
  })

  it('批量探测：完成以 toast 回执，并把汇总写进「最近探测」', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([svc({ id: 1 })])
    const checkAll = vi.spyOn(servicesApi, 'checkAll').mockResolvedValue({ total: 1, ok: 1, fail: 0, results: [] })
    const { wrapper } = await mountDash('user')
    const btn = wrapper.findAll('button').find((b) => b.text() === '全部探测')!
    await btn.trigger('click')
    await flushPromises()
    expect(checkAll).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.recent__summary').text()).toBe('探测完成：1 健康 / 0 异常')
    wrapper.unmount()
  })
})

describe('DashboardView：管理员条件渲染', () => {
  it('普通用户：空态主 CTA 直接打开「新增服务」弹窗，OAuth 面板不渲染', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([])
    const { wrapper } = await mountDash('user')

    // 维护服务不是管理员专属：CTA 不按身份隐藏
    const empty = wrapper.get('.dash-empty')
    expect(empty.text()).toContain('还没有注册服务')
    const cta = empty.findAll('button').find((b) => b.text() === '注册第一个服务')
    expect(cta).toBeTruthy()
    await cta!.trigger('click')
    await waitFor(() => wrapper.findComponent(ServiceFormDialog).props('visible') === true)
    expect(wrapper.findComponent(ServiceFormDialog).props('visible')).toBe(true)
    // 弹窗确实出现在 body 上（UiDialog Teleport）
    expect(document.body.querySelector('.ui-dialog')).not.toBeNull()
    expect(wrapper.find('.oauth').exists()).toBe(false)
    wrapper.unmount()
  })

  it('会话尚未恢复（user 为空）：不作管理员渲染，CTA 仍然可用', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([])
    const { wrapper } = await mountDash(null)
    expect(wrapper.find('.oauth').exists()).toBe(false)
    expect(
      wrapper.get('.dash-empty').findAll('button').some((b) => b.text() === '注册第一个服务'),
    ).toBe(true)
    wrapper.unmount()
  })

  it('管理员：用户来自真实 auth store，OAuth 面板可见', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([])
    const { wrapper, auth } = await mountDash('admin')
    expect(auth.user?.role).toBe('admin')
    expect(wrapper.find('.oauth').exists()).toBe(true)
    wrapper.unmount()
  })

  it('管理员：注册客户端后 clientSecret 只在页面渲染一次，不写进 toast', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([])
    const register = vi.spyOn(servicesApi, 'registerOAuthClient').mockResolvedValue({
      clientId: 'modern-chat-new',
      clientSecret: 'secret-ONCE-123',
      redirectUri: 'https://chat.example.com/api/auth/sso/callback',
      note: '',
    })
    const { wrapper } = await mountDash('admin')
    const panel = wrapper.get('.oauth')

    await panel.get('#oauth-client-id').setValue('modern-chat-new')
    await panel.get('#oauth-redirect').setValue('https://chat.example.com/api/auth/sso/callback')
    await panel.get('form').trigger('submit')
    await flushPromises()

    expect(register).toHaveBeenCalledWith({
      clientId: 'modern-chat-new',
      redirectUri: 'https://chat.example.com/api/auth/sso/callback',
      scopes: 'profile',
    })
    // 恰好一处：<code class="oauth__code"> 渲染 secret
    expect(document.body.innerHTML.split('secret-ONCE-123')).toHaveLength(2)
    expect(wrapper.get('code.oauth__code').text()).toBe('secret-ONCE-123')
    // 一次性密钥不得同时进 toast（会滞留并被截图/录屏带走）
    await waitFor(() => !!document.body.querySelector('.mc-fb-msgs'))
    const toastText = document.body.querySelector('.mc-fb-msgs')?.textContent ?? ''
    expect(toastText).toContain('客户端已注册')
    expect(toastText).not.toContain('secret-ONCE-123')
    wrapper.unmount()
  })

  it('管理员：缺 redirect_uri 时在字段旁内联报错且不发请求', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([])
    const register = vi.spyOn(servicesApi, 'registerOAuthClient')
    const { wrapper } = await mountDash('admin')
    const panel = wrapper.get('.oauth')
    await panel.get('#oauth-client-id').setValue('modern-chat-new')
    await panel.get('form').trigger('submit')
    await flushPromises()
    expect(register).not.toHaveBeenCalled()
    expect(panel.findAll('.oauth__error')).toHaveLength(1)
    expect(panel.get('.oauth__error').text()).toBe('必填')
    expect(panel.get('#oauth-redirect').attributes('aria-invalid')).toBe('true')
    wrapper.unmount()
  })
})