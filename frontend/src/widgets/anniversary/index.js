import AnniversaryTile from './AnniversaryTile.vue'
import AnniversaryWindow from './AnniversaryWindow.vue'
import { state } from '../../store.js'

/**
 * 纪念日。
 *
 * 两种口径：正数第几天（在一起第 128 天）、倒数到下一个周年（还有 42 天）。
 * 日期全在本机算，不请求任何接口，所以后端不用登记 —— 这个目录就是全部。
 *
 * 借鉴自 mTab 的「纪念日」组件，但按 uptab 的组件契约重写：
 * 尺寸档、设置项、磁贴、窗口都在这一个目录里，别处不用改。
 */
export default {
  type: 'anniversary',
  label: '纪念日',
  desc: '在一起多少天，或离纪念日还有多久',
  category: '生活',
  order: 45,

  sizes: [
    { w: 1, h: 1, label: '1×1' },
    { w: 2, h: 1, label: '1×2' },
    { w: 1, h: 2, label: '2×1' },
    { w: 2, h: 2, label: '2×2' },
  ],

  defaults: { mode: 'countup', name: '', date: '' },

  fields: [
    {
      key: 'mode',
      label: '计算方式',
      type: 'select',
      options: [
        { value: 'countup', label: '正数第几天' },
        { value: 'anniversary', label: '倒数到下一个周年' },
      ],
    },
    { key: 'name', label: '名称', type: 'text', placeholder: '不填就叫「纪念日」' },
    { key: 'date', label: '起始日期', type: 'datetime' },
  ],

  hint: '按公历计算，起始当天算第 1 天。2 月 29 日在没有 29 日的年份顺延到 3 月 1 日。',

  component: AnniversaryTile,
  window: AnniversaryWindow,

  onOpen(tile) {
    state.dailyWindow = { type: 'anniversary', id: tile.id }
  },
}
