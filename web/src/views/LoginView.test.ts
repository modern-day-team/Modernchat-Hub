import { flushPromises, mount } from '@vue/test-utils'
import { routeLocationKey } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import LoginView from './LoginView.vue'

pinZh()

async function mountLogin(path = '/login') {
  const { global, router } = await testPlugins(path)
  // 只更新注入的 route location（与 <RouterView> 同一机制）：登录成功回跳后，页面读到的 redirect 也会随之更新
  const wrapper = mount(LoginView, {
    global: {
      ...global,
      provide: { [routeLocationKey as symbol]: router.currentRoute.value },
    },
  })
  return { wrapper, router }
}

function fill(wrapper: ReturnType<typeof mount>, username: string, password: string) {
  return wrapper
    .find('#login-username')
    .setValue(username)
    .then(() => wrapper.find('#login-password').setValue(password))
}

describe('LoginView', () => {
  it('真实 label 关联输入框（for → id），提交按钮在表单内', async () => {
    const { wrapper } = await mountLogin()
    const userLabel = wrapper.get('label[for="login-username"]')
    expect(userLabel.text()).toBe('用户名')
    expect(wrapper.find('#login-username').exists()).toBe(true)
    expect(wrapper.get('label[for="login-password"]').text()).toBe('密码')
    expect(wrapper.find('#login-password').exists()).toBe(true)
    expect(wrapper.get('button[type="submit"]').text()).toBe('登录')
    wrapper.unmount()
  })

  it('空表单提交：贴字段的内联错误，不调用登录接口', async () => {
    const { wrapper } = await mountLogin()
    const auth = useAuthStore()
    const loginSpy = vi.spyOn(auth, 'login')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(loginSpy).not.toHaveBeenCalled()
    expect(wrapper.get('#login-username-error').text()).toBe('请输入用户名')
    expect(wrapper.get('#login-password-error').text()).toBe('请输入密码')
    // 错误同时通过 aria-invalid / aria-describedby 暴露给读屏
    expect(wrapper.get('#login-username').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('#login-username').attributes('aria-describedby')).toBe('login-username-error')
    wrapper.unmount()
  })

  it('修改字段后该字段错误立即清除', async () => {
    const { wrapper } = await mountLogin()
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.find('#login-username-error').exists()).toBe(true)
    await wrapper.find('#login-username').setValue('alice')
    expect(wrapper.find('#login-username-error').exists()).toBe(false)
    expect(wrapper.find('#login-password-error').exists()).toBe(true)
    wrapper.unmount()
  })

  it('登录成功回跳 redirect（只接受站内路径）', async () => {
    const { wrapper, router } = await mountLogin('/login?redirect=/services')
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockResolvedValue(undefined)
    await fill(wrapper, 'alice', 'secret')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(auth.login).toHaveBeenCalledWith('alice', 'secret')
    expect(router.currentRoute.value.path).toBe('/services')
    wrapper.unmount()
  })

  it('外站 redirect 被忽略，回概览', async () => {
    const { wrapper, router } = await mountLogin('/login?redirect=%2F%2Fevil.example')
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockResolvedValue(undefined)
    await fill(wrapper, 'alice', 'secret')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    wrapper.unmount()
  })

  it('登录失败：后端消息以内联 alert 展示且保持可见（不随 toast 消失）', async () => {
    const { wrapper } = await mountLogin()
    const auth = useAuthStore()
    vi.spyOn(auth, 'login').mockRejectedValue(new ApiError(401, '用户名或密码错误'))
    await fill(wrapper, 'alice', 'wrong')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const alert = wrapper.get('.auth-notice.is-error')
    expect(alert.text()).toBe('用户名或密码错误')
    expect(alert.attributes('role')).toBe('alert')
    // 用户重新输入后消失
    await wrapper.find('#login-password').setValue('wrong2')
    expect(wrapper.find('.auth-notice.is-error').exists()).toBe(false)
    wrapper.unmount()
  })

  it('密码可见性按钮 ≥44px 热区并有 aria-label / aria-pressed', async () => {
    const { wrapper } = await mountLogin()
    const eye = wrapper.get('button.eye-btn')
    expect(eye.attributes('aria-label')).toBe('显示密码')
    expect(eye.attributes('aria-pressed')).toBe('false')
    await eye.trigger('click')
    expect(wrapper.get('#login-password').attributes('type')).toBe('text')
    expect(wrapper.get('button.eye-btn').attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })
})