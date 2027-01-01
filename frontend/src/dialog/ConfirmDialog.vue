<script setup>
import { confirmBox, runConfirm, closeConfirm } from '../store.js'

/**
 * 通用确认框。批量删除、删页签这类不可逆动作走它，
 * 内容由 askConfirm() 填。
 */
</script>

<template>
  <Teleport to="body">
    <div v-if="confirmBox.open" class="mask" @click.self="closeConfirm">
      <div class="dlg">
        <h3 class="dlg__title">{{ confirmBox.title }}</h3>
        <p class="dlg__text">{{ confirmBox.text }}</p>
        <p v-if="confirmBox.detail" class="dlg__detail">{{ confirmBox.detail }}</p>

        <footer class="dlg__foot">
          <button class="dlg__btn" type="button" @click="closeConfirm">取消</button>
          <button
            class="dlg__btn is-primary"
            :class="{ 'is-danger': confirmBox.danger }"
            type="button"
            @click="runConfirm"
          >
            {{ confirmBox.okText }}
          </button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
  .mask {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 24px;
    background: var(--ut-scrim);
    backdrop-filter: blur(var(--ut-scrim-blur));
    /* Teleport 到 body 后，需高于 WordPress 桌面挂载点（1000）和壁纸预览（1100）。 */
    z-index: 1200;
  }

  .dlg {
    width: min(400px, 100%);
    padding: 24px 24px 18px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-xl);
    background: var(--ut-panel-solid);
    box-shadow: var(--ut-shadow-lg);
  }

  .dlg__title {
    margin: 0 0 10px;
    font-size: 16px;
    font-weight: 600;
  }

  .dlg__text {
    margin: 0;
    color: var(--ut-ink);
    font-size: 13.5px;
    line-height: 1.6;
  }

  .dlg__detail {
    margin: 8px 0 0;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.6;
  }

  .dlg__foot {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding-top: 20px;
  }

  .dlg__btn {
    padding: 9px 20px;
    border-radius: var(--ut-radius-pill);
    background: var(--ut-fill);
    color: var(--ut-ink);
    font-size: 13px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .dlg__btn:hover {
    background: var(--ut-fill-press);
  }

  .dlg__btn.is-primary {
    background: var(--ut-accent);
    color: var(--ut-ink-on-accent);
  }

  .dlg__btn.is-primary:hover {
    background: var(--ut-accent-press);
  }

  .dlg__btn.is-danger {
    background: var(--ut-danger);
    color: #fff;
  }

  .dlg__btn.is-danger:hover {
    background: #e0352b;
  }
</style>
