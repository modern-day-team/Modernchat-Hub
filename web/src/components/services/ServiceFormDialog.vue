<script setup lang="ts">
/**
 * 新增 / 编辑服务的表单弹窗（UiDialog 只承载表单；确认动作由页面负责提交）。
 *
 * - 必填校验内联贴字段；服务端错误贴在提交按钮上方，不随 toast 消失；
 * - 服务类型 / 鉴权方式用 UiSelect（不再用原生 <select>）；
 * - 编辑态凭据永不回填，留空表示保持原凭据。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi, type ServiceUpsert } from '@/api'
import UiButton from '@/components/ui/UiButton.vue'
import UiCheckbox from '@/components/ui/UiCheckbox.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiInput from '@/components/ui/UiInput.vue'
import UiSelect from '@/components/ui/UiSelect.vue'
import type { ServiceInstance } from '@/types'

const props = withDefaults(
  defineProps<{
    visible?: boolean
    /** null = 新增；实例 = 编辑 */
    instance?: ServiceInstance | null
  }>(),
  { visible: false, instance: null },
)

const emit = defineEmits<{
  'update:visible': [value: boolean]
  /** 保存成功并已刷新列表 */
  saved: [instance: ServiceInstance, created: boolean]
  /** 请求本身的失败（由页面决定是否 toast；字段/内联错误由本组件展示） */
  failed: [error: unknown]
}>()

const { t } = useI18n()

const kindOptions = computed(() => [
  { label: t('svc.kindGeneric'), value: 'generic' },
  { label: t('svc.kindModernchatNew'), value: 'modernchat-new' },
  { label: t('svc.kindModernchatSso'), value: 'modernchat-sso' },
])
const authOptions = computed(() => [
  { label: t('svc.authNone'), value: 'none' },
  { label: t('svc.authBearer'), value: 'bearer' },
])

const form = reactive({
  kind: 'generic',
  name: '',
  baseUrl: '',
  authType: 'none' as 'none' | 'bearer',
  token: '',
  healthPath: '',
  versionPath: '',
  enabled: true,
  note: '',
})
const saving = ref(false)
const fieldErrors = reactive<{ name: string; baseUrl: string }>({ name: '', baseUrl: '' })
const formError = ref('')

const isEdit = computed(() => props.instance !== null)
const tokenHint = computed(() =>
  isEdit.value && props.instance?.hasToken ? t('svc.tokenKeepHint') : t('svc.tokenNewHint'),
)

function reset() {
  const inst = props.instance
  Object.assign(form, {
    kind: inst?.kind ?? 'generic',
    name: inst?.name ?? '',
    baseUrl: inst?.baseUrl ?? '',
    authType: inst?.authType ?? 'none',
    token: '',
    healthPath: inst?.healthPath ?? '',
    versionPath: inst?.versionPath ?? '',
    enabled: inst?.enabled ?? true,
    note: inst?.note ?? '',
  })
  fieldErrors.name = ''
  fieldErrors.baseUrl = ''
  formError.value = ''
}

watch(
  () => props.visible,
  (v) => {
    if (v) reset()
  },
  { immediate: true },
)

function validate(): boolean {
  fieldErrors.name = form.name.trim() ? '' : t('svc.nameRequired')
  fieldErrors.baseUrl = form.baseUrl.trim() ? '' : t('svc.baseUrlRequired')
  if (form.baseUrl.trim() && !/^https?:\/\/.+/i.test(form.baseUrl.trim())) {
    fieldErrors.baseUrl = t('svc.baseUrlInvalid')
  }
  return !fieldErrors.name && !fieldErrors.baseUrl
}

