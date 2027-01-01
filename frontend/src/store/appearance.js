/** 设置派生的 CSS 变量、标签和 Dock 外观。 */
import { computed } from 'vue'
import { GUEST_DEFAULTS as DEFAULTS } from '../data/preset.js'

export function createAppearanceStore({ state }) {
  const labelHidden = computed(() => !!state.settings.label_hidden)

  /** 时钟字体的几个可选栈，值原样进 CSS 变量。选项名在 ClockSettings.vue 里。 */
  const CLOCK_FONTS = {
    default: 'inherit',
    mono: 'ui-monospace, Consolas, "Cascadia Mono", Menlo, monospace',
    serif: 'Georgia, "Times New Roman", "Songti SC", SimSun, serif',
    round: '"HarmonyOS Sans SC", MiSans, "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',

    /*
     * 后四个是随插件打包的字体（文件在 frontend/src/fonts/，@font-face 在 styles.css）。
     * 授权都是可打包可网页嵌入的：Aileron 是 CC0，Corben / Frick / DSEG7 是 OFL 1.1。
     * 都只有一个可用字重，后面缀系统字体是给缺字兜底（比如时间里的 AM / PM）。
     */
    aileron: '"uptab Aileron", "Segoe UI", system-ui, sans-serif',
    corben: '"uptab Corben", Georgia, "Times New Roman", serif',
    frick: '"uptab Frick", "Segoe UI", system-ui, sans-serif',
    dseg: '"uptab DSEG7", ui-monospace, Consolas, monospace',
  }

  /**
   * 底栏的尺寸类变量：先夹到设定范围，再拼 px。
   * 夹一下是防库里存的旧值/手改值把界面撑坏，跟 PHP 那边的 clamp 同一套边界。
   */
  function dockPx(value, fallback, min, max) {
    const n = Number(value)
    const v = Number.isFinite(n) ? n : fallback

    return `${Math.min(max, Math.max(min, v))}px`
  }

  /**
   * 底栏玻璃的色调表 —— 与 includes/class-dock.php 的 tint_colors() 逐项对应。
   *
   * fill 是个函数：alpha 跟着「背景不透明度」滑块走，而每档的浓度系数不同
   * （同一个滑块，白 tint 走 0.95 倍，纯黑只走 0.55 倍）。
   *
   * dark 是「不要任何色相、就是要压暗」那一档：纯黑填充 + brightness 压暗 +
   * saturate 归 100% —— 拉高饱和会把背景的颜色带出来，就不无色了。
   */
  const DOCK_TINTS = {
    white: {
      fill: (a) => `rgba(255,255,255,${(a * 0.95).toFixed(3)})`,
      line: 'rgba(255,255,255,0.72)',
      shine: 'rgba(255,255,255,0.45)',
      rim: 'rgba(255,255,255,0.85)',
      sat: '190%',
      bright: '1.02',
    },
    blue: {
      fill: (a) => `rgba(0,132,255,${(a * 0.2).toFixed(3)})`,
      line: 'rgba(255,255,255,0.80)',
      shine: 'rgba(255,255,255,0.50)',
      rim: 'rgba(255,255,255,0.90)',
      sat: '190%',
      bright: '1.02',
    },
    dark: {
      fill: (a) => `rgba(0,0,0,${(a * 0.55).toFixed(3)})`,
      line: 'rgba(255,255,255,0.20)',
      shine: 'rgba(255,255,255,0.18)',
      rim: 'rgba(255,255,255,0.26)',
      sat: '100%',
      bright: '0.86',
    },
  }

  /**
   * 设置里存 auto / white / blue / dark。auto 按「这是不是书签页」落到具体一档：
   * 书签页有壁纸，白 tint 提亮后通透；全站页面本身最亮，提亮没意义，只能压暗。
   */
  function dockTintName(settings, isNavPage) {
    const tint = (settings && settings.dock_tint) || 'auto'

    if (tint === 'auto') {
      return isNavPage ? 'white' : 'dark'
    }

    return DOCK_TINTS[tint] ? tint : 'white'
  }

  /** 取某一档色调的完整取值（fill 是函数，要另外传 alpha 进去）。设置页的预览条也用它。 */
  function dockTintColors(settings, isNavPage) {
    return DOCK_TINTS[dockTintName(settings, isNavPage)]
  }

  /** 玻璃风格 class：普通毛玻璃（frost）把棱与光带抽掉。 */
  function dockGlassClass(settings) {
    return (settings && settings.dock_glass) === 'frost' ? 'is-frost' : ''
  }

  /**
   * 设置 → CSS 变量。墙面各处只读这些变量，不各自算一遍。
   * 「与搜索框间隔」是 0–20 档，一档 4px（最大 80px），默认 12 档 = 48px。
   * 搜索框那几项同理：长度/高度/圆角是 px；毛玻璃 0–100 映射成 0–20px 的模糊半径。
   */
  const cssVars = computed(() => {
    const s = state.settings

    const num = (value, fallback) => {
      const n = Number(value)
      return Number.isFinite(n) ? n : fallback
    }

    const px = (value, fallback) => `${num(value, fallback)}px`

    const spread = Number(s.spread_width)

    // 书签页这一根：auto 落 white（壁纸在底下，白 tint 提亮才通透）
    const dockTint = DOCK_TINTS[dockTintName(s, true)]

    return {
      '--ut-icon-size': px(s.icon_size, DEFAULTS.icon_size),
      '--ut-icon-radius': px(s.icon_radius, DEFAULTS.icon_radius),
      '--ut-icon-opacity': String(
        Math.min(1, Math.max(0.1, (Number(s.icon_opacity) || 100) / 100))
      ),
      '--ut-gap-row': px(s.gap_row, DEFAULTS.gap_row),
      '--ut-gap-col': px(s.gap_col, DEFAULTS.gap_col),
      '--ut-label-size': px(s.label_size, DEFAULTS.label_size),
      '--ut-spread-width':
        s.spread_unit === 'pixel' ? px(s.spread_width, DEFAULTS.spread_width) : `${Number.isFinite(spread) ? spread : DEFAULTS.spread_width}%`,
      '--ut-search-gap': px(num(s.search_gap, DEFAULTS.search_gap) * 4, DEFAULTS.search_gap * 4),
      '--ut-search-radius': px(s.search_radius, DEFAULTS.search_radius),
      '--ut-search-height': px(s.search_height, DEFAULTS.search_height),
      '--ut-search-width': px(s.search_width, DEFAULTS.search_width),
      '--ut-search-opacity': String(
        Math.min(1, Math.max(0, num(s.search_opacity, 100) / 100))
      ),
      '--ut-search-blur': px(num(s.search_blur, DEFAULTS.search_blur) / 5, DEFAULTS.search_blur / 5),
      /*
       * 搜索框玻璃固定是白色毛玻璃，文字只能用深色 —— 旧的「浅色文字」档在
       * 白底上读不出来。两档都映射成深字，存量用户存的 'light' 也就地兜底，
       * 不用动库里的数据。设置项本身保留，界面上仍能切换。
       */
      '--ut-search-ink': '#1c1c1e',
      '--ut-search-ink-dim': 'rgba(60, 60, 67, 0.62)',
      '--ut-clock-size': px(s.clock_size, DEFAULTS.clock_size),
      // '#ffffff' 是旧深色主题的默认值，浅色主题下白字压白底不可读，就地兜底成深字。
      '--ut-clock-color':
        s.clock_color && s.clock_color !== '#ffffff' ? s.clock_color : DEFAULTS.clock_color,
      '--ut-clock-font': CLOCK_FONTS[s.clock_font] || CLOCK_FONTS.default,
      '--ut-smooth': s.radius_smooth ? '1' : '0',
      /*
       * 底栏。书签页这一根读这些变量（dock.css 里的兜底值与之同值），
       * 全站那一根由 includes/class-dock.php 把同样的键内联到 <nav> 上。
       * 加了新键，两边都要补。
       */
      '--ut-dock-size': dockPx(s.dock_size, DEFAULTS.dock_size, 50, 100),
      '--ut-dock-gap': dockPx(s.dock_gap, DEFAULTS.dock_gap, 4, 28),
      '--ut-dock-pad': dockPx(s.dock_padding, 10, 4, 28),
      '--ut-dock-radius': dockPx(s.dock_radius, DEFAULTS.dock_radius, 0, 40),
      '--ut-dock-icon-radius': dockPx(s.dock_icon_radius, DEFAULTS.dock_icon_radius, 0, 26),
      '--ut-dock-blur': dockPx(s.dock_blur, 36, 0, 60),
      '--ut-dock-bottom': dockPx(s.dock_bottom, DEFAULTS.dock_bottom, 4, 120),
      '--ut-dock-fill': dockTint.fill(Math.min(1, Math.max(0, num(s.dock_opacity, DEFAULTS.dock_opacity) / 100))),
      '--ut-dock-line': dockTint.line,
      '--ut-dock-shine': dockTint.shine,
      '--ut-dock-rim': dockTint.rim,
      '--ut-dock-sat': dockTint.sat,
      '--ut-dock-bright': dockTint.bright,
    }
  })

  return { labelHidden, dockTintName, dockTintColors, dockGlassClass, cssVars }
}
