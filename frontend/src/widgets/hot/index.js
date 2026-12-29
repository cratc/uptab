import HotTile from './HotTile.vue'
import { openWidgetSettings } from '../../store.js'

/**
 * 热榜。
 *
 * 一个磁贴里横着排一排来源 tab，切到哪个就拉哪个。
 *
 * 「有哪些源、地址是什么、顺序」由管理员在 WP 后台的「uptab 导航 → 热榜接口」维护；
 * 「我能看哪几个」在「设置 → 热榜来源」里开关。所以组件自己的设置里
 * 只剩「显示条数」—— 早先那两项「来源 / 接口地址」已经收归上面两处，
 * 不再由单个磁贴决定。
 *
 * 数据来自后端 includes/widgets/hot.php，拉不到就显示失败，不在这里写死任何一家的结构。
 */
export default {
  type: 'hot',
  label: '热榜',
  desc: '一个磁贴里切换多个热榜来源',
  category: '工具',
  order: 10,

  sizes: [
    { w: 1, h: 1, label: '1×1' },
    { w: 2, h: 2, label: '2×2' },
    { w: 4, h: 2, label: '2×4' },
  ],

  defaults: { source: '', limit: 15 },

  fields: [
    { key: 'limit', label: '显示条数', type: 'number', min: 5, max: 50 },
  ],

  hint: '来源由管理员在后台维护，能看哪几个在「设置 → 热榜来源」里开关。拉不到时显示失败，不会拿别的源顶替。',

  component: HotTile,

  onOpen(tile) {
    openWidgetSettings(tile.id)
  },
}
