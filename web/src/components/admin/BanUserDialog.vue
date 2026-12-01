<script setup lang="ts">
/**
 * 封禁用户表单（提交动作由外壳执行；本组件只做表单与前置校验）。
 * 字段错误内联贴下方，服务端错误贴提交按钮上方。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import UiButton from '@/components/ui/UiButton.vue'
import UiDialog from '@/components/ui/UiDialog.vue'
import UiInput from '@/components/ui/UiInput.vue'
import type { TargetAdminUser } from '@/types'
import { parseBanDays, validateBanDays } from './admin-meta'

const props = withDefaults(
  defineProps<{
    visible?: boolean
    user?: TargetAdminUser | null
    /** 外壳提交：成功返回 true（弹窗自行关闭），失败返回错误信息（留在弹窗内展示） */
    submit?: (payload: { days: number; reason?: string }) => Promise<true | { error: string }>
  }>(),
  { visible: false, user: null },
)

const emit = defineEmits<{ 'update:visible': [value: boolean] }>()

const { t } = useI18n()

const form = reactive({ days: '7', reason: '' })
const daysError = ref('')
const formError = ref('')
const saving = ref(false)

const title = computed(() =>
  props.user ? `${t('adm.banTitle')} | @${props.user.username}` : t('adm.banTitle'),
)

watch(
  () => props.visible,
  (v) => {
    if (v) {
      form.days = '7'
      form.reason = ''
      daysError.value = ''
      formError.value = ''
      saving.value = false
    }
  },
  { immediate: true },
)

async function onSubmit() {
  if (saving.value) return
  formError.value = ''
  const bad = validateBanDays(form.days)
  daysError.value = bad ? t(bad) : ''
  if (bad) return
  if (!props.submit) return
  saving.value = true
  try {
    const r = await props.submit({
      days: parseBanDays(form.days) as number,
      reason: form.reason.trim() || undefined,
    })
    if (r === true) emit('update:visible', false)
    else formError.value = r.error
  } catch (e) {
    formError.value = e instanceof ApiError ? e.message : t('svc.failed')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UiDialog :visible="visible" :header="title" :width="'min(400px, 100%)'" :footer="false" @update:visible="emit('update:visible', $event)">
    <form class="mc-stack mc-stack--wide" novalidate @submit.prevent="onSubmit">
      <div class="ban-field">
        <label class="ban-field__label" for="ban-days">{{ t('adm.banDays') }}</label>
        <UiInput
          id="ban-days"
          v-model="form.days"
          :maxlength="4"
          inputmode="numeric"
          :invalid="!!daysError"
          :aria-describedby="daysError ? 'ban-days-error' : undefined"
          @input="daysError = ''"
        />
        <p v-if="daysError" id="ban-days-error" class="ban-field__error" role="alert">{{ daysError }}</p>
      </div>
      <div class="ban-field">
        <label class="ban-field__label" for="ban-reason">{{ t('adm.banReason') }}</label>
        <UiInput id="ban-reason" v-model="form.reason" :maxlength="200" clearable />
      </div>
      <p v-if="formError" class="ban-field__error is-block" role="alert">{{ formError }}</p>
      <div class="ban-actions">
        <UiButton variant="outline" size="large" @click="emit('update:visible', false)">{{ t('common.cancel') }}</UiButton>
        <UiButton theme="danger" type="submit" size="large" :loading="saving">{{ t('adm.ban') }}</UiButton>
      </div>
    </form>
  </UiDialog>
</template>

<style scoped>
.ban-field {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1);
}

.ban-field__label {
  font-size: var(--mc-fs-sm);
  font-weight: 600;
  color: var(--td-text-color-secondary);
}

.ban-field__error {
  margin: 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-error-color);
}

.ban-field__error.is-block {
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-error-color-1);
}

.ban-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--mc-sp-2);
}
</style>