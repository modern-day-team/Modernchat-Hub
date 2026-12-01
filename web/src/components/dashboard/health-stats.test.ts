import { describe, expect, it } from 'vitest'

import type { ServiceInstance } from '@/types'
import { healthCounts, healthPercent } from './health-stats'

function svc(p: Partial<ServiceInstance> & { id: number }): ServiceInstance {
  return {
    name: `s${p.id}`,
    baseUrl: 'http://x',
    kind: 'generic',
    authType: 'none',
    hasToken: false,
    healthPath: '/api/health',
    versionPath: '/api/version',
    enabled: true,
    lastStatus: 'unknown',
    createdAt: '2026-11-01T00:00:00Z',
    ...p,
  }
}

describe('healthCounts / healthPercent', () => {
  const list = [
    svc({ id: 1, lastStatus: 'ok' }),
    svc({ id: 2, lastStatus: 'ok' }),
    svc({ id: 3, lastStatus: 'fail', enabled: false }),
    svc({ id: 4, lastStatus: 'unknown' }),
  ]

  it('按状态与启用态计数', () => {
    expect(healthCounts(list)).toEqual({ total: 4, ok: 2, fail: 1, unknown: 1, enabled: 3, disabled: 1 })
  })

  it('百分比合计恒为 100（余数归「未探测」）', () => {
    const p = healthPercent(healthCounts([svc({ id: 1, lastStatus: 'ok' }), svc({ id: 2 }), svc({ id: 3 })]))
    expect(p.ok + p.fail + p.unknown).toBe(100)
    expect(p.ok).toBe(33)
  })

  it('空列表不给 NaN', () => {
    expect(healthPercent(healthCounts([]))).toEqual({ ok: 0, fail: 0, unknown: 0 })
  })
})
