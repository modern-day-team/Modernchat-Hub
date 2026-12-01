import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

import { servicesApi } from '@/api'
import type { ServiceInstance } from '@/types'

/** 服务实例集合：列表加载、增删改、单条探测结果就地替换 */
export const useInstancesStore = defineStore('instances', () => {
  const list = ref<ServiceInstance[]>([])
  const loading = ref(false)

  /** 本会话内是否已成功拉取过一次 */
  let fetched = false

  async function fetchAll() {
    loading.value = true
    try {
      list.value = await servicesApi.list()
      fetched = true
    } finally {
      loading.value = false
    }
  }

  /**
   * 页面挂载时调用：同一会话内已有数据就不再重复请求（概览与服务管理共用同一份列表，
   * 取代原先每个页面各自拉一次全量）。force=true 强制刷新（「重试 / 刷新」按钮走这条路）。
   * 失败不记为已加载，下次进入页面会重新请求。
   */
  async function ensureLoaded(force = false) {
    if (fetched && !force) return
    await fetchAll()
  }

  /** 增删改只改本地列表（页面在成功后自行决定是否 refresh，避免每步都多一次全量请求） */
  async function create(body: Parameters<typeof servicesApi.create>[0]) {
    const inst = await servicesApi.create(body)
    list.value = [...list.value, inst]
    return inst
  }

  async function update(id: number, body: Parameters<typeof servicesApi.update>[1]) {
    const inst = await servicesApi.update(id, body)
    list.value = list.value.map((i) => (i.id === id ? inst : i))
    return inst
  }

  async function remove(id: number) {
    await servicesApi.remove(id)
    list.value = list.value.filter((i) => i.id !== id)
  }

  /** 立即探测：结果就地替换该行，避免整表刷新 */
  async function check(id: number) {
    const inst = await servicesApi.check(id)
    const idx = list.value.findIndex((i) => i.id === id)
    if (idx >= 0 && list.value[idx]) list.value[idx] = inst
    return inst
  }

  /** 批量并发探测后整表刷新（概览页一键刷新用） */
  async function checkAll() {
    const summary = await servicesApi.checkAll()
    await fetchAll()
    return summary
  }

  /** 最近探测时间的最新值（概览「最近探测」卡片用） */
  const lastCheckedAt = computed(() => {
    let latest = 0
    for (const i of list.value) {
      if (!i.lastCheckAt) continue
      const t = new Date(i.lastCheckAt).getTime()
      if (!Number.isNaN(t) && t > latest) latest = t
    }
    return latest ? new Date(latest).toISOString() : ''
  })

  return { list, loading, lastCheckedAt, fetchAll, ensureLoaded, create, update, remove, check, checkAll }
})
