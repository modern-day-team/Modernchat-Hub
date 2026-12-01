import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import LoginView from './LoginView.vue'
import RegisterView from './RegisterView.vue'

/**
 * 登录 / 注册页之间的互跳曾经形同虚设：页面写了 <template #footer>，而 AuthCard
 * 没有渲染这个具名插槽，链接被静默丢弃。这里从「用户能看到什么」出发锁住行为，
 * 不再用「用了哪个插槽」这种实现细节。
 */
pinZh()

afterEach(() => {
  document.body.innerHTML = ''
})

describe('认证页互跳', () => {
  it('登录页有「注册」链接，指向 /register', async () => {
    const { global } = await testPlugins('/login')
    const wrapper = mount(LoginView, { global })
    await flushPromises()
    const link = wrapper.get('.auth-card__switch a')
    expect(link.attributes('href')).toBe('/register')
    expect(link.text()).toBe('去注册')
    wrapper.unmount()
  })

  it('注册页有「登录」链接，指向 /login', async () => {
    const { global } = await testPlugins('/register')
    const wrapper = mount(RegisterView, { global })
    await flushPromises()
    const link = wrapper.get('.auth-card__switch a')
    expect(link.attributes('href')).toBe('/login')
    expect(link.text()).toBe('去登录')
    wrapper.unmount()
  })
})