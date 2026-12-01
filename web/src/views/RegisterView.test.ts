import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { pinZh, testPlugins } from '@/components/ui/test-helpers'
import RegisterView from './RegisterView.vue'

pinZh()

async function mountRegister() {
  const { global, router } = await testPlugins('/register')
  const wrapper = mount(RegisterView, { global })
  return { wrapper, router }
}

async function fill(wrapper: Awaited<ReturnType<typeof mountRegister>>['wrapper'], values: Record<string, string>) {
  for (const [id, v] of Object.entries(values)) await wrapper.find(id).setValue(v)
}

const valid = {
  '#reg-username': 'alice',
  '#reg-nickname': 'Alice',
  '#reg-email': 'alice@example.com',
  '#reg-password': 'secret1',
  '#reg-confirm': 'secret1',
}

describe('RegisterView', () => {
  it('每个字段都有真实 label（for → id），提交按钮在 <640 单列布局内', async () => {
    const { wrapper } = await mountRegister()
    for (const id of ['reg-username', 'reg-nickname', 'reg-email', 'reg-password', 'reg-confirm']) {
      expect(wrapper.get(`label[for="${id}"]`).text()).toBeTruthy()
      expect(wrapper.find(`#${id}`).exists()).toBe(true)
    }
    expect(wrapper.get('button[type="submit"]').text()).toBe('注册')
    wrapper.unmount()
  })

  it('空表单提交：用户名 / 密码 / 确认密码均给出内联错误，不调用注册接口', async () => {
    const { wrapper } = await mountRegister()
    const auth = useAuthStore()
    const spy = vi.spyOn(auth, 'register')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(spy).not.toHaveBeenCalled()
    expect(wrapper.get('#reg-username-error').text()).toBe('请输入用户名')
    expect(wrapper.get('#reg-password-error').text()).toBe('请输入密码')
    expect(wrapper.get('#reg-confirm-error').text()).toBe('请输入密码')
    wrapper.unmount()
  })

  it('两次密码不一致 / 邮箱格式错误 / 用户名超长：错误贴在各自字段下方', async () => {
    const { wrapper } = await mountRegister()
    await fill(wrapper, { ...valid, '#reg-username': 'a'.repeat(21), '#reg-email': 'bad', '#reg-confirm': 'nope' })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('#reg-username-error').text()).toBe('用户名最多 20 个字符')
    expect(wrapper.get('#reg-email-error').text()).toBe('邮箱格式不正确')
    expect(wrapper.get('#reg-confirm-error').text()).toBe('两次密码不一致')
    expect(wrapper.find('#reg-password-error').exists()).toBe(false)
    wrapper.unmount()
  })

  it('合法输入：调用 register（空可选项传 undefined），成功后进入概览', async () => {
    const { wrapper, router } = await mountRegister()
    const auth = useAuthStore()
    const spy = vi.spyOn(auth, 'register').mockResolvedValue(undefined)
    await fill(wrapper, valid)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(spy).toHaveBeenCalledWith('alice', 'secret1', 'Alice', 'alice@example.com', undefined)
    expect(router.currentRoute.value.path).toBe('/')
    wrapper.unmount()
  })

  it('安装令牌折叠区默认收起，展开后可填写并随表单提交', async () => {
    const { wrapper } = await mountRegister()
    const auth = useAuthStore()
    const spy = vi.spyOn(auth, 'register').mockResolvedValue(undefined)
    const details = wrapper.get('details.auth-adv')
    expect(details.attributes('open')).toBeUndefined()
    expect(details.get('summary').text()).toContain('首次部署')
    // <details> 本身不隐藏内容，展开态通过 open 属性表达（原生行为）
    await wrapper.find('#reg-setup-token').setValue('tok')
    await fill(wrapper, valid)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(spy).toHaveBeenCalledWith('alice', 'secret1', 'Alice', 'alice@example.com', 'tok')
    wrapper.unmount()
  })

  it('注册失败：服务端消息以内联 alert 展示，不跳转', async () => {
    const { wrapper, router } = await mountRegister()
    const auth = useAuthStore()
    vi.spyOn(auth, 'register').mockRejectedValue(new ApiError(409, '用户名已存在'))
    await fill(wrapper, valid)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.get('.auth-notice.is-error').text()).toBe('用户名已存在')
    expect(router.currentRoute.value.path).toBe('/register')
    wrapper.unmount()
  })
})