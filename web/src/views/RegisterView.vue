<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AuthSplit from '@/components/auth/AuthSplit.vue'
import { Form as TForm, FormItem as TFormItem, MessagePlugin } from 'tdesign-vue-next'
import type { FormProps } from 'tdesign-vue-next'

import { ApiError } from '@/api/client'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()

const form = reactive({ username: '', password: '', confirm: '', nickname: '', email: '', setupToken: '' })
const loading = ref(false)

// 密码可见性切换（密码/确认密码各一个眼睛按钮）
const showPwd = ref(false)
const showConfirm = ref(false)

// 安装令牌折叠：普通用户不需要看到（仅首个注册账号需要），默认收起
const advOpen = ref(false)
/* 提交失败的内联错误：比 toast 更靠近表单且不自动消失 */
const error = ref('')

const rules: FormProps['rules'] = {
  username: [
    { required: true, message: t('auth.usernameRequired') },
    { max: 20, message: t('auth.usernameMax') },
  ],
  password: [
    { required: true, message: t('auth.passwordRequired') },
    { min: 6, max: 72, message: t('auth.passwordLen') },
  ],
  confirm: [
    {
      required: true,
      validator: (v: string) => v === form.password,
      message: t('auth.pwdMismatch'),
    },
  ],
  email: [{ validator: (v: string) => !v || /.+@.+\..+/.test(v), message: t('auth.emailInvalid') }],
}

/** TForm 的 submit：Enter 与按钮统一走校验→提交（沿用项目组 AuthView 模式） */
function onSubmit({ validateResult }: { validateResult: boolean | Record<string, unknown> }) {
  if (validateResult !== true || loading.value) return
  loading.value = true
  error.value = ''
  auth
    // 注册成功后 store 内自动登录
    .register(form.username, form.password, form.nickname, form.email || undefined, form.setupToken || undefined)
    .then(() => {
      MessagePlugin.success(t('auth.registered'))
      void router.push('/')
    })
    .catch((e: unknown) => {
      error.value = e instanceof ApiError ? e.message : t('auth.failed')
      MessagePlugin.error(error.value)
    })
    .finally(() => {
      loading.value = false
    })
}
</script>

<template>
  <AuthSplit app-name="ModernChat Hub" mark-text="H" :subtitle="t('app.subtitle')" :facts="[t('auth.fact1'), t('auth.fact2'), t('auth.fact3')]">
  <main class="auth-card">
    <div class="auth-card__brand">
      <span class="auth-card__logo" aria-hidden="true">H</span>
      <div>
        <div class="auth-card__app">{{ t('app.name') }}</div>
        <div class="auth-card__subtitle-app">{{ t('app.subtitle') }}</div>
      </div>
    </div>

    <header class="auth-card__header">
      <h1 class="auth-card__title">{{ t('auth.register') }}</h1>
      <p class="auth-card__subtitle">{{ t('auth.registerSubtitle') }}</p>
    </header>

    <TForm :data="form" :rules="rules" label-width="0" @submit="onSubmit">
      <TFormItem name="username">
        <label class="field-label" for="f-username">{{ t('auth.username') }}</label>
        <UiInput id="f-username" size="large" v-model="form.username" :placeholder="t('auth.username')" :aria-label="t('auth.username')" clearable />
      </TFormItem>
      <TFormItem name="nickname">
        <label class="field-label" for="f-nickname">{{ t('auth.nickname') }}</label>
        <UiInput id="f-nickname" size="large" v-model="form.nickname" :placeholder="t('auth.nickname')" :aria-label="t('auth.nickname')" clearable />
      </TFormItem>
      <TFormItem name="email">
        <label class="field-label" for="f-email">{{ t('auth.email') }}</label>
        <UiInput id="f-email" size="large" v-model="form.email" type="email" :placeholder="t('auth.email')" :aria-label="t('auth.email')" clearable />
      </TFormItem>
      <TFormItem name="password">
        <label class="field-label" for="f-password">{{ t('auth.password') }}</label>
        <UiInput id="f-password"
          size="large"
          v-model="form.password"
          :type="showPwd ? 'text' : 'password'"
          :placeholder="t('auth.password')"
          :aria-label="t('auth.password')"
          clearable
        >
          <template #suffix>
            <button type="button" class="eye-btn" :aria-label="showPwd ? t('auth.hidePwd') : t('auth.showPwd')" :aria-pressed="showPwd" @click="showPwd = !showPwd">
              <i :class="showPwd ? 'i-lucide-eye' : 'i-lucide-eye-off'" aria-hidden="true" />
            </button>
          </template>
        </UiInput>
      </TFormItem>
      <TFormItem name="confirm">
        <label class="field-label" for="f-confirm">{{ t('auth.confirmPassword') }}</label>
        <UiInput id="f-confirm"
          size="large"
          v-model="form.confirm"
          :type="showConfirm ? 'text' : 'password'"
          :placeholder="t('auth.confirmPassword')"
          :aria-label="t('auth.confirmPassword')"
          clearable
        >
          <template #suffix>
            <button type="button" class="eye-btn" :aria-label="showConfirm ? t('auth.hidePwd') : t('auth.showPwd')" :aria-pressed="showConfirm" @click="showConfirm = !showConfirm">
              <i :class="showConfirm ? 'i-lucide-eye' : 'i-lucide-eye-off'" aria-hidden="true" />
            </button>
          </template>
        </UiInput>
      </TFormItem>
      <!-- 提交失败的持久内联提示（错误说明靠近表单，不随 toast 消失） -->
      <p v-if="error" class="auth-card__error" role="alert">{{ error }}</p>
      <!-- 安装令牌折叠进「首次部署」：普通注册流程不出现，避免认知负担 -->
      <div class="adv">
        <button type="button" class="adv__toggle" :aria-expanded="advOpen" @click="advOpen = !advOpen">
          <i :class="advOpen ? 'adv__chevron adv__chevron--open i-lucide-chevron-right' : 'adv__chevron i-lucide-chevron-right'" aria-hidden="true" />
          {{ t('auth.advToggle') }}
        </button>
        <TFormItem v-show="advOpen" name="setupToken">
          <label class="field-label" for="f-setuptoken">{{ t('auth.setupToken') }}</label>
          <UiInput id="f-setuptoken" size="large" v-model="form.setupToken" :placeholder="t('auth.setupToken')" :aria-label="t('auth.setupToken')" clearable />
        </TFormItem>
        <p v-show="advOpen" class="adv__hint">{{ t('auth.advHint') }}</p>
      </div>
      <UiButton theme="primary" type="submit" block size="large" :loading="loading" class="auth-card__submit">
        {{ t('auth.register') }}
      </UiButton>
      <p class="auth-card__terms">{{ t('auth.terms') }}</p>
    </TForm>

    <p class="auth-card__hint">{{ t('auth.initHint') }}</p>
    <div class="auth-card__divider">
      <span>{{ t('auth.hasAccount') }}</span>
    </div>
    <router-link to="/login" class="auth-card__link">{{ t('auth.toLogin') }}</router-link>
  </main>
  </AuthSplit>
