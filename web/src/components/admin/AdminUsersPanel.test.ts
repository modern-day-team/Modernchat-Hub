import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import type { TargetAdminUser } from '@/types'
import AdminUsersPanel from './AdminUsersPanel.vue'

pinZh()

function user(p: Partial<TargetAdminUser> & { id: number }): TargetAdminUser {
  return { username: `u${p.id}`, nickname: `U${p.id}`, role: 'user', ...p }
}

const page = (users: TargetAdminUser[], total = users.length) => ({ users, total, page: 1, pageSize: 20 })

async function mountPanel(session = 1) {
  const { global } = await testPlugins('/services')
  const wrapper = mount(AdminUsersPanel, { props: { serviceId: 7, session }, global })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AdminUsersPanel', () => {
  it('加载后列出用户；危险动作只抛事件、不直接请求（封禁/踢下线/重置密码）', async () => {
    vi.spyOn(servicesApi, 'adminUsers').mockResolvedValue(page([user({ id: 1 }), user({ id: 2, role: 'admin' })]))
    const kick = vi.spyOn(servicesApi, 'adminKick')
    const ban = vi.spyOn(servicesApi, 'adminBan')
    const reset = vi.spyOn(servicesApi, 'adminResetPassword')
    const wrapper = await mountPanel()

    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    await wrapper.findAll('button').find((b) => b.text() === '强制下线')!.trigger('click')
    await wrapper.findAll('button').find((b) => b.text() === '重置密码')!.trigger('click')
    await wrapper.findAll('button').find((b) => b.text() === '封禁')!.trigger('click')
    await flushPromises()

    expect(kick).not.toHaveBeenCalled()
    expect(ban).not.toHaveBeenCalled()
    expect(reset).not.toHaveBeenCalled()
    expect(wrapper.emitted('kick')?.[0]?.[0]).toMatchObject({ id: 1 })
    expect(wrapper.emitted('reset')?.[0]?.[0]).toMatchObject({ id: 1 })
    expect(wrapper.emitted('ban')?.[0]?.[0]).toMatchObject({ id: 1 })
    wrapper.unmount()
  })

  it('解封是恢复性动作：直接执行并刷新列表', async () => {
    const list = vi
      .spyOn(servicesApi, 'adminUsers')
      .mockResolvedValue(page([user({ id: 1, bannedUntil: '2026-12-01T00:00:00Z' })]))
    const unban = vi.spyOn(servicesApi, 'adminUnban').mockResolvedValue({ ok: true })
    const wrapper = await mountPanel()
    await wrapper.findAll('button').find((b) => b.text() === '解封')!.trigger('click')
    await flushPromises()
    expect(unban).toHaveBeenCalledWith(7, 1)
    expect(list).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('changed')).toBeTruthy()
    wrapper.unmount()
  })

  it('筛选与分页：搜索重置到第 1 页，翻页夹在合法范围', async () => {
    const list = vi.spyOn(servicesApi, 'adminUsers').mockResolvedValue(page([user({ id: 1 })], 45))
    const wrapper = await mountPanel()
    expect(list).toHaveBeenLastCalledWith(7, expect.objectContaining({ page: 1, pageSize: 20 }))

    await wrapper.findAll('button').find((b) => b.text() === '下一页')!.trigger('click')
    await flushPromises()
    expect(list).toHaveBeenLastCalledWith(7, expect.objectContaining({ page: 2 }))
    // 45 人 / 20 一页 = 3 页；在第 2 页继续翻
    await wrapper.findAll('button').find((b) => b.text() === '下一页')!.trigger('click')
    await flushPromises()
    expect(list).toHaveBeenLastCalledWith(7, expect.objectContaining({ page: 3 }))
    // 已在最后一页：下一页按钮禁用
    const next = wrapper.findAll('button').find((b) => b.text() === '下一页')!
    expect(next.attributes('disabled')).toBeDefined()

    await wrapper.get('input').setValue('ali')
    await wrapper.findAll('button').find((b) => b.text() === '搜索')!.trigger('click')
    await flushPromises()
    expect(list).toHaveBeenLastCalledWith(7, expect.objectContaining({ page: 1, kw: 'ali' }))
    wrapper.unmount()
  })

  it('加载失败：错误可重试', async () => {
    const list = vi
      .spyOn(servicesApi, 'adminUsers')
      .mockRejectedValueOnce(new ApiError(502, '目标服务不可达'))
      .mockResolvedValueOnce(page([user({ id: 1 })]))
    const wrapper = await mountPanel()
    expect(wrapper.get('[role="alert"]').text()).toContain('目标服务不可达')
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(list).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('tbody tr')).toHaveLength(1)
    wrapper.unmount()
  })

  it('空列表给空态文案', async () => {
    vi.spyOn(servicesApi, 'adminUsers').mockResolvedValue(page([]))
    const wrapper = await mountPanel()
    expect(wrapper.text()).toContain('没有匹配的用户')
    wrapper.unmount()
  })
})