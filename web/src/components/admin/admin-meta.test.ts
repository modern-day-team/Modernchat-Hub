import { describe, expect, it } from 'vitest'

import { clampPage, isBanned, parseBanDays, totalPagesOf, uptimeText, validateBanDays } from './admin-meta'

describe('admin-meta', () => {
  it('封禁天数：0（永久）到 3650 合法，其余拒绝', () => {
    expect(parseBanDays('0')).toBe(0)
    expect(parseBanDays('7')).toBe(7)
    expect(parseBanDays('3650')).toBe(3650)
    expect(parseBanDays('3651')).toBeNull()
    expect(parseBanDays('-1')).toBeNull()
    expect(parseBanDays('abc')).toBeNull()
    expect(parseBanDays('')).toBeNull()
    expect(parseBanDays('1.5')).toBeNull()
    expect(parseBanDays(' 7 ')).toBe(7)
  })

  it('validateBanDays 返回文案键', () => {
    expect(validateBanDays('bad')).toBe('adm.badDays')
    expect(validateBanDays('30')).toBeNull()
  })

  it('isBanned 看 bannedUntil', () => {
    expect(isBanned({ id: 1, username: 'a', nickname: 'A', role: 'user', bannedUntil: '2026-12-01T00:00:00Z' })).toBe(
      true,
    )
    expect(isBanned({ id: 1, username: 'a', nickname: 'A', role: 'user' })).toBe(false)
  })

  it('uptime 三档 + 非法值', () => {
    expect(uptimeText(90)).toBe('1m')
    expect(uptimeText(3600 + 61)).toBe('1h 1m')
    expect(uptimeText(86400 * 2 + 3600 * 3)).toBe('2d 3h')
    expect(uptimeText(undefined)).toBe('—')
    expect(uptimeText(-5)).toBe('—')
  })

  it('分页：页数取整上界，页码夹紧', () => {
    expect(totalPagesOf(0, 20)).toBe(1)
    expect(totalPagesOf(21, 20)).toBe(2)
    expect(totalPagesOf(20, 20)).toBe(1)
    expect(clampPage(0, 3)).toBe(1)
    expect(clampPage(4, 3)).toBe(3)
    expect(clampPage(2.9, 3)).toBe(2)
  })
})