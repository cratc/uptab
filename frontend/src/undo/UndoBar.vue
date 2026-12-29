<script setup>
import { state, undoLast, dismissUndo } from '../store.js'

/**
 * 删除撤销条。删完出现，点「撤销」或按 CTRL+Z 退回来。
 * 勾选态让位给批量操作条，不叠在一起。
 */
</script>

<template>
  <transition name="bar">
    <div v-if="state.lastRemoved && !state.selecting" class="bar">
      <span class="bar__text">已删除「{{ state.lastRemoved.label }}」</span>
      <button class="bar__btn" type="button" @click="undoLast">撤销</button>
      <span class="bar__hint">CTRL+Z</span>
      <button class="bar__x" type="button" title="关掉" @click="dismissUndo">✕</button>
    </div>
  </transition>
</template>

<style scoped>
  .bar {
    position: fixed;
    left: 50%;
    bottom: 96px;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 9px 10px 9px 18px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-pill);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
    z-index: 44;
  }

  .bar__text {
    color: var(--ut-ink);
    font-size: 13px;
    white-space: nowrap;
  }

  .bar__btn {
    padding: 7px 16px;
    border-radius: var(--ut-radius-pill);
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .bar__btn:hover {
    background: var(--ut-accent-press);
  }

  .bar__hint {
    color: var(--ut-ink-dim);
    font-size: 11px;
    letter-spacing: 0.08em;
  }

  .bar__x {
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: var(--ut-ink-dim);
    font-size: 12px;
    transition: background var(--ut-dur) var(--ut-ease), color var(--ut-dur) var(--ut-ease);
  }

  .bar__x:hover {
    background: var(--ut-fill-press);
    color: var(--ut-ink);
  }

  .bar-enter-active,
  .bar-leave-active {
    transition: opacity var(--ut-dur-slow) var(--ut-ease),
      transform var(--ut-dur-slow) var(--ut-ease);
  }

  .bar-enter-from,
  .bar-leave-to {
    opacity: 0;
    transform: translateX(-50%) translateY(10px);
  }
</style>