</template>

<style scoped>
/* 卡片宽度由 App.vue 外层的 .mc-container--narrow（400 档容器）统一限宽 */
/* 表单列的表面由 AuthSplit 分屏容器提供，卡片本身只负责内容宽度 */
.auth-card {
  width: 100%;
  max-width: 380px;
  margin-inline: auto;
}

.auth-card__brand {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  padding-bottom: var(--mc-sp-5);
  margin-bottom: var(--mc-sp-6);
  border-bottom: 1px solid var(--mc-hairline);
}

.auth-card__logo {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: var(--mc-radius-md);
  background: var(--td-brand-color);
  color: var(--td-text-color-anti);
  font-size: var(--mc-fs-title);
  font-weight: 600;
}

.auth-card__app {
  font-size: var(--mc-fs-emphasis);
  font-weight: 600;
  line-height: var(--mc-lh-snug);
}

.auth-card__subtitle-app {
  font-size: var(--mc-fs-caption);
  color: var(--td-text-color-placeholder);
}

.auth-card__header {
  margin-bottom: var(--mc-sp-6);
}

.auth-card__title {
  font-size: var(--mc-fs-heading);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: var(--mc-lh-tight);
  margin: 0 0 var(--mc-sp-1);
}

.auth-card__subtitle {
  margin: 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.auth-card__hint {
  margin: var(--mc-sp-3) 0 0;
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--mc-brand-soft);
  color: var(--td-brand-color);
  font-size: var(--mc-fs-sm);
  text-align: center;
}

/* 表单项间距放宽一格 */
:deep(.t-form__item) {
  margin-bottom: var(--mc-sp-5);
}

/* 校验错误文案与输入框拉开一点，避免贴脸 */
:deep(.t-input__extra) {
  margin-top: var(--mc-sp-2);
}

.auth-card__submit {
  margin-top: var(--mc-sp-6); /* 再降一档：与错误提示/密码框拉开 */
}

/* 「首次部署」折叠区：安装令牌收纳于此 */
.adv {
  margin-bottom: var(--mc-sp-4);
}

.adv__toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--mc-sp-1);
  padding: 0;
  border: none;
  background: transparent;
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
  cursor: pointer;
}

.adv__toggle:hover {
  color: var(--td-brand-color);
}

.adv__toggle:focus-visible {
  outline: 2px solid var(--td-brand-color);
  outline-offset: 2px;
  border-radius: var(--mc-radius-sm);
}

.adv__chevron {
  transition: transform var(--mc-dur-instant) var(--mc-ease-out);
}

.adv__chevron--open {
  transform: rotate(90deg);
}

.adv__hint {
  margin: var(--mc-sp-2) 0 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-placeholder);
}

/* 协议声明：合规性要求，弱化呈现 */
.auth-card__terms {
  margin: var(--mc-sp-3) 0 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-placeholder);
  text-align: center;
}

@media (prefers-reduced-motion: reduce) {
  .adv__chevron {
    transition: none;
  }
}

/* 密码可见性切换按钮 */
.eye-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin-right: calc(var(--mc-sp-1) * -1);
  font-size: 16px;
  border: none;
  border-radius: var(--mc-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  cursor: pointer;
}

.eye-btn:hover {
  color: var(--td-text-color-primary);
  background: var(--td-bg-color-container-hover);
}

.eye-btn:focus-visible {
  outline: 2px solid var(--td-brand-color);
  outline-offset: 1px;
}

.auth-card__error {
  margin: 0 0 var(--mc-sp-3);
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-error-color-1, rgba(227, 77, 89, 0.08));
  color: var(--td-error-color);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
}

.auth-card__divider {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  margin: var(--mc-sp-4) 0 var(--mc-sp-3);
  color: var(--td-text-color-placeholder);
  font-size: var(--mc-fs-sm);
}

.auth-card__divider::before,
.auth-card__divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--mc-hairline);
}

.auth-card__link {
  display: block;
  text-align: center;
  font-size: var(--mc-fs-sm);
  font-weight: 500;
}
</style>
