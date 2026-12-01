import { describe, expect, it } from 'vitest'

import { hasErrors, PASSWORD_MAX, USERNAME_MAX, validateLogin, validateRegister } from './form-errors'

describe('validateLogin', () => {
  it('用户名与密码都必填（仅空白视为未填）', () => {
    expect(validateLogin({ username: '', password: '' })).toEqual({
      username: 'auth.usernameRequired',
      password: 'auth.passwordRequired',
    })
    expect(validateLogin({ username: '   ', password: 'x' })).toEqual({ username: 'auth.usernameRequired' })
  })

  it('填好即通过（不校验长度，交由后端判断）', () => {
    expect(validateLogin({ username: 'alice', password: 'x' })).toEqual({})
  })
})

describe('validateRegister', () => {
  const base = { username: 'alice', nickname: '', email: '', password: 'secret1', confirm: 'secret1', setupToken: '' }

  it('合法输入通过', () => {
    expect(validateRegister(base)).toEqual({})
    expect(hasErrors(validateRegister(base))).toBe(false)
  })

  it('用户名超过 20 个字符报错，正好 20 通过', () => {
    expect(validateRegister({ ...base, username: 'a'.repeat(USERNAME_MAX) })).toEqual({})
    expect(validateRegister({ ...base, username: 'a'.repeat(USERNAME_MAX + 1) }).username).toBe('auth.usernameMax')
    // 前后空白不计入长度
    expect(validateRegister({ ...base, username: `  ${'a'.repeat(USERNAME_MAX)}  ` })).toEqual({})
  })

  it('用户名按码点计数：20 个 emoji 合法，21 个报错', () => {
    expect(validateRegister({ ...base, username: '😀'.repeat(20) }).username).toBeUndefined()
    expect(validateRegister({ ...base, username: '😀'.repeat(21) }).username).toBe('auth.usernameMax')
  })

  it('密码长度 6–72：边界与越界', () => {
    const p5 = 'a'.repeat(5)
    const p6 = 'a'.repeat(6)
    const p72 = 'a'.repeat(PASSWORD_MAX)
    const p73 = 'a'.repeat(PASSWORD_MAX + 1)
    expect(validateRegister({ ...base, password: p5, confirm: p5 }).password).toBe('auth.passwordLen')
    expect(validateRegister({ ...base, password: p6, confirm: p6 })).toEqual({})
    expect(validateRegister({ ...base, password: p72, confirm: p72 })).toEqual({})
    expect(validateRegister({ ...base, password: p73, confirm: p73 }).password).toBe('auth.passwordLen')
  })

  it('两次密码不一致报错；确认密码为空报必填', () => {
    expect(validateRegister({ ...base, confirm: 'secret2' }).confirm).toBe('auth.pwdMismatch')
    expect(validateRegister({ ...base, confirm: '' }).confirm).toBe('auth.passwordRequired')
  })

  it('邮箱可选，但填了就必须合法', () => {
    expect(validateRegister({ ...base, email: '' }).email).toBeUndefined()
    expect(validateRegister({ ...base, email: 'a@b.co' }).email).toBeUndefined()
    expect(validateRegister({ ...base, email: 'not-an-email' }).email).toBe('auth.emailInvalid')
    expect(validateRegister({ ...base, email: 'a@b' }).email).toBe('auth.emailInvalid')
  })

  it('一次返回多个字段错误', () => {
    const e = validateRegister({ ...base, username: '', password: '1', confirm: '2', email: 'x' })
    expect(Object.keys(e).sort()).toEqual(['confirm', 'email', 'password', 'username'])
  })

  it('安装令牌不参与前端校验', () => {
    expect(validateRegister({ ...base, setupToken: ' 任意值 ' })).toEqual({})
  })
})