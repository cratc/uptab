import NoteTile from './NoteTile.vue'
import NoteWindow from './NoteWindow.vue'
import { openNoteWindow } from '../../store.js'

/**
 * 笔记。
 *
 * 尺寸分两态（见 docs/外观记录.md 图3）：
 *   1×1 / 1×2 / 2×1  封面：黄底渐变 + 一支笔
 *   2×2 / 2×4        展开：棕色标题栏（我的笔记 + 笔记/待办切换）+ 黄底横线列表
 * 点磁贴打开 60vw × 80vh 的笔记窗口，编辑 / 预览两态。
 */
export default {
  type: 'note',
  label: '笔记',
  desc: '随手记点东西，也能当待办',
  category: '效率',
  order: 20,

  sizes: [
    { w: 1, h: 1, label: '1×1' },
    { w: 2, h: 1, label: '1×2' },
    { w: 1, h: 2, label: '2×1' },
    { w: 2, h: 2, label: '2×2' },
    { w: 4, h: 2, label: '2×4' },
  ],

  defaults: { view: 'note' },

  fields: [
    {
      key: 'view',
      label: '默认显示',
      type: 'select',
      options: [
        { value: 'note', label: '笔记' },
        { value: 'todo', label: '待办' },
      ],
    },
  ],

  hint: '正文存在自己的表里，磁贴只做入口。预览支持 # 标题、**粗体**、- 列表、[文字](链接)。',

  component: NoteTile,
  window: NoteWindow,

  onOpen(tile) {
    openNoteWindow(tile)
  },
}
