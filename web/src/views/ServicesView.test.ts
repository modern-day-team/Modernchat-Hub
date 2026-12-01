import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { DialogPlugin, mcDialog } from '@/components/ui/feedback'
import { useInstancesStore } from '@/stores/instances'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import type { ServiceInstance } from '@/types'
import ServicesView from './ServicesView.vue'

pinZh()

function svc(p: Partial<ServiceInstance> = {}): ServiceInstance {
  return {
    id: 1,
    name: '主站',
    baseUrl: 'https://chat.example.com',
    kind: 'modernchat-new',
    authType: 'bearer',
    hasToken: true,
    healthPath: '/api/health',
    versionPath: '/api/version',
    enabled: true,
    lastStatus: 'ok',
    lastVersion: '0.5.0',
    lastCheckAt: new Date().toISOString(),
    createdAt: '2026-11-01T00:00:00Z',
    ...p,
  }
}

async function mountPage() {
  const { global } = await testPlugins('/services')
  const wrapper = mount(ServicesView, { global })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  mcDialog.visible = false
  vi.restoreAllMocks()
})

describe('ServicesView', () => {
  it('加载 → 空态：主操作 CTA 打开新增服务表单', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([])
    const wrapper = await mountPage()
    expect(wrapper.text()).toContain('还没有注册任何服务')
    const cta = wrapper.findAll('button').find((b) => b.text() === '注册第一个服务')
    expect(cta).toBeTruthy()
    await cta!.trigger('click')
    await flushPromises()
    // 表单弹窗（Teleport 到 body）打开
    const dialogTitle = document.body.querySelector('.ui-dialog__title')
    expect(dialogTitle?.textContent).toContain('新增服务')
    wrapper.unmount()
  })

  it('加载失败：页面级错误 + 重试（重试成功后展示卡片）', async () => {
    const list = vi
      .spyOn(servicesApi, 'list')
      .mockRejectedValueOnce(new ApiError(500, '服务端错误'))
      .mockResolvedValueOnce([svc()])
    const wrapper = await mountPage()
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('服务端错误')
    await alert.get('button').trigger('click')
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('article.svc-card')).toHaveLength(1)
    expect(wrapper.text()).toContain('主站')
    wrapper.unmount()
  })

  it('服务卡片只渲染一份，只读能力按 kind 开放（generic 无更新/管理入口）', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([svc({ id: 1, kind: 'generic' }), svc({ id: 2 })])
    const wrapper = await mountPage()
    const cards = wrapper.findAll('article.svc-card')
    expect(cards).toHaveLength(2)
    const genericButtons = cards[0]!.findAll('button').map((b) => b.text())
    expect(genericButtons).not.toContain('更新')
    expect(genericButtons).not.toContain('管理')
    const updButtons = cards[1]!.findAll('button').map((b) => b.text())
    expect(updButtons).toEqual(expect.arrayContaining(['更新', '管理', '运营', '编辑', '删除']))
    wrapper.unmount()
  })

  it('删除是危险动作：先 DialogPlugin.confirm(danger)，确认后才删除', async () => {
    const list = vi.spyOn(servicesApi, 'list').mockResolvedValue([svc()])
    const remove = vi.spyOn(servicesApi, 'remove').mockResolvedValue(undefined)
    const confirm = vi.spyOn(DialogPlugin, 'confirm')
    const wrapper = await mountPage()

    const del = wrapper.findAll('button').find((b) => b.text() === '删除')
    await del!.trigger('click')
    // 只弹确认，不直接删
    expect(remove).not.toHaveBeenCalled()
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(confirm.mock.calls[0]![0]).toMatchObject({ theme: 'danger', header: '删除服务' })
    expect(mcDialog.visible).toBe(true)
    expect(mcDialog.danger).toBe(true)

    // 点确认（UiDialogHost 的行为：调用 onConfirm，由调用点自行 destroy）
    const opts = confirm.mock.calls[0]![0]
    await opts.onConfirm?.()
    await flushPromises()
    expect(remove).toHaveBeenCalledWith(1)
    expect(list).toHaveBeenCalledTimes(2)
    expect(mcDialog.visible).toBe(false)
    wrapper.unmount()
  })

  it('行内探测：结果以 toast 回执，列表就地更新', async () => {
    vi.spyOn(servicesApi, 'list').mockResolvedValue([svc({ lastStatus: 'fail' })])
    vi.spyOn(servicesApi, 'check').mockResolvedValue(svc({ lastStatus: 'ok' }))
    const wrapper = await mountPage()
    const instances = useInstancesStore()
    await wrapper.findAll('button').find((b) => b.text() === '检查')!.trigger('click')
    await flushPromises()
    expect(instances.list[0]!.lastStatus).toBe('ok')
    wrapper.unmount()
  })
})