import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { servicesApi } from '@/api'
import { DialogPlugin, mcDialog } from '@/components/ui/feedback'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import type { ServiceInstance, TargetAdminPlugin } from '@/types'
import ServiceOpsDialog from './ServiceOpsDialog.vue'

pinZh()

const inst: ServiceInstance = {
  id: 5,
  name: '主站',
  baseUrl: 'https://chat.example.com',
  kind: 'modernchat-new',
  authType: 'bearer',
  hasToken: true,
  healthPath: '/api/health',
  versionPath: '/api/version',
  enabled: true,
  lastStatus: 'ok',
  createdAt: '2026-11-01T00:00:00Z',
}

const plugin = (p: Partial<TargetAdminPlugin> = {}): TargetAdminPlugin => ({
  name: 'auto-reply',
  version: '1.2.0',
  installCount: 3,
  enabledCount: 2,
  globalDisabled: false,
  ...p,
})

/**
 * UiDialog 把内容 Teleport 到 body：挂到 body 上之后直接在 document.body 里查询
 * （wrapper 的 find 看不到 teleport 出去的内容）。afterEach 统一清空 body。
 */
async function mountOps() {
  const { global } = await testPlugins('/services')
  mount(ServiceOpsDialog, { props: { visible: true, instance: inst }, global, attachTo: document.body })
  await flushPromises()
}

afterEach(() => {
  mcDialog.visible = false
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('ServiceOpsDialog', () => {
  it('页签用 .mc-dtabs + role=tab/aria-selected', async () => {
    vi.spyOn(servicesApi, 'adminPlugins').mockResolvedValue({ plugins: [], total: 0, page: 1, pageSize: 100 })
    await mountOps()
    const tabs = [...document.body.querySelectorAll<HTMLButtonElement>('.mc-dtabs__item')]
    expect(tabs.map((t) => t.textContent?.trim())).toEqual(['插件', '全站公告', '审计日志', '站点设置'])
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true')
    tabs[1]!.click()
    await flushPromises()
    const after = document.body.querySelectorAll<HTMLButtonElement>('.mc-dtabs__item')
    expect(after[1]!.getAttribute('aria-selected')).toBe('true')
  })

  it('全局下架：先确认（danger，说明影响面），确认后才调用接口', async () => {
    vi.spyOn(servicesApi, 'adminPlugins').mockResolvedValue({ plugins: [plugin()], total: 1, page: 1, pageSize: 100 })
    const set = vi.spyOn(servicesApi, 'adminSetPlugin').mockResolvedValue({ ok: true, affected: 3 })
    const confirm = vi.spyOn(DialogPlugin, 'confirm')
    await mountOps()

    const btn = [...document.body.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === '全局下架',
    )
    btn!.click()
    await flushPromises()
    expect(set).not.toHaveBeenCalled()
    expect(confirm.mock.calls[0]![0]).toMatchObject({ theme: 'danger', header: '全局下架插件' })
    expect(confirm.mock.calls[0]![0].body).toContain('auto-reply')
    expect(confirm.mock.calls[0]![0].body).toContain('3')

    await confirm.mock.calls[0]![0].onConfirm?.()
    await flushPromises()
    expect(set).toHaveBeenCalledWith(5, 'auto-reply', true)
  })

  it('恢复（下架的反向动作）直接执行，不弹确认', async () => {
    vi.spyOn(servicesApi, 'adminPlugins').mockResolvedValue({
      plugins: [plugin({ globalDisabled: true })],
      total: 1,
      page: 1,
      pageSize: 100,
    })
    const set = vi.spyOn(servicesApi, 'adminSetPlugin').mockResolvedValue({ ok: true, affected: 3 })
    const confirm = vi.spyOn(DialogPlugin, 'confirm')
    await mountOps()
    const btn = [...document.body.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.textContent?.trim() === '恢复',
    )
    btn!.click()
    await flushPromises()
    expect(confirm).not.toHaveBeenCalled()
    expect(set).toHaveBeenCalledWith(5, 'auto-reply', false)
  })

  it('插件加载失败：面板内错误可重试', async () => {
    const list = vi
      .spyOn(servicesApi, 'adminPlugins')
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ plugins: [plugin()], total: 1, page: 1, pageSize: 100 })
    await mountOps()
    expect(document.body.querySelector('[role="alert"]')).toBeTruthy()
    document.body.querySelector<HTMLButtonElement>('[role="alert"] button')!.click()
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(2)
    expect(document.body.textContent).toContain('auto-reply')
  })
})