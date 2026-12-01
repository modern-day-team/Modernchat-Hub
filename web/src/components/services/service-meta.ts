/**
 * 服务实例的展示口径（状态文案 / 相对时间 / 类型能力），卡片、概览、弹窗共用一份。
 */
import type { ServiceInstance } from '@/types'

/** 支持「在线更新」的实例类型：对应后端已注册 Updater 的 adapter */
const UPDATE_KINDS = ['modernchat-new', 'modernchat-sso']

export function canUpdate(kind: string): boolean {
  return UPDATE_KINDS.includes(kind)
}

/** 支持远程管理（用户 / 插件 / 公告 / 审计）的实例类型：对应后端已注册 Adminer 的 adapter */
export function canAdmin(kind: string): boolean {
  return kind === 'modernchat-new'
}

export type TagTheme = 'success' | 'danger' | 'warning' | 'default' | 'primary'

export function statusTheme(s: ServiceInstance['lastStatus']): TagTheme {
  return s === 'ok' ? 'success' : s === 'fail' ? 'danger' : 'default'
}

export interface RelativeTime {
  /** i18n 键 */
  key: string
  /** 插值参数（仅分钟 / 小时档用） */
  n?: number
  /** 超过 24 小时：不再给相对档，用绝对时间（原文） */
  absolute?: string
}

/**
 * 相对时间：<1 分钟→dash.justNow、<60 分钟→dash.minutesAgo、<24 小时→dash.hoursAgo；
 * 超过 24 小时返回 key 为空 + absolute（调用方原样展示绝对时间）。
 * 未探测过返回 key=svc.notProbed。
 */
export function relativeTime(iso?: string, now: number = Date.now()): RelativeTime {
  if (!iso) return { key: 'svc.notProbed' }
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return { key: 'svc.notProbed' }
  const mins = Math.floor((now - t) / 60000)
  if (mins < 1) return { key: 'dash.justNow' }
  if (mins < 60) return { key: 'dash.minutesAgo', n: mins }
  const hours = Math.floor(mins / 60)
  if (hours < 24) return { key: 'dash.hoursAgo', n: hours }
  return { key: '', absolute: new Date(t).toLocaleString() }
}

/** 绝对时间（悬停提示 / 详情用），未探测返回空串 */
export function absoluteTime(iso?: string): string {
  return iso ? new Date(iso).toLocaleString() : ''
}

/** 更新模式的展示文案键（未知模式返回 null，调用方原样展示） */
export function updateModeKey(mode?: string): 'upd.modeRelease' | 'upd.modeSource' | null {
  return mode === 'release' ? 'upd.modeRelease' : mode === 'source' ? 'upd.modeSource' : null
}