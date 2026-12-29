<script setup>
import { state, exitSelection, commitSelection, selectedItems, askConfirm } from '../store.js'

/**
 * 批量删除的底部操作条。
 *
 * 进了勾选态才出现：磁贴左上出现复选框，这里显示已选数量与删除、取消。
 * 删除要再确认一次，不做无确认的连删。
 */
function askDelete() {
  const total = selectedItems.value.length

  if (!total) {
    return
  }

  askConfirm({
    title: '批量删除',
    text: `确定删除选中的 ${total} 项？`,
    detail: '删完底部会出现撤销，按 CTRL+Z 也能退回来。',
    okText: '删除',
    danger: true,
    onOk: () => commitSelection(),
  })
}
</script>

<template>
  <transition name="bar">
    <div v-if="state.selecting" class="bar">
      <span class="bar__text">已选 {{ selectedItems.length }} 项</span>

      <button
        class="bar__btn is-danger"
        type="button"
        :disabled="!selectedItems.length"
        @click="askDelete"
      >
        删除
      </button>

      <button class="bar__btn" type="button" @click="exitSelection">取消</button>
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
    gap: 10px;
    padding: 9px 12px 9px 18px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-pill);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
    z-index: 45;
  }

  .bar__text {
    color: var(--ut-ink);
    font-size: 13px;
    white-space: nowrap;
  }

  .bar__btn {
    padding: 7px 16px;
    border-radius: var(--ut-radius-pill);
    background: var(--ut-fill);
    color: var(--ut-ink);
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .bar__btn:hover {
    background: var(--ut-fill-press);
  }

  .bar__btn.is-danger {
    background: var(--ut-danger);
    color: #fff;
  }

  .bar__btn.is-danger:hover {
    background: #e0352b;
  }

  .bar__btn:disabled {
    opacity: 0.45;
    cursor: default;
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
