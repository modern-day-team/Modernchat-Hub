import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { servicesApi } from '@/api'
import type { ServiceInstance } from '@/types'
import { useInstancesStore } from './instances'

/**
 * 「同一数据只渲染一次」的数据侧：概览与服务管理共用 store 里的同一份列表，
 * 进入第二个页面时不再重复拉全量；失败不记为已加载（下次进入会重试）；
 * 用户点「重试 / 刷新」时强制刷新。
 */
function svc(id: number): ServiceInstance {
  return {
    id,
    name: `svc-${id}`,
    baseUrl: 'https://chat.example.com',
    kind: 'modernchat-new',
    authType: 'bearer',
    hasToken: true,
    healthPath: '/api/health',
    versionPath: '/api/version',
    enabled: true,
    lastStatus: 'ok',
    lastVersion: '0.5.0',
    lastCheckAt: '2026-11-30T00:00:00Z',
    createdAt: '2026-11-01T00:00:00Z',
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
})

describe('instances.ensureLoaded', () => {
  it('同一会话内第二次进入不重复请求', async () => {
    const list = vi.spyOn(servicesApi, 'list').mockResolvedValue([svc(1)])
    const store = useInstancesStore()

    await store.ensureLoaded()
    await store.ensureLoaded()
    expect(list).toHaveBeenCalledTimes(1)
    expect(store.list.map((i) => i.id)).toEqual([1])
  })

  it('force=true 强制刷新（重试 / 保存后回读）', async () => {
    const list = vi
      .spyOn(servicesApi, 'list')
      .mockResolvedValueOnce([svc(1)])
      .mockResolvedValueOnce([svc(1), svc(2)])
    const store = useInstancesStore()

    await store.ensureLoaded()
    await store.ensureLoaded(true)
    expect(list).toHaveBeenCalledTimes(2)
    expect(store.list).toHaveLength(2)
  })

  it('首次请求失败不缓存：下一次进入会重新请求并成功', async () => {
    const list = vi
      .spyOn(servicesApi, 'list')
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce([svc(1)])
    const store = useInstancesStore()

    await expect(store.ensureLoaded()).rejects.toThrow('boom')
    await store.ensureLoaded()
    expect(list).toHaveBeenCalledTimes(2)
    expect(store.list).toHaveLength(1)
  })

  it('加载期间 loading 为 true，结束后复位', async () => {
    let resolve!: (v: ServiceInstance[]) => void
    vi.spyOn(servicesApi, 'list').mockReturnValue(new Promise((r) => (resolve = r)))
    const store = useInstancesStore()

    const p = store.ensureLoaded()
    expect(store.loading).toBe(true)
    resolve([svc(1)])
    await p
    expect(store.loading).toBe(false)
  })
})