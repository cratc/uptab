<script setup>
import { computed } from 'vue'
import { state, retryFailures, dismissFailures } from '../store.js'

const status = computed(() => state.authRequired ? '需登录' : state.conflict ? '有冲突' : !state.online ? '离线' : state.failures.some(f=>f.outcome==='unknown') ? '待核对' : state.saving || Object.values(state.noteSaves).some(s=>s.status==='saving') ? '保存中' : Object.keys(state.noteDrafts).length || state.settingsStatus !== 'success' ? '有未保存改动' : '已保存')
const canRetry = computed(() => !state.authRequired && state.failures.some((one) => one.retryable))
const notice = computed(() => state.authRequired ? '登录已失效，请先保留未保存内容再登录' :
  state.failures.some((one) => !one.retryable) ? '有操作需要核对结果或修改输入' : '')

/**
 * 「N 项未能同步 · 点击重试」。写操作失败时把这一步记下来，这里汇总提示。
 *
 * 放在左下角，避开底部的 Dock 与中间的撤销条。
 */
</script>

<template>
  <p v-if="state.booted" class="save-state" :class="{ 'is-saved': status === '已保存' }" role="status">{{ status }} <small v-if="state.lastConfirmed">· {{ new Date(state.lastConfirmed).toLocaleTimeString() }}</small></p>
  <transition name="sync">
    <div v-if="state.failures.length" class="sync">
      <span class="sync__text"><b>{{ state.failures.length }}</b> 项未能同步</span>
      <span v-if="notice" class="sync__text">{{ notice }}</span>
      <button class="sync__retry" type="button" :disabled="!canRetry || state.busy || state.saving || state.retrying" @click="retryFailures">
        {{ state.retrying ? '重试中…' : '点击重试' }}
      </button>
      <button class="sync__close" type="button" title="忽略" :disabled="state.retrying" @click="dismissFailures">✕</button>
    </div>
  </transition>
</template>

<style scoped>
.save-state{position:fixed;left:15px;bottom:15px;color:var(--ut-ink-dim);background:var(--ut-glass);border-radius:10px;padding:5px 9px;z-index:20;font-size:11px}
  .sync {
    position: fixed;
    left: 24px;
    bottom: 96px;
    z-index: 41;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px 10px 18px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-pill);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    color: var(--ut-ink);
    font-size: 13px;
    box-shadow: var(--ut-shadow-glass);
  }

  .sync__text b {
    color: var(--ut-danger);
    font-weight: 600;
  }

  .sync__retry {
    padding: 5px 14px;
    border-radius: var(--ut-radius-pill);
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
    font-size: 12.5px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .sync__retry:hover:not(:disabled) {
    background: var(--ut-accent-press);
  }

  .sync__retry:disabled {
    opacity: 0.55;
    cursor: default;
  }

  .sync__close {
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: var(--ut-ink-dim);
    font-size: 12px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .sync__close:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .sync-enter-active,
  .sync-leave-active {
    transition: opacity var(--ut-dur-slow) var(--ut-ease),
      transform var(--ut-dur-slow) var(--ut-ease);
  }

  .sync-enter-from,
  .sync-leave-to {
    opacity: 0;
    transform: translateY(10px);
  }
  @media (max-width: 768px) {
    .save-state { bottom: calc(96px + env(safe-area-inset-bottom)); pointer-events: none; }
    .save-state.is-saved { display: none; }
    .sync { max-width: calc(100vw - 32px); left: 16px; bottom: calc(96px + env(safe-area-inset-bottom)); flex-wrap: wrap; }
  }
</style>
