<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import AuthCard from '@/components/auth/AuthCard.vue'
import { hasErrors, validateRegister, type FieldErrors } from '@/components/auth/form-errors'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()

const form = reactive({ username: '', nickname: '', email: '', password: '', confirm: '', setupToken: '' })
const showPwd = ref(false)
const showConfirm = ref(false)
const loading = ref(false)
const errors = ref<FieldErrors<keyof typeof form>>({})
const formError = ref('')

function validate(): boolean {
  errors.value = validateRegister(form)
  return !hasErrors(errors.value)
}

function onInput(field: keyof typeof form) {
  if (errors.value[field]) {
    const next = { ...errors.value }
    delete next[field]
    errors.value = next
  }
  formError.value = ''
}

async function onSubmit() {
  if (loading.value) return
  formError.value = ''
  if (!validate()) return
  loading.value = true
  try {
    // 注册成功后 store 内自动登录（后端注册接口只返回用户本体）
    await auth.register(
      form.username.trim(),
      form.password,
      form.nickname.trim(),
      form.email.trim() || undefined,
      form.setupToken.trim() || undefined,
    )
    await router.push('/')
  } catch (e) {
    formError.value = e instanceof ApiError ? e.message : t('auth.failed')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AuthCard :title="t('auth.register')" :subtitle="t('auth.registerSubtitle')">
    <form class="auth-form" novalidate @submit.prevent="onSubmit">
      <div class="auth-form__cols">
        <div class="auth-field auth-field--wide">
          <label class="auth-field__label" for="reg-username">{{ t('auth.username') }}</label>
          <UiInput
            id="reg-username"
            v-model="form.username"
            size="large"
            autocomplete="username"
            :maxlength="20"
            clearable
            :invalid="!!errors.username"
            :aria-describedby="errors.username ? 'reg-username-error' : undefined"
            @input="onInput('username')"
          />
          <p v-if="errors.username" id="reg-username-error" class="auth-field__error" role="alert">
            {{ t(errors.username) }}
          </p>
        </div>

        <div class="auth-field">
          <label class="auth-field__label" for="reg-nickname">{{ t('auth.nickname') }}</label>
          <UiInput
            id="reg-nickname"
            v-model="form.nickname"
            size="large"
            autocomplete="nickname"
            clearable
            @input="onInput('nickname')"
          />
        </div>

        <div class="auth-field">
          <label class="auth-field__label" for="reg-email">{{ t('auth.email') }}</label>
          <UiInput
            id="reg-email"
            v-model="form.email"
            size="large"
            type="email"
            autocomplete="email"
            clearable
            :invalid="!!errors.email"
            :aria-describedby="errors.email ? 'reg-email-error' : undefined"
            @input="onInput('email')"
          />
          <p v-if="errors.email" id="reg-email-error" class="auth-field__error" role="alert">
            {{ t(errors.email) }}
          </p>
        </div>

        <div class="auth-field">
          <label class="auth-field__label" for="reg-password">{{ t('auth.password') }}</label>
          <UiInput
            id="reg-password"
            v-model="form.password"
            size="large"
            :type="showPwd ? 'text' : 'password'"
            autocomplete="new-password"
            :invalid="!!errors.password"
            :aria-describedby="errors.password ? 'reg-password-error' : undefined"
            @input="onInput('password')"
          >
            <template #suffix>
              <button
                type="button"
                class="eye-btn"
                :aria-label="showPwd ? t('auth.hidePwd') : t('auth.showPwd')"
                :aria-pressed="showPwd"
                :title="showPwd ? t('auth.hidePwd') : t('auth.showPwd')"
                @click="showPwd = !showPwd"
              >
                <i :class="showPwd ? 'i-lucide-eye' : 'i-lucide-eye-off'" aria-hidden="true" />
              </button>
            </template>
          </UiInput>
          <p v-if="errors.password" id="reg-password-error" class="auth-field__error" role="alert">
            {{ t(errors.password) }}
          </p>
          <p v-else class="auth-field__hint">{{ t('auth.passwordLen') }}</p>
        </div>

        <div class="auth-field">
          <label class="auth-field__label" for="reg-confirm">{{ t('auth.confirmPassword') }}</label>
          <UiInput
            id="reg-confirm"
            v-model="form.confirm"
            size="large"
            :type="showConfirm ? 'text' : 'password'"
            autocomplete="new-password"
            :invalid="!!errors.confirm"
            :aria-describedby="errors.confirm ? 'reg-confirm-error' : undefined"
            @input="onInput('confirm')"
          >
            <template #suffix>
              <button
                type="button"
                class="eye-btn"
                :aria-label="showConfirm ? t('auth.hidePwd') : t('auth.showPwd')"
                :aria-pressed="showConfirm"
                :title="showConfirm ? t('auth.hidePwd') : t('auth.showPwd')"
                @click="showConfirm = !showConfirm"
              >
                <i :class="showConfirm ? 'i-lucide-eye' : 'i-lucide-eye-off'" aria-hidden="true" />
              </button>
            </template>
          </UiInput>
          <p v-if="errors.confirm" id="reg-confirm-error" class="auth-field__error" role="alert">
            {{ t(errors.confirm) }}
          </p>
        </div>
      </div>

      <!-- 安装令牌：原生 <details>，键盘与读屏均可操作 -->
      <details class="auth-adv">
        <summary class="auth-adv__summary">
          <i class="auth-adv__chevron i-lucide-chevron-right" aria-hidden="true" />
          {{ t('auth.advToggle') }}
        </summary>
        <div class="auth-adv__body">
          <div class="auth-field">
            <label class="auth-field__label" for="reg-setup-token">{{ t('auth.setupToken') }}</label>
            <UiInput id="reg-setup-token" v-model="form.setupToken" size="large" clearable />
          </div>
          <p class="auth-field__hint">{{ t('auth.advHint') }}</p>
        </div>
      </details>

      <p v-if="formError" class="auth-notice is-error" role="alert">{{ formError }}</p>

      <UiButton theme="primary" type="submit" block size="large" :loading="loading">
        {{ t('auth.register') }}
      </UiButton>
      <p class="auth-form__terms">{{ t('auth.terms') }}</p>
    </form>

    <!-- 与另一个认证页互跳（AuthCard 只渲染默认插槽） -->
    <div class="auth-card__extra">
      <p class="auth-notice">{{ t('auth.initHint') }}</p>
      <div class="auth-card__divider">{{ t('auth.hasAccount') }}</div>
      <div class="auth-card__switch">
        <router-link to="/login">{{ t('auth.toLogin') }}</router-link>
      </div>

    </div>
  </AuthCard>
</template>