<script setup lang="ts">
/**
 * 统一登录中心：注册 OAuth 客户端（admin 条件渲染由页面负责）。
 * 校验内联贴字段；服务端错误贴提交按钮上方；一次性 clientSecret 显示一次即可。
 */
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import UiInput from '@/components/ui/UiInput.vue'

const { t } = useI18n()

const form = reactive({ clientID: '', redirect: '', scopes: 'profile' })
const fieldErrors = reactive({ clientID: '', redirect: '' })
const formError = ref('')
const registering = ref(false)
const secret = ref('')

function onInput(field: keyof typeof fieldErrors) {
  fieldErrors[field] = ''
  formError.value = ''
}

async function register() {
  if (registering.value) return
  formError.value = ''
  secret.value = ''
  fieldErrors.clientID = form.clientID.trim() ? '' : t('oauth.required')
  fieldErrors.redirect = form.redirect.trim() ? '' : t('oauth.required')
  if (fieldErrors.clientID || fieldErrors.redirect) return
  registering.value = true
  try {
    const r = await servicesApi.registerOAuthClient({
      clientId: form.clientID.trim(),
      redirectUri: form.redirect.trim(),
      scopes: form.scopes.trim() || undefined,
    })
    secret.value = r.clientSecret
    MessagePlugin.success(t('oauth.created'))
  } catch (e) {
    formError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    registering.value = false
  }
}
</script>

<template>
  <section class="mc-panel oauth mc-stack mc-stack--wide" :aria-label="t('oauth.title')">
    <div>
      <h2 class="mc-panel__title">{{ t('oauth.title') }}</h2>
      <p class="mc-panel__desc oauth__hint">{{ t('oauth.hint') }}</p>
    </div>

    <form class="oauth__form" novalidate @submit.prevent="register">
      <div class="oauth__field">
        <label class="oauth__label" for="oauth-client-id">client_id</label>
        <UiInput
          id="oauth-client-id"
          v-model="form.clientID"
          clearable
          :invalid="!!fieldErrors.clientID"
          :placeholder="t('oauth.clientIdPlaceholder')"
          @input="onInput('clientID')"
        />
        <p v-if="fieldErrors.clientID" class="oauth__error" role="alert">{{ fieldErrors.clientID }}</p>
      </div>
      <div class="oauth__field">
        <label class="oauth__label" for="oauth-redirect">redirect_uri</label>
        <UiInput
          id="oauth-redirect"
          v-model="form.redirect"
          clearable
          :invalid="!!fieldErrors.redirect"
          :placeholder="t('oauth.redirectPlaceholder')"
          @input="onInput('redirect')"
        />
        <p v-if="fieldErrors.redirect" class="oauth__error" role="alert">{{ fieldErrors.redirect }}</p>
      </div>
      <div class="oauth__field">
        <label class="oauth__label" for="oauth-scope">scope</label>
        <UiInput id="oauth-scope" v-model="form.scopes" clearable :placeholder="t('oauth.scopePlaceholder')" />
      </div>
      <div class="oauth__actions">
        <p v-if="formError" class="oauth__error is-block" role="alert">{{ formError }}</p>
        <UiButton theme="primary" type="submit" size="large" :loading="registering">{{ t('oauth.register') }}</UiButton>
      </div>
    </form>

    <!-- 一次性 clientSecret：只出现这一次 -->
    <div v-if="secret" class="oauth__secret">
      <span class="oauth__hint oauth__hint--tight">{{ t('oauth.secretHint') }}</span>
      <code class="oauth__code">{{ secret }}</code>
    </div>
  </section>
</template>

<style scoped>
.oauth {
  min-width: 0;
}

.oauth__hint {
  margin: var(--mc-sp-1) 0 0;
}

.oauth__hint--tight {
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

/* 窄屏单列；≥768 两列 + 第三列整行 */
.oauth__form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--mc-sp-3);
  min-width: 0;
}

@media (min-width: 768px) {
  .oauth__form {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .oauth__actions {
    grid-column: 1 / -1;
  }
}

.oauth__field {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1);
  min-width: 0;
}

.oauth__label {
  font-size: var(--mc-fs-sm);
  font-weight: 600;
  color: var(--td-text-color-secondary);
}

.oauth__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--mc-sp-2);
}

.oauth__error {
  margin: 0;
  font-size: var(--mc-fs-sm);
  color: var(--td-error-color);
}

.oauth__error.is-block {
  margin-right: auto;
  overflow-wrap: anywhere;
}

.oauth__secret {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1);
  padding: var(--mc-sp-3);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
  background: var(--td-bg-color-page);
}

/* 凭据：允许等宽字体 */
.oauth__code {
  font-family: var(--mc-font-mono);
  font-size: var(--mc-fs-sm);
  overflow-wrap: anywhere;
  user-select: all;
}
</style>