async function submit() {
  if (saving.value) return
  formError.value = ''
  if (!validate()) return
  saving.value = true
  const body: ServiceUpsert = {
    kind: form.kind,
    name: form.name.trim(),
    baseUrl: form.baseUrl.trim(),
    authType: form.authType,
    token: form.token || undefined,
    healthPath: form.healthPath.trim() || undefined,
    versionPath: form.versionPath.trim() || undefined,
    enabled: form.enabled,
    note: form.note.trim() || undefined,
  }
  try {
    const editing = props.instance
    const saved = editing ? await servicesApi.update(editing.id, body) : await servicesApi.create(body)
    emit('saved', saved, !editing)
    emit('update:visible', false)
  } catch (e) {
    formError.value = e instanceof ApiError ? e.message : t('svc.failed')
    emit('failed', e)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog
    :visible="visible"
    :header="isEdit ? t('svc.edit') : t('svc.add')"
    :width="'min(520px, 100%)'"
    :footer="false"
    @update:visible="emit('update:visible', $event)"
  >
    <form class="mc-stack mc-stack--wide svc-form" novalidate @submit.prevent="submit">
      <div class="svc-form__field">
        <span id="svc-kind-label" class="svc-form__label">{{ t('svc.kind') }}</span>
        <UiSelect v-model="form.kind" :options="kindOptions" :labelledby="'svc-kind-label'" />
        <span class="svc-form__hint">{{ t('svc.kindHint') }}</span>
      </div>

      <div class="svc-form__field">
        <label class="svc-form__label" for="svc-name">{{ t('svc.name') }}</label>
        <UiInput
          id="svc-name"
          v-model="form.name"
          :maxlength="30"
          clearable
          :invalid="!!fieldErrors.name"
          :placeholder="t('svc.namePlaceholder')"
        />
        <p v-if="fieldErrors.name" class="svc-form__error" role="alert">{{ fieldErrors.name }}</p>
      </div>

      <div class="svc-form__field">
        <label class="svc-form__label" for="svc-base-url">{{ t('svc.baseUrl') }}</label>
        <UiInput
          id="svc-base-url"
          v-model="form.baseUrl"
          clearable
          :invalid="!!fieldErrors.baseUrl"
          :placeholder="t('svc.baseUrlPlaceholder')"
        />
        <p v-if="fieldErrors.baseUrl" class="svc-form__error" role="alert">{{ fieldErrors.baseUrl }}</p>
      </div>

      <div class="svc-form__field">
        <span id="svc-auth-label" class="svc-form__label">{{ t('svc.authType') }}</span>
        <UiSelect v-model="form.authType" :options="authOptions" :labelledby="'svc-auth-label'" />
      </div>

      <div v-if="form.authType === 'bearer'" class="svc-form__field">
        <label class="svc-form__label" for="svc-token">{{ t('svc.token') }}</label>
        <UiInput id="svc-token" v-model="form.token" type="password" clearable :placeholder="t('svc.token')" />
        <span class="svc-form__hint">{{ tokenHint }}</span>
      </div>

      <div class="svc-form__field">
        <label class="svc-form__label" for="svc-health">{{ t('svc.healthPath') }}</label>
        <UiInput id="svc-health" v-model="form.healthPath" clearable :placeholder="t('svc.healthPathPlaceholder')" />
      </div>

      <div class="svc-form__field">
        <label class="svc-form__label" for="svc-version">{{ t('svc.versionPath') }}</label>
        <UiInput
          id="svc-version"
          v-model="form.versionPath"
          clearable
          :placeholder="t('svc.versionPathPlaceholder')"
        />
      </div>

      <!-- div 包一层：UiCheckbox 根节点是 <label>，外面再套 <label> 是无效 HTML（点击会双触发） -->
      <div><UiCheckbox v-model="form.enabled">{{ t('svc.enabled') }}</UiCheckbox></div>

      <div class="svc-form__field">
        <label class="svc-form__label" for="svc-note">{{ t('svc.note') }}</label>
        <UiInput id="svc-note" v-model="form.note" clearable :placeholder="t('svc.notePlaceholder')" />
      </div>

      <p v-if="formError" class="svc-form__error is-block" role="alert">{{ formError }}</p>

      <div class="svc-form__actions">
        <UiButton variant="outline" size="large" @click="emit('update:visible', false)">
          {{ t('common.cancel') }}
        </UiButton>
        <UiButton theme="primary" type="submit" size="large" :loading="saving">
          {{ t('common.save') }}
        </UiButton>
      </div>
    </form>
  </UiDialog>
</template>

<style scoped>
.svc-form {
  min-width: 0;
}

.svc-form__field {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1);
  min-width: 0;
}

.svc-form__label {
  font-size: var(--mc-fs-sm);
  font-weight: 600;
  color: var(--td-text-color-secondary);
}

.svc-form__hint {
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.svc-form__error {
  margin: 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-error-color);
}

.svc-form__error.is-block {
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-error-color-1);
  border: 1px solid var(--td-error-color-3);
}

.svc-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--mc-sp-2);
  padding-top: var(--mc-sp-2);
}
</style>