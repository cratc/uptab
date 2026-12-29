<script setup>
import { computed, onBeforeUnmount, watch } from 'vue'
import { closeFolder, openFolderChildren, openFolderItem, say, openLink } from '../store.js'

/**
 * 文件夹打开态。
 *
 * 所有文件夹打开后都是同一块面板，不随原外框尺寸变化：
 * 居中毛玻璃、顶部名称胶囊、内部固定 8 列、超出内部滚动，面板本身不拉高。
 */
const folder = openFolderItem
const kids = openFolderChildren

const open = computed(() => !!folder.value)

function glyphOf(tile) {
  if (tile.payload && tile.payload.glyph) {
    return tile.payload.glyph
  }

  return (tile.title || '?').slice(0, 1)
}

function openChild(tile) {
  if (tile.dead) {
    say('这条书签的来源已被撤下')

    return
  }

  if (tile.url) {
    openLink(tile.url)
  }
}

function onKey(event) {
  if (event.key === 'Escape') {
    closeFolder()
  }
}

watch(open, (isOpen) => {
  if (isOpen) {
    window.addEventListener('keydown', onKey)
  } else {
    window.removeEventListener('keydown', onKey)
  }
})

onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="fpanel" @click.self="closeFolder">
      <div class="fpanel__box" v-dialog-focus="closeFolder" role="dialog" aria-modal="true" aria-label="文件夹">
        <div class="fpanel__head">
          <span class="fpanel__name">{{ folder.title }}</span><button type="button" aria-label="关闭文件夹" @click="closeFolder">✕</button>
        </div>

        <div class="fpanel__body ut-scroll">
          <button
            v-for="tile in kids"
            :key="tile.id"
            class="fpanel__item"
            :class="{ 'is-dead': tile.dead }"
            type="button"
            :title="tile.dead ? `${tile.title}（来源已撤下）` : tile.title"
            @click="openChild(tile)"
          >
            <span class="fpanel__icon">
              <img v-if="tile.icon" :src="tile.icon" alt="">
              <span v-else class="fpanel__glyph">{{ glyphOf(tile) }}</span>
            </span>
            <span class="fpanel__label">{{ tile.title }}</span>
          </button>

          <p v-if="!kids.length" class="fpanel__empty">这个文件夹是空的。</p>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
  .fpanel {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 40px 24px;
    background: var(--ut-scrim);
    backdrop-filter: blur(var(--ut-scrim-blur));
    z-index: 60;
  }

  .fpanel__box {
    width: min(980px, 82vw);
    max-height: 78vh;
    display: flex;
    flex-direction: column;
    padding: 22px 26px 26px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-xl);
    background: var(--ut-glass-strong);
    backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    -webkit-backdrop-filter: blur(var(--ut-glass-blur)) saturate(var(--ut-glass-saturate));
    box-shadow: var(--ut-shadow-glass);
  }

  .fpanel__head {
    display: flex;
    justify-content: center;
    padding-bottom: 18px;
  }

  .fpanel__name {
    padding: 7px 20px;
    border: 1px solid var(--ut-glass-line);
    border-radius: var(--ut-radius-pill);
    background: var(--ut-fill);
    font-size: 14px;
  }

  .fpanel__body {
    display: grid;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    gap: 22px 14px;
    min-height: 0;
    overflow-y: auto;
  }

  .fpanel__item {
    display: grid;
    justify-items: center;
    gap: 8px;
    padding: 4px;
    border-radius: 12px;
    transition: background var(--ut-dur) var(--ut-ease);
  }

  .fpanel__item:hover {
    background: var(--ut-fill);
  }

  .fpanel__icon {
    width: 64px;
    height: 64px;
    display: grid;
    place-items: center;
    overflow: hidden;
    border-radius: var(--ut-icon-radius);
    background: #fff;
    border: 1px solid var(--ut-hairline);
    box-shadow: var(--ut-shadow-sm);
  }

  .fpanel__icon img {
    width: 60%;
    height: 60%;
    object-fit: contain;
  }

  .fpanel__glyph {
    color: var(--ut-primary);
    font-size: 24px;
    font-weight: 600;
    line-height: 1;
  }

  .fpanel__label {
    max-width: 100%;
    overflow: hidden;
    color: var(--ut-ink);
    font-size: 13px;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fpanel__item.is-dead {
    filter: grayscale(1);
    opacity: 0.5;
  }

  .fpanel__empty {
    grid-column: 1 / -1;
    margin: 22px 0;
    color: var(--ut-ink-dim);
    font-size: 13px;
    text-align: center;
  }
.fpanel__head{display:flex;justify-content:space-between;align-items:center;gap:10px}.fpanel__head button{padding:10px;color:var(--ut-ink)}
@media(max-width:768px){.fpanel{padding:12px}.fpanel__box{width:100%;max-height:90dvh;padding:16px;display:flex;flex-direction:column;min-height:0}.fpanel__body{grid-template-columns:repeat(4,minmax(0,1fr));gap:18px 10px;overflow:auto;min-height:0;grid-auto-flow:row}.fpanel__name{white-space:normal;overflow-wrap:anywhere;padding:8px}.fpanel__item{min-width:0;padding:2px}.fpanel__icon{width:min(64px,100%);height:auto;aspect-ratio:1}.fpanel__label{font-size:12px}}
</style>
