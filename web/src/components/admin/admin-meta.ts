/**
 * 远程管理面板的展示口径（纯函数，便于单测）。
 */
import type { TargetAdminUser } from '@/types'

/** 封禁天数合法区间：0 = 永久，上限 3650（与目标服务口径一致） */
export const BAN_DAYS_MAX = 3650

export function parseBanDays(raw: string): number | null {
  const v = Number.parseInt(raw.trim(), 10)
  if (Number.isNaN(v) || String(v) !== raw.trim()) return null
  return v >= 0 && v <= BAN_DAYS_MAX ? v : null
}

export function isBanned(u: TargetAdminUser): boolean {
  return !!u.bannedUntil
}

/** 运行时长：d/h、h/m、m 三档 */
export function uptimeText(sec?: number): string {
  if (sec === undefined || sec === null || Number.isNaN(sec) || sec < 0) return '—'
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`
}

/** 分页：页码夹在 [1, totalPages] */
export function clampPage(page: number, totalPages: number): number {
  return Math.min(Math.max(1, Math.trunc(page)), Math.max(1, totalPages))
}

export function totalPagesOf(total: number, pageSize: number): number {
  if (total <= 0 || pageSize <= 0) return 1
  return Math.ceil(total / pageSize)
}

/** 封禁流程的前置校验：天数合法才允许提交；返回错误文案键或 null */
export function validateBanDays(raw: string): 'adm.badDays' | null {
  return parseBanDays(raw) === null ? 'adm.badDays' : null
}