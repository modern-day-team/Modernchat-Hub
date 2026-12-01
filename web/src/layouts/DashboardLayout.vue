<script setup lang="ts">
/**
 * 面板壳：移动优先。 <768 侧栏横排在顶部（品牌 + 退出登录一行、导航横排一行）；
 * ≥768 侧栏回到左侧竖栏。
 *
 * 与重构前的差异：壳只负责布局与导航；数据由页面加载后写入 store，壳不再发请求
 * （原 App.vue:27 为侧栏计数拉全量列表，与页面自身请求重复）。
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

import { MessagePlugin } from '@/components/ui/feedback'
import UiButton from '@/components/ui/UiButton.vue'
import UiTag from '@/components/ui/UiTag.vue'
import { setLang } from '@/i18n'
import { useAuthStore } from '@/stores/auth'
import AppNav from './AppNav.vue'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const pageTitle = computed(() => {
  const key = route.meta.titleKey
  if (typeof key === 'string') return t(key)
  return route.name === 'services' ? t('nav.services') : t('nav.overview')
})

function toggleLang() {
  setLang(locale.value === 'zh-CN' ? 'en-US' : 'zh-CN')
}

async function logout() {
  await auth.logout()
  MessagePlugin.success(t('nav.loggedOut'))
  void router.push('/login')
}
</script>

<template>
  <div class="app-shell">
    <aside class="app-side">
      <div class="app-side__brand">
        <div class="app-side__logo" aria-hidden="true">H</div>
        <div class="app-side__brand-text">
          <div class="app-side__name">{{ t('app.name') }}</div>
          <div class="app-side__sub">{{ t('app.subtitle') }}</div>
        </div>
      </div>

      <div class="app-side__foot">
        <div v-if="auth.user" class="app-side__user">
          <span class="app-side__avatar" :style="{ background: auth.user.avatarColor }" aria-hidden="true">
            {{ auth.user.nickname.slice(0, 1) }}
          </span>
          <span class="app-side__username">{{ auth.user.nickname }}</span>
          <UiTag v-if="auth.user.role === 'admin'" theme="primary" size="small">admin</UiTag>
        </div>
        <UiButton variant="text" size="small" @click="logout">{{ t('nav.logout') }}</UiButton>
      </div>

      <AppNav class="app-side__nav" />
    </aside>

    <div class="app-main">
      <header class="app-top">
        <h1 class="app-top__crumb">{{ pageTitle }}</h1>
        <button type="button" class="app-top__lang" @click="toggleLang">{{ t('lang.toggle') }}</button>
      </header>
      <!-- 页面骨架（限宽、留白、区块节奏）由各视图根节点的 .mc-page--wide 负责 -->
      <main class="app-content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<style scoped>
.app-shell {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* ── 侧栏（窄屏 = 顶部横栏） ── */
.app-side {
  flex-shrink: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mc-sp-2) var(--mc-sp-3);
  padding: var(--mc-sp-2) var(--mc-gutter);
  background: var(--td-bg-color-container);
  border-bottom: 1px solid var(--mc-hairline);
  min-width: 0;
}

.app-side__brand {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
}

.app-side__brand-text {
  min-width: 0;
}

.app-side__logo {
  width: var(--mc-ctl);
  height: var(--mc-ctl);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--mc-radius-md);
  background: var(--td-brand-color);
  color: var(--td-text-color-anti);
  font-weight: 600;
  font-size: var(--mc-fs-body);
}

.app-side__name {
  font-size: var(--mc-fs-emphasis);
  font-weight: 600;
  line-height: var(--mc-lh-snug);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-side__sub {
  font-size: var(--mc-fs-caption);
  line-height: var(--mc-lh-snug);
  color: var(--td-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 窄屏：导航独占第二行，整行可滚动条目（不产生页面横向溢出） */
.app-side__nav {
  order: 3;
  flex-basis: 100%;
}

.app-side__foot {
  display: flex;
  align-items: center;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.app-side__user {
  display: none;
  align-items: center;
  gap: var(--mc-sp-2);
  min-width: 0;
}

.app-side__avatar {
  width: var(--mc-ctl-sm);
  height: var(--mc-ctl-sm);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--mc-radius-pill);
  color: var(--td-text-color-anti);
  font-size: var(--mc-fs-caption);
}

.app-side__username {
  font-size: var(--mc-fs-body);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (min-width: 480px) {
  .app-side__user {
    display: flex;
  }
}

/* ── 主区 ── */
.app-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.app-top {
  flex-shrink: 0;
  min-height: calc(var(--mc-sp-12) + var(--mc-sp-2));
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mc-sp-3);
  padding: var(--mc-sp-1) var(--mc-gutter);
  border-bottom: 1px solid var(--mc-hairline);
  background: var(--td-bg-color-container);
}

.app-top__crumb {
  margin: 0;
  font-size: var(--mc-fs-title);
  font-weight: 600;
  line-height: var(--mc-lh-tight);
  color: var(--td-text-color-primary);
}

.app-top__lang {
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--mc-sp-3);
  border: 1px solid var(--mc-hairline);
  border-radius: var(--mc-radius-sm);
  background: transparent;
  color: var(--td-text-color-secondary);
  font-size: var(--mc-fs-sm);
  cursor: pointer;
  transition:
    background-color var(--mc-dur-instant) var(--mc-ease-out),
    color var(--mc-dur-instant) var(--mc-ease-out);
}

.app-top__lang:hover {
  background: var(--td-bg-color-container-hover);
  color: var(--td-text-color-primary);
}

.app-top__lang:focus-visible {
  outline: 2px solid var(--mc-brand-ring);
  outline-offset: 1px;
}

/* 留白与限宽交给视图根节点的 .mc-page--wide；横向绝不溢出（兜底） */
.app-content {
  flex: 1;
  min-height: 0;
  min-width: 0;
  overflow-x: hidden;
  overflow-y: auto;
}

/* ── ≥768：侧栏回到左侧竖栏（240px ≈ 内容宽放得下「用户名 + admin 标签」） ── */
@media (min-width: 768px) {
  .app-shell {
    flex-direction: row;
  }

  .app-side {
    /* 固定 px 而非 rem：布局宽度不应跟随根字号缩放（1920 下会胖到 270px 吃掉卡片列） */
    flex: none;
    width: 240px;
    height: 100%;
    flex-wrap: nowrap;
    flex-direction: column;
    align-items: stretch;
    gap: var(--mc-sp-3);
    padding: var(--mc-sp-4) var(--mc-sp-3);
    border-bottom: none;
    border-right: 1px solid var(--mc-hairline);
    overflow-y: auto;
  }

  .app-side__brand {
    flex: none;
    padding: 0 var(--mc-sp-2);
  }

  .app-side__nav {
    order: 0;
    flex: 1;
    flex-basis: auto;
    flex-direction: column;
    flex-wrap: nowrap;
  }

  .app-side__foot {
    flex-direction: column;
    align-items: stretch;
    gap: var(--mc-sp-2);
    border-top: 1px solid var(--mc-hairline);
    padding-top: var(--mc-sp-3);
    margin-top: auto;
  }

  .app-side__user {
    display: flex;
    padding: 0 var(--mc-sp-2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-top__lang,
  .app-side__name {
    transition: none;
  }
}
</style>