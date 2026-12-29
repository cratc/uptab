<?php
/**
 * 全站底栏（Dock）。
 *
 * 书签页那根底栏由前端（dock/Dock.vue）自己渲染；这里管的是「其他页面也显示」。
 *
 * 两条渲染路径，数据都是同一份，只是谁来读：
 *   - 已登录：数据在 uptab_items（zone='dock'），PHP 直接查、直接出 HTML，零 JS；
 *   - 游客：数据在浏览器 localStorage['uptab.guest.data']，服务端读不到，
 *     所以输出一个空容器 + 一小段内联脚本，脚本读本地那份、按同一套类名插进来。
 *     从没进过书签页（本地还没数据）时按 preset 那几条铺，跟书签页首屏一致。
 *
 * 为什么书签页不能整包引 Vue：frontend/src/styles.css 带着 `*{box-sizing}`、
 * `html,body{height:100%}`、`button{}`、`img{...}` 这些全局复位，全站引进来会把这个
 * 主题的版式搅乱。所以样式单独一份 assets/dock.css，两侧共用，见文件头的说明。
 *
 * 全站那根是只读展示：点开链接、右上角齿轮跳去设置，不提供删除。
 * 删除与新增一律回书签页做 —— 数据只有一份，改完全站跟着变。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Dock {

	/** 底栏最多几条，跟 class-store 的 limits 对齐。 */
	const MAX_ITEMS = 16;

	/** 窄屏隐藏阈值的下限。 */
	const MIN_HIDE_BELOW = 320;

	/** 齿轮图标（feather 的 settings），内联避免额外请求。 */
	const GEAR_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>';

	public static function init() {
		add_action( 'wp_head', array( __CLASS__, 'inline_style' ), 5 );
		add_action( 'wp_footer', array( __CLASS__, 'render' ), 20 );
	}

	/**
	 * 底栏样式直接内联进 <head>，不走 wp_enqueue_style 的外部文件。
	 *
	 * 为什么不用外链：dock.css 是手写文件、文件名没有 hash，只能靠 `?ver=` 当缓存键。
	 * 但只要链路上有一层会忽略 query string（部分 CDN 的「忽略查询参数」配置），
	 * 或者整页 HTML 被缓存，新旧 URL 就会命中同一个缓存对象 —— 表现就是
	 * 「一台机器正常、另一台死活是旧样式，清缓存和无痕都没用」。
	 * 内联之后样式与 HTML 同生共死，不存在版本错配。
	 *
	 * 代价是每个页面多 8KB 左右（gzip 后约 2KB）、且不能跨页命中缓存。
	 * 对一个纯静态的 CSS 来说，用这点开销换掉整类缓存问题，值。
	 */
	public static function inline_style() {
		if ( is_admin() || is_feed() || is_embed() || ! self::should_load() ) {
			return;
		}

		$file = UPTAB_NAV_DIR . 'assets/dock.css';

		if ( ! file_exists( $file ) ) {
			return;
		}

		$css = (string) file_get_contents( $file );

		if ( '' === $css ) {
			return;
		}

		/*
		 * 注意：上面这条 echo 结尾的换行是有意的（免得输出的样式与后续标签粘在一起）。
		 * 另外，写 PHP 注释时不要直接写「问号大于号」（PHP 结束标记）—— 它能把
		 * 单行注释直接掐断、提前退出 PHP 模式，后面几百行会被当成 HTML 吐出，
		 * 而且 php -l 还查不出来（语法本身是合法的）。
		 */
		echo '<style id="uptab-dock-css">' . $css . '</style>' . "\n";
        $theme = is_user_logged_in() ? Uptab_Nav_Store::settings( get_current_user_id() ) : Uptab_Nav_Store::default_settings();
        echo '<script>window.uptabWallpaperConfig=window.uptabWallpaperConfig||' . wp_json_encode( array( 'guest' => ! is_user_logged_in(), 'settings' => array( 'theme' => $theme['theme'], 'minimal' => false ) ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';' . file_get_contents( UPTAB_NAV_DIR . 'assets/theme.js' ) . '</script>';
	}

	/**
	 *   - 书签页一定要（那根由前端渲染）；
	 *   - 游客：服务端不知道他的开关（存在浏览器里），先加载，显不显示交给脚本；
	 *   - 登录用户：看「全站显示」开关与排除页。
	 */
	private static function should_load() {
		if ( self::is_nav_page() ) {
			return true;
		}

		if ( ! is_user_logged_in() ) {
			return true;
		}

		$settings = Uptab_Nav_Store::settings( get_current_user_id() );

		return ! empty( $settings['dock_on_global'] ) && ! self::excluded( $settings );
	}

	/**
	 * 书签页不出（那边前端已经有一根了），其余页面按登录态分流。
	 */
	public static function render() {
		if ( is_admin() || is_feed() || is_embed() || self::is_nav_page() ) {
			return;
		}

		if ( is_user_logged_in() ) {
			self::render_user();

			return;
		}

		self::render_guest();
	}

	/* ---------------------------------------------------------------
	 * 已登录：PHP 直出
	 * --------------------------------------------------------------- */

	private static function render_user() {
		$user_id  = get_current_user_id();
		$settings = Uptab_Nav_Store::settings( $user_id );

		if ( empty( $settings['dock_on_global'] ) || self::excluded( $settings ) ) {
			return;
		}

		$tiles = array_slice( Uptab_Nav_Store::dock_items( $user_id ), 0, self::MAX_ITEMS );

		if ( ! $tiles ) {
			return;
		}

		self::head_style( $settings );

		$pos    = self::pos( $settings );
		$target = ( isset( $settings['open_new_tab'] ) && false === $settings['open_new_tab'] ) ? '_self' : '_blank';

		echo '<div class="uptab-dock-wrap is-' . esc_attr( $pos ) . '" style="' . esc_attr( self::vars( $settings, false ) ) . '">' . "\n";
		echo '<nav class="uptab-dock' . esc_attr( self::glass_class( $settings ) ) . '" aria-label="常用书签">' . "\n";

		foreach ( $tiles as $tile ) {
			echo self::item( $tile, $target ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- 内部逐处转义
		}

		echo '</nav>' . "\n";
		echo self::gear(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- 固定标记
		echo '</div>' . "\n";
	}

	/**
	 * 一条底栏项。与 Dock.vue 的模板同构：有图出图，没图出首字。
	 */
	private static function item( $tile, $target ) {
		$title = (string) ( $tile['title'] ?? '' );
		$url   = (string) ( $tile['url'] ?? '' );
		$icon  = (string) ( $tile['icon'] ?? '' );
		$dead  = ! empty( $tile['dead'] );

		if ( '' === $title ) {
			$title = '未命名';
		}

		$label = $dead ? $title . '（来源已撤下）' : $title;

		if ( $dead || '' === $url ) {
			return '<span class="uptab-dock__item is-dead" title="' . esc_attr( $label ) . '">' . self::glyph( $tile, $icon ) . '</span>' . "\n";
		}

		return '<a class="uptab-dock__item" href="' . esc_url( $url ) . '" title="' . esc_attr( $label ) . '"'
			. ' target="' . esc_attr( $target ) . '" rel="noopener noreferrer">' . self::glyph( $tile, $icon ) . '</a>' . "\n";
	}

	/**
	 * 图标位：有图就出图，没有就出首字（跟 Dock.vue 的 glyphOf 一个规则）。
	 */
	private static function glyph( $tile, $icon ) {
		$payload = isset( $tile['payload'] ) && is_array( $tile['payload'] ) ? $tile['payload'] : array();
		$glyph   = isset( $payload['glyph'] ) ? (string) $payload['glyph'] : '';
		$color   = isset( $payload['color'] ) ? (string) $payload['color'] : '';

		if ( '' !== $icon ) {
			return '<img class="uptab-dock__img" src="' . esc_url( $icon ) . '" alt="" draggable="false">';
		}

		if ( '' === $glyph ) {
			$title = (string) ( $tile['title'] ?? '?' );
			$glyph = function_exists( 'mb_substr' ) ? mb_substr( $title, 0, 1, 'UTF-8' ) : substr( $title, 0, 1 );
		}

		$style = '' !== $color ? ' style="color:' . esc_attr( $color ) . '"' : '';

		return '<span class="uptab-dock__glyph"' . $style . '>' . esc_html( $glyph ) . '</span>';
	}

	/* ---------------------------------------------------------------
	 * 游客：空容器 + 内联脚本
	 * --------------------------------------------------------------- */

	/**
	 * 服务端不知道游客的设置（都在 localStorage），所以这里只给容器、
	 * 预设数据和默认值，显不显示、多大、放哪，全交给脚本按本地数据算。
	 */
	private static function render_guest() {
		$config = array(
			'nav'      => self::nav_page_url(),
			'preset'   => Uptab_Nav_Store::guest_dock_preset(),
			'defaults' => self::guest_defaults(),
			'gear'     => self::GEAR_SVG,
			'max'      => self::MAX_ITEMS,
		);

		$json = wp_json_encode(
			$config,
			JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
		);

		?>
<div id="uptab-guest-dock" class="uptab-dock-wrap" hidden></div>
<script>
window.uptabGuestDock = <?php echo $json; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- 已 JSON 编码并 HEX 转义 ?>;

/*
 * 游客底栏。数据来源与书签页同一份（localStorage['uptab.guest.data']），
 * 所以那边增删改，这里刷新就同步，不需要任何同步机制。
 * 没有本地数据时（第一次访问）用 PHP 下发的 preset 铺 5 条。
 */
(function () {
  var cfg = window.uptabGuestDock || {};
  var host = document.getElementById('uptab-guest-dock');

  if (!host || !cfg.nav) {
    return;
  }

  var data = null;

  try {
    data = JSON.parse(window.localStorage.getItem('uptab.guest.data') || 'null');
  } catch (err) {
    data = null;
  }

  var s = (data && data.settings) || cfg.defaults || {};

  // 关掉全站显示就不出头。默认（true）是开。
  if (s.dock_on_global === false) {
    return;
  }

  var tiles = data && Array.isArray(data.items)
    ? data.items.filter(function (one) { return one.zone === 'dock'; })
    : [];

  tiles.sort(function (a, b) {
    return (a.sort_order - b.sort_order) || (a.id - b.id);
  });

  tiles = tiles.slice(0, cfg.max || 16);

  // 本地还没有数据 —— 按预设铺，跟书签页首屏一模一样。
  if (!tiles.length) {
    tiles = (cfg.preset || []).slice(0, cfg.max || 16);
  }

  if (!tiles.length) {
    return;
  }

  function num(value, fallback) {
    var n = Number(value);

    return isFinite(n) ? n : fallback;
  }

  function clamp(value, min, max, fallback) {
    var n = num(value, fallback);

    return Math.min(max, Math.max(min, n));
  }

  var size = clamp(s.dock_size, 50, 100, 60);
  var pad = clamp(s.dock_padding, 4, 28, 10);
  var bottom = clamp(s.dock_bottom, 4, 120, 20);
  var hide = clamp(s.dock_hide_below, 320, 1920, 768);

  /*
   * 色调表：与 PHP 的 tint_colors()、前端 store.js 的 DOCK_TINTS 三处一致。
   * 游客这一根永远是全站那根，所以 auto 落 dark（页面本身最亮，只能压暗）。
   */
  var TINTS = {
    white: {
      fill: function (a) { return 'rgba(255,255,255,' + (a * 0.95).toFixed(3) + ')'; },
      line: 'rgba(255,255,255,0.72)', shine: 'rgba(255,255,255,0.45)',
      rim: 'rgba(255,255,255,0.85)', sat: '190%', bright: '1.02'
    },
    blue: {
      fill: function (a) { return 'rgba(0,132,255,' + (a * 0.2).toFixed(3) + ')'; },
      line: 'rgba(255,255,255,0.80)', shine: 'rgba(255,255,255,0.50)',
      rim: 'rgba(255,255,255,0.90)', sat: '190%', bright: '1.02'
    },
    dark: {
      fill: function (a) { return 'rgba(0,0,0,' + (a * 0.55).toFixed(3) + ')'; },
      line: 'rgba(255,255,255,0.20)', shine: 'rgba(255,255,255,0.18)',
      rim: 'rgba(255,255,255,0.26)', sat: '100%', bright: '0.86'
    }
  };

  var tintName = !s.dock_tint || s.dock_tint === 'auto' ? 'dark' : s.dock_tint;

  if (!TINTS[tintName]) {
    tintName = 'dark';
  }

  var tint = TINTS[tintName];
  var alpha = clamp(s.dock_opacity, 0, 100, 68) / 100;

  var vars = [
    '--ut-dock-size:' + size + 'px',
    '--ut-dock-gap:' + clamp(s.dock_gap, 4, 28, 15) + 'px',
    '--ut-dock-pad:' + pad + 'px',
    '--ut-dock-radius:' + clamp(s.dock_radius, 0, 40, 22) + 'px',
    '--ut-dock-icon-radius:' + clamp(s.dock_icon_radius, 0, 26, 12) + 'px',
    '--ut-dock-blur:' + clamp(s.dock_blur, 0, 60, 36) + 'px',
    '--ut-dock-bottom:' + bottom + 'px',
    '--ut-dock-fill:' + tint.fill(alpha),
    '--ut-dock-line:' + tint.line,
    '--ut-dock-shine:' + tint.shine,
    '--ut-dock-rim:' + tint.rim,
    '--ut-dock-sat:' + tint.sat,
    '--ut-dock-bright:' + tint.bright,
    '--ut-dock-z:999999'
  ].join(';');

  var pos = ['center', 'left', 'right'].indexOf(s.dock_pos) >= 0 ? s.dock_pos : 'center';

  host.className = 'uptab-dock-wrap is-' + pos;
  host.setAttribute('style', vars);

  function glyphOf(tile) {
    var payload = tile.payload || {};

    if (payload.glyph) {
      return payload.glyph;
    }

    return (tile.title || '?').slice(0, 1);
  }

  function makeItem(tile) {
    var a = document.createElement('a');

    a.className = 'uptab-dock__item';
    a.href = tile.url || '#';
    a.title = tile.title || '未命名';
    a.target = s.open_new_tab === false ? '_self' : '_blank';
    a.rel = 'noopener noreferrer';

    if (tile.icon) {
      var img = document.createElement('img');

      img.className = 'uptab-dock__img';
      img.src = tile.icon;
      img.alt = '';
      a.appendChild(img);

      return a;
    }

    var span = document.createElement('span');

    span.className = 'uptab-dock__glyph';
    span.textContent = glyphOf(tile);

    var color = tile.payload && tile.payload.color;

    if (color) {
      span.style.color = color;
    }

    a.appendChild(span);

    return a;
  }

  var nav = document.createElement('nav');

  nav.className = 'uptab-dock' + (s.dock_glass === 'frost' ? ' is-frost' : '');
  nav.setAttribute('aria-label', '常用书签');

  tiles.forEach(function (tile) {
    nav.appendChild(makeItem(tile));
  });

  var gear = document.createElement('a');

  gear.className = 'uptab-dock__gear';
  gear.href = cfg.nav + (cfg.nav.indexOf('?') >= 0 ? '&' : '?') + 'uptab=dock';
  gear.title = '底栏设置';
  gear.setAttribute('aria-label', '底栏设置');
  gear.innerHTML = cfg.gear || '';

  host.appendChild(nav);
  host.appendChild(gear);

  // 底部预留高度：不然底栏会压在页面内容上。公式与 PHP 那边同一套。
  var reservePx = size + pad * 2 + 2 + bottom + 12;

  /*
   * 显示、隐藏、预留三件事要一起算：
   * 窄屏把底栏藏了，预留也得撤掉，否则页面底部凭空多出一截空白。
   */
  function applyLayout() {
    var narrow = hide > 320 && window.innerWidth < hide;

    host.hidden = narrow;

    if (s.dock_reserve === true && !narrow) {
      document.body.style.paddingBottom = reservePx + 'px';
    } else {
      document.body.style.paddingBottom = '';
    }
  }

  applyLayout();
  window.addEventListener('resize', applyLayout);
})();
</script>
		<?php
	}

	/**
	 * 游客首访用的默认值。不引整个 default_settings()：
	 * 那边有一堆与底栏无关的键，塞进页面白白变大。
	 */
	private static function guest_defaults() {
		$all = Uptab_Nav_Store::default_settings();
		$out = array();

		foreach ( $all as $key => $value ) {
			if ( 0 === strpos( $key, 'dock_' ) || 'open_new_tab' === $key ) {
				$out[ $key ] = $value;
			}
		}

		return $out;
	}

	/* ---------------------------------------------------------------
	 * 公共零件
	 * --------------------------------------------------------------- */

	/**
	 * 右上角那颗齿轮：平时透明，鼠标进底栏才淡出。
	 * 触屏没有 hover，靠 dock.css 里的 @media (hover: none) 常驻。
	 */
	private static function gear() {
		$href = self::nav_page_url();
		$href = $href . ( false !== strpos( $href, '?' ) ? '&' : '?' ) . 'uptab=dock';

		return '<a class="uptab-dock__gear" href="' . esc_url( $href ) . '" title="底栏设置" aria-label="底栏设置">'
			. self::GEAR_SVG . '</a>' . "\n";
	}

	/**
	 * 页面底部的两条内联样式：
	 *   1. 窄屏隐藏 —— 媒体查询的条件不能引用 CSS 变量，只能按设置现拼；
	 *   2. 预留高度 —— 给 body 补 padding-bottom，底栏才不压住页脚。
	 *
	 * 两条要成对：窄屏把底栏藏了，预留也得跟着撤，否则页面底部会凭空多出一截空白。
	 * 所以预留高度写成 min-width 的那一半，与隐藏的 max-width 正好互补。
	 */
	private static function head_style( $settings ) {
		$hide_below = self::clamp( $settings['dock_hide_below'] ?? 0, self::MIN_HIDE_BELOW, 1920 );
		$reserve_on = ! empty( $settings['dock_reserve'] );
		$reserve    = self::reserve( $settings );
		$css        = '';

		if ( $hide_below > self::MIN_HIDE_BELOW ) {
			$css .= sprintf( '@media (max-width: %dpx){.uptab-dock-wrap{display:none}}', (int) $hide_below - 1 );

			if ( $reserve_on ) {
				$css .= sprintf( '@media (min-width: %dpx){body{padding-bottom:%dpx !important}}', (int) $hide_below, $reserve );
			}
		} elseif ( $reserve_on ) {
			$css .= sprintf( 'body{padding-bottom:%dpx !important}', $reserve );
		}

		if ( '' !== $css ) {
			echo '<style>' . $css . '</style>' . "\n"; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- 纯数字与固定类名
		}
	}

	/**
	 * 底栏实际占掉的高度：图标高 + 上下内边距 + 两道边框 + 距底边 + 一点呼吸。
	 * 与 render_guest 里那段 JS 的公式必须一致。
	 */
	private static function reserve( $settings ) {
		$size   = self::clamp( $settings['dock_size'] ?? 60, 50, 100 );
		$pad    = self::clamp( $settings['dock_padding'] ?? 10, 4, 28 );
		$bottom = self::clamp( $settings['dock_bottom'] ?? 20, 4, 120 );

		return $size + $pad * 2 + 2 + $bottom + 12;
	}

	/**
	 * 设置 → 内联 CSS 变量。与前端 store.js 的 cssVars、下面那段 JS 一一对应。
	 *
	 * $is_nav 决定「自动」色调落到哪一档：书签页有壁纸，白 tint 提亮后通透；
	 * 全站页面本身已经是最亮的浅灰，提亮等于什么都没做，所以走压暗的暗玻璃。
	 */
	private static function vars( $settings, $is_nav = false ) {
		$tint    = self::tint_colors( $settings, $is_nav );
		$opacity = self::clamp( $settings['dock_opacity'] ?? 68, 0, 100 ) / 100;

		$pairs = array(
			'--ut-dock-size'        => self::clamp( $settings['dock_size'] ?? 60, 50, 100 ) . 'px',
			'--ut-dock-gap'         => self::clamp( $settings['dock_gap'] ?? 15, 4, 28 ) . 'px',
			'--ut-dock-pad'         => self::clamp( $settings['dock_padding'] ?? 10, 4, 28 ) . 'px',
			'--ut-dock-radius'      => self::clamp( $settings['dock_radius'] ?? 22, 0, 40 ) . 'px',
			'--ut-dock-icon-radius' => self::clamp( $settings['dock_icon_radius'] ?? 12, 0, 26 ) . 'px',
			'--ut-dock-blur'        => self::clamp( $settings['dock_blur'] ?? 36, 0, 60 ) . 'px',
			'--ut-dock-bottom'      => self::clamp( $settings['dock_bottom'] ?? 20, 4, 120 ) . 'px',
			'--ut-dock-fill'        => $tint['fill']( $opacity ),
			'--ut-dock-line'        => $tint['line'],
			'--ut-dock-shine'       => $tint['shine'],
			'--ut-dock-rim'         => $tint['rim'],
			'--ut-dock-sat'         => $tint['sat'],
			'--ut-dock-bright'      => $tint['bright'],

			/*
			 * 全站那根要压过主题里所有固定元素（返顶按钮、浮动客服之类）。
			 * 书签页那根不给这个值，走 dock.css 的兜底 20，否则会盖住自己的
			 * 设置面板（60）、右键菜单（70）。
			 */
			'--ut-dock-z'           => '999999',
		);

		$out = array();

		foreach ( $pairs as $key => $value ) {
			$out[] = $key . ':' . $value;
		}

		return implode( ';', $out );
	}

	/**
	 * 各档色调的取值。fill 是个闭包，因为它的 alpha 要跟着「背景不透明度」滑块走，
	 * 而每档的浓度系数不同 —— 同一个滑块在白 tint 上是 0.95 倍，在纯黑上是 0.55 倍。
	 *
	 * dark 是「什么色都不要、就是要压暗」那一档：纯黑填充 + brightness 压暗 +
	 * saturate 归 100%（拉高饱和会把背景的颜色带出来，就不无色了）。
	 */
	private static function tint_colors( $settings, $is_nav ) {
		$name = self::tint_name( $settings, $is_nav );

		if ( 'dark' === $name ) {
			return array(
				'fill'   => function ( $a ) {
					return sprintf( 'rgba(0,0,0,%.3f)', $a * 0.55 );
				},
				'line'   => 'rgba(255,255,255,0.20)',
				'shine'  => 'rgba(255,255,255,0.18)',
				'rim'    => 'rgba(255,255,255,0.26)',
				'sat'    => '100%',
				'bright' => '0.86',
			);
		}

		if ( 'blue' === $name ) {
			return array(
				'fill'   => function ( $a ) {
					return sprintf( 'rgba(0,132,255,%.3f)', $a * 0.20 );
				},
				'line'   => 'rgba(255,255,255,0.80)',
				'shine'  => 'rgba(255,255,255,0.50)',
				'rim'    => 'rgba(255,255,255,0.90)',
				'sat'    => '190%',
				'bright' => '1.02',
			);
		}

		return array(
			'fill'   => function ( $a ) {
				return sprintf( 'rgba(255,255,255,%.3f)', $a * 0.95 );
			},
			'line'   => 'rgba(255,255,255,0.72)',
			'shine'  => 'rgba(255,255,255,0.45)',
			'rim'    => 'rgba(255,255,255,0.85)',
			'sat'    => '190%',
			'bright' => '1.02',
		);
	}

	/**
	 * 设置里存的是 auto / white / blue / dark；auto 按「这是书签页吗」落到具体一档。
	 */
	private static function tint_name( $settings, $is_nav ) {
		$tint = isset( $settings['dock_tint'] ) ? (string) $settings['dock_tint'] : 'auto';

		if ( 'auto' === $tint ) {
			return $is_nav ? 'white' : 'dark';
		}

		return in_array( $tint, array( 'white', 'blue', 'dark' ), true ) ? $tint : 'white';
	}

	/**
	 * 玻璃风格：liquid（带棱与光带）/ frost（普通毛玻璃）。返回的是 class 后缀。
	 */
	private static function glass_class( $settings ) {
		$glass = isset( $settings['dock_glass'] ) ? (string) $settings['dock_glass'] : 'liquid';

		return 'frost' === $glass ? ' is-frost' : '';
	}

	private static function pos( $settings ) {
		$pos = isset( $settings['dock_pos'] ) ? (string) $settings['dock_pos'] : 'center';

		return in_array( $pos, array( 'center', 'left', 'right' ), true ) ? $pos : 'center';
	}

	/**
	 * 书签页地址：找用了本插件模板的那个页面。找不到就退到站点首页。
	 */
	private static function nav_page_url() {
		static $url = null;

		if ( null !== $url ) {
			return $url;
		}

		$url = home_url( '/' );

		$pages = get_pages(
			array(
				'meta_key'      => '_wp_page_template',
				'meta_value'    => Uptab_Nav_Plugin::TEMPLATE_SLUG,
				'number'        => 1,
				'post_status'   => 'publish',
			)
		);

		if ( $pages && ! empty( $pages[0]->ID ) ) {
			$link = get_permalink( $pages[0]->ID );

			if ( $link ) {
				$url = $link;
			}
		}

		return $url;
	}

	/**
	 * 当前请求是不是「uptab 书签导航页」。
	 */
	private static function is_nav_page() {
		if ( ! is_page() ) {
			return false;
		}

		$page_id = get_queried_object_id();

		if ( ! $page_id ) {
			return false;
		}

		return Uptab_Nav_Plugin::TEMPLATE_SLUG === get_page_template_slug( $page_id );
	}

	/**
	 * 设置里排除掉的页面（dock_exclude，逗号分隔的页面 ID）。
	 */
	private static function excluded( $settings ) {
		$raw = isset( $settings['dock_exclude'] ) ? (string) $settings['dock_exclude'] : '';

		if ( '' === trim( $raw ) ) {
			return false;
		}

		$ids = array_filter( array_map( 'intval', preg_split( '/[^0-9]+/', $raw, -1, PREG_SPLIT_NO_EMPTY ) ) );

		if ( ! $ids ) {
			return false;
		}

		return is_page( $ids );
	}

	private static function clamp( $value, $min, $max ) {
		$n = (int) $value;

		if ( $n < $min ) {
			$n = $min;
		}

		if ( $n > $max ) {
			$n = $max;
		}

		return $n;
	}
}
