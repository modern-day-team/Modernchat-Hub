<script setup lang="ts">
/**
 * 认证页一体式外壳：窄卡片 + 居中标题 + 品牌块一行。
 *
 * 取代原 AuthSplit 分屏（品牌区 12 处原生色 + 写死 px + 未定义理由的绝对定位刻度尺）。
 * 完成标准允许「更克制的一体式外壳」，这里取后者：单列、卡片、214px 窄屏下零横向溢出。
 * 外壳样式集中在 assets/auth.css（AuthCard 引入一次），页面只传内容。
 *
 * 模板只有一个默认插槽：页面内容与页脚互跳都放这里。原先的 #footer 具名插槽没有任何
 * 渲染点，调用方的 <template #footer> 被静默丢弃，登录 / 注册页之间因此没有链接。
 */
defineProps<{
  /** 页面级标题（登录 / 注册） */
  title: string
  /** 标题下的说明 */
  subtitle?: string
}>()
</script>

<template>
  <div class="auth-card">
    <div class="auth-card__brand">
      <span class="auth-card__logo" aria-hidden="true">H</span>
      <div class="auth-card__brand-text">
        <span class="auth-card__product">ModernChat Hub</span>
        <span class="auth-card__tagline">{{ $t('app.subtitle') }}</span>
      </div>
    </div>

    <header class="auth-card__header">
      <h1 class="auth-card__title">{{ title }}</h1>
      <p v-if="subtitle" class="auth-card__subtitle">{{ subtitle }}</p>
    </header>

    <slot />
  </div>
</template>

<style scoped src="../../assets/auth.css"></style>