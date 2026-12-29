import CountdownTile from './CountdownTile.vue'
import { openWidgetSettings } from '../../store.js'

/**
 * 倒计时。
 *
 * 默认内置三个节日，自动取最近的一个；也能在设置里填自己的名称与日期。
 * 小尺寸只报「还有几天」，2×2 起展开到天 / 时 / 分 / 秒。
 */
export default {
  type: 'countdown',
  label: '倒计时',
  desc: '离元旦、春节、国庆还有多久，也能自己定一个日子',
  category: '生活',
  order: 30,

  sizes: [
    { w: 1, h: 1, label: '1×1' },
    { w: 2, h: 1, label: '1×2' },
    { w: 1, h: 2, label: '2×1' },
    { w: 2, h: 2, label: '2×2' },
  ],

  defaults: { mode: 'builtin', festival: 'newyear', name: '', target: '' },

  fields: [
    {
      key: 'mode',
      label: '目标',
      type: 'select',
      options: [
        { value: 'builtin', label: '内置节日（自动取最近一个）' },
        { value: 'custom', label: '自定义日期' },
      ],
    },
    {
      key: 'festival',
      label: '节日',
      type: 'select',
      options: [
        { value: 'newyear', label: '元旦' },
        { value: 'spring', label: '春节' },
        { value: 'national', label: '国庆' },
      ],
    },
    { key: 'name', label: '名称', type: 'text', placeholder: '不填就用节日名' },
    { key: 'target', label: '目标时间', type: 'datetime' },
  ],

  hint: '内置节日取最近的一个：元旦 1 月 1 日、国庆 10 月 1 日、春节按农历换算（内置表到 2040 年）。',

  component: CountdownTile,

  onOpen(tile) {
    openWidgetSettings(tile.id)
  },
}
