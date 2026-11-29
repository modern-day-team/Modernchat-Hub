<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * 认证页分屏骨架「刻度」：左侧品牌视觉区（纯深蓝 + 4pt 点阵 + 垂直刻度尺
 * + 大号标语 + 真实产品事实清单），右侧表单列。设计稿：原型/SSO前端-可交互原型.html。
 * 亮暗主题跟随 --td-* 令牌；<880px 时隐藏品牌区，只留表单列。
 */
defineProps<{
  appName: string
  markText: string
  subtitle: string
  /** 面板上的真实产品事实（勾选清单），由调用方按仓库传入 */
  facts: string[]
}>()

const { t } = useI18n()
</script>

<template>
  <div class="auth-split">
    <!-- 品牌视觉区 -->
    <aside class="auth-split__panel" aria-hidden="true">
      <div class="auth-split__ruler"></div>
      <div class="auth-split__brand">
        <span class="auth-split__mark">{{ markText }}</span>
        <span class="auth-split__name">{{ appName }}</span>
      </div>
      <div class="auth-split__hero">
        <p class="auth-split__slogan">
          {{ t('auth.splitSlogan') }}<br>
          <em>{{ t('auth.splitSlogan2') }}</em>
        </p>
        <ul class="auth-split__facts">
          <li v-for="f in facts" :key="f">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
            <span>{{ f }}</span>
          </li>
        </ul>
      </div>
      <p class="auth-split__foot">{{ t('auth.splitFoot') }}</p>
    </aside>

    <!-- 表单列 -->
    <div class="auth-split__main">
      <slot />
    </div>
  </div>
</template>

<style scoped>
.auth-split {
  width: 100%;
  max-width: 920px;
  margin-inline: auto;
  display: grid;
  grid-template-columns: minmax(320px, 42%) 1fr;
  min-height: 600px;
  background: var(--td-bg-color-container);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-lg);
  box-shadow: var(--mc-elev-2);
  overflow: hidden;
}

/* ── 品牌区：深蓝（暗色下降饱和防刺眼） + 4pt 点阵 + 刻度尺 ── */
/* 暗色下 --td-brand-color-active 是亮蓝（#5B9BF5 一类），白字对比不足；
   用 color-mix 压暗 18%，对比度回到 AA 以上。 */
.auth-split__panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: var(--mc-sp-8);
  padding: 40px 44px;
  background-color: color-mix(in srgb, var(--td-brand-color-active) 82%, #10131a);
  background-image: radial-gradient(rgba(255, 255, 255, .12) 1px, transparent 1.4px);
  background-size: 16px 16px;
  color: var(--td-text-color-anti);
  overflow: hidden;
}

/* 垂直刻度尺：长刻 32px，呼应间距刻度体系 */
.auth-split__ruler {
  position: absolute;
  left: 22px;
  top: 0;
  bottom: 0;
  width: 16px;
  background: repeating-linear-gradient(to bottom, rgba(255, 255, 255, .34) 0 1px, transparent 1px 32px);
}

.auth-split__panel > * {
  position: relative;
}

.auth-split__brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.auth-split__mark {
  width: 44px;
  height: 44px;
  border-radius: 11px;
  background: rgba(255, 255, 255, .16);
  border: 1px solid rgba(255, 255, 255, .22);
  display: grid;
  place-items: center;
  font-size: var(--mc-fs-title);
  font-weight: 700;
}

.auth-split__name {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -.01em;
}

.auth-split__hero {
  display: flex;
  flex-direction: column;
  gap: var(--mc-sp-3);
}

.auth-split__slogan {
  margin: 8px 0 14px;
  font-size: 46px;
  line-height: 1.14;
  font-weight: 600;
  letter-spacing: -.02em;
}

.auth-split__slogan em {
  font-style: normal;
  color: rgba(255, 255, 255, .55);
}

.auth-split__facts {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 26px 0 0;
  padding: 0;
}

.auth-split__facts li {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13.5px;
  letter-spacing: .01em;
  color: rgba(255, 255, 255, .78);
}

.auth-split__facts svg {
  color: rgba(255, 255, 255, .85);
  flex-shrink: 0;
}

.auth-split__foot {
  margin: 0;
  font-size: 12px;
  color: rgba(255, 255, 255, .55);
  letter-spacing: .08em;
}

/* ── 表单列 ── */
.auth-split__main {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--mc-sp-12) var(--mc-sp-10);
}

@media (max-width: 879px) {
  .auth-split {
    grid-template-columns: 1fr;
    min-height: auto;
  }

  .auth-split__panel {
    display: none;
  }

  .auth-split__main {
    padding: var(--mc-sp-6) var(--mc-sp-5);
  }
}
</style>
