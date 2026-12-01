/**
 * 概览页的健康口径（纯函数，便于单测）。
 */
import type { ServiceInstance } from '@/types'

export interface HealthCounts {
  total: number
  ok: number
  fail: number
  unknown: number
  enabled: number
  disabled: number
}

export function healthCounts(list: ServiceInstance[]): HealthCounts {
  let ok = 0
  let fail = 0
  let enabled = 0
  for (const i of list) {
    if (i.lastStatus === 'ok') ok += 1
    else if (i.lastStatus === 'fail') fail += 1
    if (i.enabled) enabled += 1
  }
  return {
    total: list.length,
    ok,
    fail,
    unknown: list.length - ok - fail,
    enabled,
    disabled: list.length - enabled,
  }
}

export interface HealthPercent {
  ok: number
  fail: number
  unknown: number
}

/** 百分比（整数）：total=0 时全为 0，避免 NaN；四舍五入后余数归到「未探测」保证合计 100 */
export function healthPercent(c: HealthCounts): HealthPercent {
  if (c.total === 0) return { ok: 0, fail: 0, unknown: 0 }
  const ok = Math.round((c.ok / c.total) * 100)
  const fail = Math.round((c.fail / c.total) * 100)
  return { ok, fail, unknown: Math.max(0, 100 - ok - fail) }
}
