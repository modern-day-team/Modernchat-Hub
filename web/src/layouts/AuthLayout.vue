<script setup lang="ts">
/**
 * 认证页布局：居中窄容器 + 淡品牌底。宽度只取 --mc-container-narrow（400 档）。
 * 不套面板壳；登录 / 注册共用。
 */
</script>

<template>
  <div class="auth-layout">
    <main class="mc-container mc-container--narrow auth-layout__main">
      <router-view />
    </main>
  </div>
</template>

<style scoped>
.auth-layout {
  min-height: 100%;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-block: var(--mc-page-y) var(--mc-section-y);
  background:
    radial-gradient(50% 40% at 50% 0%, var(--mc-brand-soft), transparent 70%),
    var(--td-bg-color-page);
  overflow-x: hidden;
}

/* ≥480 垂直居中；窄屏从顶部开始，保证 390 宽的首屏能看到提交按钮 */
@media (min-width: 480px) {
  .auth-layout {
    align-items: center;
  }
}

.auth-layout__main {
  min-width: 0;
}
</style>