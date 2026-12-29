<script setup>
import { computed } from 'vue'
import { state, hotSourceOn, setHotSourceOn } from '../store.js'

/**
 * 热榜来源设置。
 *
 * 清单（有哪些源、地址是什么、顺序）由管理员在 WP 后台的「uptab 导航 → 热榜接口」维护，
 * 这里只读，不提供增删改。
 *
 * 用户能做的只有开关：存成 settings.hot_override，只记自己改过的那几个，
 * 没改过的跟着后台的「默认显示」走 —— 所以管理员新加一个源，这里会自动多出一行。
 */
const list = computed(() => state.hotSources || [])
const onCount = computed(() => list.value.filter((one) => hotSourceOn(one.slug)).length)

/** 每个源用名字首字当图标，底色按顺序轮着给 —— 不依赖外站 favicon。 */
const TINTS = ['#b23a2e', '#24406b', '#0f7f74', '#6d4aa8', '#b07d1a', '#2f6b3c']

function tint(index) {
  return TINTS[index % TINTS.length]
}
</script>

<template>
  <div class="hot-settings">
    <div class="bar">
      <span class="bar__tip">点右侧开关，只有开着的才会出现在热榜组件里</span>
      <span class="bar__count">已启用 {{ onCount }} / {{ list.length }}</span>
    </div>

    <div v-if="!list.length" class="empty">
      还没有可用的热榜来源。让管理员在 WP 后台的「uptab 导航 → 热榜接口」里加几个。
    </div>

    <div v-else class="list">
      <div
        v-for="(item, index) in list"
        :key="item.slug"
        class="row"
        :class="{ 'is-off': !hotSourceOn(item.slug) }"
      >
        <span class="row__icon" :style="{ background: tint(index) }">{{ item.title.slice(0, 1) }}</span>

        <span class="row__text">
          <span class="row__name">{{ item.title }}</span>
          <span class="row__url">{{ item.note || (item.kind === 'rss' ? 'RSS 订阅源' : '热榜接口') }}</span>
        </span>

        <button
          class="switch"
          :class="{ 'is-on': hotSourceOn(item.slug) }"
          type="button"
          :aria-pressed="hotSourceOn(item.slug)"
          @click="setHotSourceOn(item.slug, !hotSourceOn(item.slug))"
        >
          <span class="switch__dot" />
        </button>
      </div>
    </div>

    <p class="hint">
      来源由管理员在后台统一配置，接口地址和顺序你这边改不了；开着的源会在热榜组件的顶部排成一行 tab，
      鼠标放在组件里滚动就能翻。
    </p>
  </div>
</template>

<style scoped>
  .hot-settings {
    padding: 4px 2px 24px;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
  }

  .empty {
    padding: 22px 16px;
    border: 1px dashed var(--ut-line);
    border-radius: 14px;
    color: var(--ut-ink-dim);
    font-size: 13px;
    text-align: center;
  }

  .list {
    display: grid;
    gap: 8px;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border: 1px solid var(--ut-line);
    border-radius: var(--ut-radius-md);
    background: var(--ut-fill-3);
    transition: opacity var(--ut-dur) var(--ut-ease);
  }

  .row.is-off {
    opacity: 0.5;
  }

  .row__icon {
    flex: 0 0 auto;
    width: 36px;
    height: 36px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: #fff;
    font-size: 15px;
    font-weight: 600;
  }

  .row__text {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }

  .row__name {
    font-size: 13.5px;
  }

  .row__url {
    overflow: hidden;
    color: var(--ut-ink-dim);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .switch {
    position: relative;
    flex: 0 0 auto;
    width: 44px;
    height: 24px;
    padding: 2px;
    border-radius: 999px;
    background: rgba(120, 120, 128, 0.32);
    transition: background var(--ut-dur-slow) var(--ut-ease);
  }

  .switch__dot {
    display: block;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    transition: transform var(--ut-dur-slow) var(--ut-ease);
  }

  .switch.is-on {
    background: var(--ut-primary);
  }

  .switch.is-on .switch__dot {
    transform: translateX(20px);
  }

  .hint {
    margin: 16px 0 0;
    color: var(--ut-ink-dim);
    font-size: 12.5px;
    line-height: 1.8;
  }
</style>
