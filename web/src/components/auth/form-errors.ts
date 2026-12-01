/**
 * 认证表单的校验规则（纯函数，登录 / 注册共用，便于单测）。
 *
 * 规则口径沿用重构前 LoginView / RegisterView 的 TDesign rules：
 * - 登录：用户名、密码必填；
 * - 注册：用户名必填且 ≤20；密码必填、6–72 位；两次密码一致；邮箱可选但格式必须合法。
 * 调用方把规则返回的文案键交给 t() 得到当前语言下的提示。
 */

export type FieldError = string

/** 校验结果：值为错误文案键（i18n key），空对象表示全部通过 */
export type FieldErrors<K extends string> = Partial<Record<K, FieldError>>

export const USERNAME_MAX = 20
export const PASSWORD_MIN = 6
export const PASSWORD_MAX = 72

/** 基础邮箱格式：与旧规则 /.+@.+\..+/ 等价，不放宽也不收紧 */
export function isEmailLike(v: string): boolean {
  return /.+@.+\..+/.test(v)
}

export interface LoginValues {
  username: string
  password: string
}

export function validateLogin(v: LoginValues): FieldErrors<keyof LoginValues> {
  const e: FieldErrors<keyof LoginValues> = {}
  if (!v.username.trim()) e.username = 'auth.usernameRequired'
  if (!v.password) e.password = 'auth.passwordRequired'
  return e
}

export interface RegisterValues {
  username: string
  nickname: string
  email: string
  password: string
  confirm: string
  setupToken: string
}

export function validateRegister(v: RegisterValues): FieldErrors<keyof RegisterValues> {
  const e: FieldErrors<keyof RegisterValues> = {}
  const username = v.username.trim()
  if (!username) e.username = 'auth.usernameRequired'
  // 按码点计数：与后端「用户名最多 20 个字符」的口径一致（emoji 算 1 个）
  else if ([...username].length > USERNAME_MAX) e.username = 'auth.usernameMax'

  if (!v.password) e.password = 'auth.passwordRequired'
  else {
    const len = [...v.password].length
    if (len < PASSWORD_MIN || len > PASSWORD_MAX) e.password = 'auth.passwordLen'
  }

  // 确认密码：主密码本身不合规时不重复报错，只报「不一致」之外的那一处
  if (!v.confirm) e.confirm = 'auth.passwordRequired'
  else if (v.confirm !== v.password) e.confirm = 'auth.pwdMismatch'

  const email = v.email.trim()
  if (email && !isEmailLike(email)) e.email = 'auth.emailInvalid'

  return e
}

/** 是否有任一字段出错（提交前快速判断） */
export function hasErrors(e: Record<string, string | undefined>): boolean {
  return Object.values(e).some(Boolean)
}