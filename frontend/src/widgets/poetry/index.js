import PoetryTile from './PoetryTile.vue'
import { openWidgetSettings } from '../../store.js'

/**
 * 今日诗词。
 *
 * 默认按当天挑一句（同一天刷新恒定，换天才换），也能在设置里锁定某一句。
 * 诗句来自本目录 poems.js 的内置数组，不请求任何接口 —— 所以后端不用登记。
 *
 * 借鉴自 mTab 的「今日诗词」，按 uptab 的组件契约重写。
 */
export default {
  type: 'poetry',
  label: '今日诗词',
  desc: '每天一句古诗词，也能锁定自己喜欢的',
  category: '生活',
  order: 55,

  sizes: [
    { w: 1, h: 1, label: '1×1' },
    { w: 2, h: 1, label: '1×2' },
    { w: 1, h: 2, label: '2×1' },
    { w: 2, h: 2, label: '2×2' },
    { w: 4, h: 2, label: '2×4' },
  ],

  defaults: { pick: '' },

  fields: [
    {
      key: 'pick',
      label: '指定诗句',
      type: 'select',
      options: [
        { value: '', label: '每天自动换' },
        { value: 0, label: '1. 人生自古谁无死' },
        { value: 1, label: '2. 会当凌绝顶' },
        { value: 2, label: '3. 长风破浪会有时' },
        { value: 3, label: '4. 沉舟侧畔千帆过' },
        { value: 4, label: '5. 不畏浮云遮望眼' },
        { value: 5, label: '6. 山重水复疑无路' },
        { value: 8, label: '9. 海内存知己' },
        { value: 10, label: '11. 采菊东篱下' },
        { value: 20, label: '21. 天生我材必有用' },
        { value: 22, label: '23. 但愿人长久' },
        { value: 24, label: '25. 众里寻他千百度' },
        { value: 28, label: '29. 路漫漫其修远兮' },
        { value: 30, label: '31. 天行健，君子以自强不息' },
      ],
    },
  ],

  hint: '内置 32 句公有领域古诗词，全部本地挑，不联网。想换自己的句子就改 poems.js 那个数组。',

  component: PoetryTile,

  onOpen(tile) {
    openWidgetSettings(tile.id)
  },
}
