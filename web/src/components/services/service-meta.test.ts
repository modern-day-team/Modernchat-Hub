import { describe, expect, it } from 'vitest'

import { canAdmin, canUpdate, relativeTime, statusTheme, updateModeKey } from './service-meta'

describe('service-meta', () => {
  it('类型能力：更新看 adapter 白名单，管理仅 modernchat-new', () => {
    expect(canUpdate('modernchat-new')).toBe(true)
    expect(canUpdate('modernchat-sso')).toBe(true)
    expect(canUpdate('generic')).toBe(false)
    expect(canAdmin('modernchat-new')).toBe(true)
    expect(canAdmin('modernchat-sso')).toBe(false)
    expect(canAdmin('generic')).toBe(false)
  })

  it('状态 → 标签主题', () => {
    expect(statusTheme('ok')).toBe('success')
    expect(statusTheme('fail')).toBe('danger')
    expect(statusTheme('unknown')).toBe('default')
  })

  it('相对时间：未探测 / 刚刚 / 分钟 / 小时 / 超一天', () => {
    const now = new Date('2026-11-30T12:00:00Z').getTime()
    expect(relativeTime(undefined, now)).toEqual({ key: 'svc.notProbed' })
    expect(relativeTime('not-a-date', now)).toEqual({ key: 'svc.notProbed' })
    expect(relativeTime('2026-11-30T11:59:30Z', now)).toEqual({ key: 'dash.justNow' })
    expect(relativeTime('2026-11-30T11:30:00Z', now)).toEqual({ key: 'dash.minutesAgo', n: 30 })
    expect(relativeTime('2026-11-30T09:00:00Z', now)).toEqual({ key: 'dash.hoursAgo', n: 3 })
    // 超过 24 小时：不给相对档，返回绝对时间（key 为空）
    const old = relativeTime('2026-11-20T12:00:00Z', now)
    expect(old.key).toBe('')
    expect(old.absolute).toBeTruthy()
  })

  it('更新模式文案键，未知模式交给调用方原样展示', () => {
    expect(updateModeKey('release')).toBe('upd.modeRelease')
    expect(updateModeKey('source')).toBe('upd.modeSource')
    expect(updateModeKey('custom')).toBeNull()
    expect(updateModeKey(undefined)).toBeNull()
  })
})