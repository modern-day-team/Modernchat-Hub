<script setup lang="ts">
/**
 * 设置页统一行：左侧标题/说明，右侧控件，下面可放展开内容。
 * 目的：把原来「label 左控件右 / label 上输入框下 / 标题描述左数值右」三种行样式收敛成一种。
 */
withDefaults(
  defineProps<{
    title: string
    description?: string
    last?: boolean
    link?: boolean
  }>(),
  { description: '', last: false, link: false },
)

const emit = defineEmits<{ click: [] }>()

function onClick() {
  emit('click')
}

function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  emit('click')
}
</script>

<template>
  <div
    class="settings-row"
    :class="{ 'settings-row--last': last, 'settings-row--link': link }"
    :role="link ? 'button' : undefined"
    :tabindex="link ? 0 : undefined"
    @click="link && onClick()"
    @keydown="link && onKeydown($event)"
  >
    <div class="settings-row__main">
      <div class="settings-row__text">
        <span class="settings-row__title">{{ title }}</span>
        <span v-if="description" class="settings-row__description">{{ description }}</span>
      </div>
      <div class="settings-row__control">
        <slot />
      </div>
    </div>
    <div v-if="$slots.footer" class="settings-row__footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<style scoped>
.settings-row {
  padding: var(--mc-sp-3) var(--mc-sp-2);
  margin: 0 calc(var(--mc-sp-2) * -1);
  border-bottom: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-sm);
  transition: background-color var(--mc-dur-instant) var(--mc-ease-out);
}

.settings-row:hover {
  /* 行本身透明（父容器才是 --td-bg-color-container）：
     直接用容器色做 hover 看不出任何变化，这里用比容器稍深一档的底色 */
  background: var(--td-bg-color-secondarycontainer);
}

.settings-row:focus-within {
  background: var(--td-bg-color-secondarycontainer);
  box-shadow: inset 0 0 0 1px var(--mc-hairline-strong);
}

.settings-row--last {
  border-bottom: none;
}

.settings-row--link {
  cursor: pointer;
}

.settings-row--link:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: calc(var(--mc-sp-1) * -0.5);
}

.settings-row__main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mc-sp-4);
  min-width: 0;
}

.settings-row__text {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-1); /* 4pt 刻度最小值 */
  min-width: 0;
}

.settings-row__title {
  font-size: var(--mc-fs-emphasis);
  font-weight: 500;
  color: var(--td-text-color-primary);
}

.settings-row__description {
  font-size: var(--mc-fs-sm);
  line-height: 1.45;
  color: var(--td-text-color-secondary);
}

.settings-row__control {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--mc-sp-2);
  flex-shrink: 0;
}

.settings-row__footer {
  margin-top: var(--mc-sp-2);
  min-width: 0;
}

@media (max-width: 560px) {
  .settings-row__main {
    align-items: flex-start;
    flex-direction: column;
    gap: var(--mc-sp-2);
  }

  .settings-row__control {
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
