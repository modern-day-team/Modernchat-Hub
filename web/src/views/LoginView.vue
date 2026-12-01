<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import AuthCard from '@/components/auth/AuthCard.vue'
import { hasErrors, validateLogin, type FieldErrors } from '@/components/auth/form-errors'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

const form = reactive({ username: '', password: '' })
const showPwd = ref(false)
const loading = ref(false)
/** 字段级错误（键是字段名，值是 i18n 文案键） */
const errors = ref<FieldErrors<keyof typeof form>>({})
/** 提交失败：靠近表单且不随 toast 消失 */
const formError = ref('')

/** 登录成功后回来源页（client 在 401 时会带 ?redirect=... 回来；只接受站内绝对路径） */
const redirect = computed(() => {
  const q = route.query.redirect
  return typeof q === 'string' && q.startsWith('/') && !q.startsWith('//') ? q : '/'
})

function validate(): boolean {
  errors.value = validateLogin(form)
  return !hasErrors(errors.value)
}

async function onSubmit() {
  if (loading.value) return
  formError.value = ''
  if (!validate()) return
  loading.value = true
  try {
    await auth.login(form.username.trim(), form.password)
    await router.push(redirect.value)
  } catch (e) {
    formError.value = e instanceof ApiError ? e.message : t('auth.failed')
  } finally {
    loading.value = false
  }
}

// 用户开始修改某个字段即清除该字段的错误（不让过期提示滞留在输入框下方）
function onInput(field: keyof typeof form) {
  if (errors.value[field]) {
    const next = { ...errors.value }
    delete next[field]
    errors.value = next
  }
  formError.value = ''
}
</script>

<template>
  <AuthCard :title="t('auth.welcomeBack')" :subtitle="t('auth.loginSubtitle')">
    <form class="auth-form" novalidate @submit.prevent="onSubmit">
      <div class="auth-field">
        <label class="auth-field__label" for="login-username">{{ t('auth.username') }}</label>
        <UiInput
          id="login-username"
          v-model="form.username"
          size="large"
          autocomplete="username"
          clearable
          :invalid="!!errors.username"
          :aria-describedby="errors.username ? 'login-username-error' : undefined"
          @input="onInput('username')"
        />
        <p v-if="errors.username" id="login-username-error" class="auth-field__error" role="alert">
          {{ t(errors.username) }}
        </p>
      </div>

      <div class="auth-field">
        <label class="auth-field__label" for="login-password">{{ t('auth.password') }}</label>
        <UiInput
          id="login-password"
          v-model="form.password"
          size="large"
          :type="showPwd ? 'text' : 'password'"
          autocomplete="current-password"
          :invalid="!!errors.password"
          :aria-describedby="errors.password ? 'login-password-error' : undefined"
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
        <p v-if="errors.password" id="login-password-error" class="auth-field__error" role="alert">
          {{ t(errors.password) }}
        </p>
      </div>

      <p v-if="formError" class="auth-notice is-error" role="alert">{{ formError }}</p>

      <UiButton theme="primary" type="submit" block size="large" :loading="loading">
        {{ t('auth.login') }}
      </UiButton>
    </form>

    <!-- 与另一个认证页互跳（AuthCard 只渲染默认插槽） -->
    <div class="auth-card__extra">
      <div class="auth-card__divider">{{ t('auth.noAccount') }}</div>
      <div class="auth-card__switch">
        <router-link to="/register">{{ t('auth.toRegister') }}</router-link>
      </div>

    </div>
  </AuthCard>
</template>