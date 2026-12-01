<script setup lang="ts">
/**
 * 运营：站点设置，以 JSON 编辑目标服务的分组配置，只提交需要修改的分组。
 * 校验内联（JSON 必须为对象）；加载 / 错误（可重试）态齐全。
 * JSON 文本属于「代码」，用等宽字体。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'

const props = defineProps<{
  serviceId: number
  session: number
}>()

const { t } = useI18n()

const text = ref('')
const loading = ref(false)
const loadError = ref('')
const saving = ref(false)
const fieldError = ref('')
const formError = ref('')
const hasSecrets = ref(false)

const dirty = computed(() => text.value.trim().length > 0)

function detectSecrets(obj: Record<string, unknown>): boolean {
  return Object.values(obj).some(
    (g) => !!g && typeof g === 'object' && !Array.isArray(g) && Object.keys(g as object).some((k) => k.startsWith('has')),
  )
}

async function load() {
  if (!props.serviceId) return
  loading.value = true
  loadError.value = ''
  fieldError.value = ''
  formError.value = ''
  try {
    const s = await servicesApi.adminSettings(props.serviceId)
    text.value = JSON.stringify(s, null, 2)
    hasSecrets.value = detectSecrets(s)
  } catch (e) {
    loadError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    loading.value = false
  }
}

watch(() => props.session, load, { immediate: true })

function parseOrError(): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text.value)
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null
    return v as Record<string, unknown>
  } catch {
    return null
  }
}

async function save() {
  if (saving.value) return
  fieldError.value = ''
  formError.value = ''
  const patch = parseOrError()
  if (!patch) {
    fieldError.value = t('ops.settingsInvalid')
    return
  }
  saving.value = true
  try {
    const r = await servicesApi.adminSaveSettings(props.serviceId, patch)
    text.value = JSON.stringify(r, null, 2)
    hasSecrets.value = detectSecrets(r)
    MessagePlugin.success(t('ops.settingsDone'))
  } catch (e) {
    formError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    saving.value = false
  }
}

defineExpose({ refresh: load })
</script>

<template>
  <div class="settings-json">
    <div v-if="loadError" class="settings-json__state" role="alert">
      <!-- 错误文案本身也带 .settings-json__state：与加载/空态同色（次要层级），不落到全局默认字色 -->
      <p class="settings-json__state">{{ loadError }}</p>
      <UiButton variant="outline" size="large" @click="load">{{ t('dash.retry') }}</UiButton>
    </div>
    <p v-else-if="loading && !dirty" class="settings-json__state" aria-busy="true">{{ t('dash.loading') }}</p>
    <form v-else class="settings-json__form" novalidate @submit.prevent="save">
      <p class="settings-json__hint">{{ t('ops.settingsHint') }}</p>
      <p v-if="hasSecrets" class="settings-json__hint">{{ t('ops.settingsSecretHint') }}</p>
      <label class="settings-json__label" for="ops-settings-json">{{ t('ops.settingsJson') }}</label>
      <textarea
        id="ops-settings-json"
        v-model="text"
        class="settings-json__textarea"
        rows="14"
        spellcheck="false"
        :aria-invalid="!!fieldError || undefined"
        :aria-describedby="fieldError ? 'ops-settings-error' : undefined"
        @input="fieldError = ''"
      />
      <p v-if="fieldError" id="ops-settings-error" class="settings-json__error" role="alert">{{ fieldError }}</p>
      <p v-if="formError" class="settings-json__error is-block" role="alert">{{ formError }}</p>
      <div class="settings-json__actions">
        <UiButton variant="outline" size="large" :disabled="saving" @click="load">{{ t('common.refresh') }}</UiButton>
        <UiButton theme="primary" type="submit" size="large" :loading="saving">{{ t('ops.settingsSave') }}</UiButton>
      </div>
    </form>
  </div>
</template>

<style scoped>
.settings-json {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.settings-json__state {
  margin: 0;
  padding: var(--mc-sp-8) var(--mc-sp-3);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--mc-sp-3);
  text-align: center;
  font-size: var(--mc-fs-sm);
  color: var(--td-text-color-secondary);
}

.settings-json__form {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.settings-json__hint {
  margin: 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.settings-json__label {
  font-size: var(--mc-fs-sm);
  font-weight: 600;
  color: var(--td-text-color-secondary);
}

/* 配置 JSON：允许等宽字体 */
.settings-json__textarea {
  width: 100%;
  box-sizing: border-box;
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-primary);
  font-family: var(--mc-font-mono);
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  resize: vertical;
}

.settings-json__textarea:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: 1px;
}

.settings-json__textarea[aria-invalid='true'] {
  border-color: var(--td-error-color);
}

.settings-json__error {
  margin: 0;
  font-size: var(--mc-fs-sm);
  color: var(--td-error-color);
}

.settings-json__error.is-block {
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-error-color-1);
}

.settings-json__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--mc-sp-2);
}
</style>