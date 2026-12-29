import MoyuTile from './MoyuTile.vue'
import { openWidgetSettings } from '../../store.js'

/**
 * 摸鱼倒计时。
 *
 * 报「离下班还有多久、今天过了多少、已经摸到多少钱」。
 * 全靠本机时间算，后端不用登记 —— 这个目录就是全部。
 *
 * 借鉴自 mTab 的「摸鱼倒计时」，按 uptab 的组件契约重写：
 * sizes / fields / component 都在这里，别处不用改。
 *
 * 夜班（下班早于上班）自动当成次日，不报负数。
 * 钱那一项按「月薪 ÷ 当月工作日 × 已工作比例」估，纯娱乐口径，不查法定节假日。
 */
export default {
  type: 'moyu',
  label: '摸鱼倒计时',
  desc: '离下班还有多久，今天已经摸到多少钱',
  category: '生活',
  order: 35,

  sizes: [
    { w: 1, h: 1, label: '1×1' },
    { w: 2, h: 1, label: '1×2' },
    { w: 1, h: 2, label: '2×1' },
    { w: 2, h: 2, label: '2×2' },
    { w: 4, h: 2, label: '2×4' },
  ],

  defaults: { clockIn: '09:00', clockOut: '18:00', salary: '' },

  fields: [
    { key: 'clockIn', label: '上班时间', type: 'text', placeholder: '09:00' },
    { key: 'clockOut', label: '下班时间', type: 'text', placeholder: '18:00' },
    { key: 'salary', label: '月薪（可空）', type: 'number', min: 0, max: 10000000 },
  ],

  hint: '时间填 24 小时制 HH:mm。下班早于上班按夜班算（次日下班）。月薪只用来估「今日已到手」，不填就不显示。',

  component: MoyuTile,

  onOpen(tile) {
    openWidgetSettings(tile.id)
  },
}
