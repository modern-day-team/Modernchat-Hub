<script setup lang="ts">
/**
 * 运营：全站公告，推送给目标服务所有在线用户（影响面大 → 发送前 DialogPlugin.confirm）。
 * 校验内联（1–1000 字），服务端错误贴提交按钮上方；成功清空草稿并用 toast 做回执。
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { ApiError } from '@/api/client'
import { servicesApi } from '@/api'
import { DialogPlugin, MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'

const props = defineProps<{
  serviceId: number
  /** 打开面板时递增：每次打开都清空草稿与错误（不把上一位用户的公告带回来） */
  session: number
}>()

const { t } = useI18n()

const form = reactive({ content: '' })
const count = computed(() => [...form.content.trim()].length)
const fieldError = ref('')
const formError = ref('')
const sending = ref(false)

watch(
  () => props.session,
  () => {
    form.content = ''
    fieldError.value = ''
    formError.value = ''
    sending.value = false
  },
  { immediate: true },
)

function send() {
  if (sending.value) return
  formError.value = ''
  if (!form.content.trim()) {
    fieldError.value = t('ops.announceRequired')
    return
  }
  if (count.value > 1000) {
    fieldError.value = t('ops.announceTooLong')
    return
  }
  fieldError.value = ''
  const handle = DialogPlugin.confirm({
    header: t('ops.announce'),
    body: t('ops.announceConfirm'),
    confirmBtn: { content: t('ops.send') },
    cancelBtn: t('common.cancel'),
    async onConfirm() {
      sending.value = true
      try {
        const r = await servicesApi.adminAnnounce(props.serviceId, form.content.trim())
        MessagePlugin.success(t('ops.announceDone', { count: r.recipients }))
        form.content = ''
        handle.destroy()
      } catch (e) {
        formError.value = e instanceof ApiError ? e.message : t('svc.failed')
      } finally {
        sending.value = false
      }
    },
  })
}
</script>

<template>
  <form class="announce" novalidate @submit.prevent="send">
    <p class="announce__hint">{{ t('ops.announceHint') }}</p>
    <textarea
      id="ops-announce"
      v-model="form.content"
      class="announce__textarea"
      rows="5"
      :maxlength="1000"
      :placeholder="t('ops.announcePlaceholder')"
      :aria-invalid="!!fieldError || undefined"
      :aria-describedby="fieldError ? 'ops-announce-error' : undefined"
      @input="fieldError = ''"
    />
    <div class="announce__foot">
      <p v-if="fieldError" id="ops-announce-error" class="announce__error" role="alert">{{ fieldError }}</p>
      <span v-else class="announce__count">{{ count }} / 1000</span>
    </div>
    <p v-if="formError" class="announce__error is-block" role="alert">{{ formError }}</p>
    <div class="announce__actions">
      <UiButton theme="primary" type="submit" size="large" :loading="sending">{{ t('ops.send') }}</UiButton>
    </div>
  </form>
</template>

<style scoped>
.announce {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.announce__hint,
.announce__count {
  margin: 0;
  font-size: var(--mc-fs-sm);
  line-height: var(--mc-lh-normal);
  color: var(--td-text-color-secondary);
}

.announce__count {
  font-variant-numeric: tabular-nums;
}

.announce__textarea {
  width: 100%;
  box-sizing: border-box;
  min-height: calc(var(--mc-sp-16) * 2);
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-md);
  background: var(--td-bg-color-container);
  color: var(--td-text-color-primary);
  font-family: inherit;
  font-size: var(--mc-fs-body);
  line-height: var(--mc-lh-normal);
  resize: vertical;
}

.announce__textarea:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: 1px;
}

.announce__textarea[aria-invalid='true'] {
  border-color: var(--td-error-color);
}

.announce__foot {
  display: flex;
  justify-content: flex-end;
}

.announce__error {
  margin: 0;
  font-size: var(--mc-fs-sm);
  color: var(--td-error-color);
}

.announce__error.is-block {
  padding: var(--mc-sp-2) var(--mc-sp-3);
  border-radius: var(--mc-radius-sm);
  background: var(--td-error-color-1);
}

.announce__actions {
  display: flex;
  justify-content: flex-end;
}
</style>