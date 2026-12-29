<?php
/** @internal 外观默认值和用户设置；写入通过共享事务检查结果。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Settings {

	/**
	 * 外观设置，存 user_meta uptab_settings，读出来补默认值。
	 */
	public static function settings( $user_id ) {
		$saved = get_user_meta( (int) $user_id, 'uptab_settings', true );

		return self::merge_settings( is_array( $saved ) ? $saved : array() );
	}

	/**
	 * 存外观设置。
	 *
	 * 先读已存的再合并，所以前端只发变动的那几项也不会把其余项打回默认。
	 * 写进去的是合并后的完整对象，只认已知键。
	 */
	public static function save_settings( $user_id, $data ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $data ) {
			return self::save_settings_write( $user_id, $data );
		}, true );
	}

	private static function save_settings_write( $user_id, $data ) {
		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return self::default_settings();
		}

		$saved   = get_user_meta( $user_id, 'uptab_settings', true );
		$saved   = is_array( $saved ) ? $saved : array();
		$merged  = self::merge_settings( array_merge( $saved, (array) $data ) );

		if ( $saved !== $merged && false === update_user_meta( $user_id, 'uptab_settings', $merged ) ) {
			wp_cache_delete( $user_id, 'user_meta' );
			if ( get_user_meta( $user_id, 'uptab_settings', true ) !== $merged ) {
				return new WP_Error( 'uptab_settings_failed', '外观设置未保存，请重试', array( 'status' => 500, 'outcome' => 'failed' ) );
			}
		}

		return $merged;
	}

	/**
	 * 外观设置的默认值，取自 docs/外观记录.md 里的截图数值。
	 *
	 * 搜索框那几项的单位：圆角/高度/长度是 px；不透明度 0-100（整体 opacity）；
	 * 毛玻璃 0-100（前端按 /5 映射成 0-20px 的背景模糊）。
	 */
	public static function default_settings() {
		return array(
			'theme' => 'light', 'minimal' => false, 'wall_favorites' => '[]', 'wall_categories' => '{}',
            'search_history' => true, 'search_suggest' => false, 'search_translate' => false,
            'radius_smooth' => true,      // 更好的圆角（G2 连续）
			'icon_radius'   => 15,        // 图标圆角
			'icon_size'     => 81,        // 图标大小
			'icon_opacity'  => 100,       // 不透明度
			'gap_link'      => false,     // 行列联动调整
			'gap_row'       => 45,        // 行间距
			'gap_col'       => 45,        // 列间距
			'auto_wrap'     => true,      // 图标自动换行
			'layout_mode'   => 'compact', // 紧凑 / 自由
			'label_size'    => 14,        // 图标名称大小
			'label_hidden'  => false,     // 无字模式
			'spread_width'  => 81,        // 图标分布宽度
			'spread_unit'   => 'percent', // 比例 / 像素
			'search_gap'    => 2,         // 与搜索框间隔（0-20 档，一档 4px，默认 2 档＝8px）
			'search_engine' => 'bing',    // 当前使用的引擎 id，默认必应
			'search_engines' => '',       // 自定义搜索引擎，JSON 数组 [{id,name,url,color,enabled}]
			'search_disabled' => '[]',    // 被停用的内置引擎 id，JSON 数组
			'search_radius' => 20,        // 搜索框圆角，0-25
			'search_height' => 40,        // 搜索框高度，38-60
			'search_width'  => 687,       // 搜索框长度（宽度），400-1200
			'search_opacity' => 100,      // 搜索框不透明度，0-100
			'search_blur'   => 20,        // 搜索框毛玻璃强度，0-100
			'search_text'   => 'dark',    // 搜索框文字颜色：dark / light（玻璃已翻成白色毛玻璃，深字可读；前端两档都按深字渲染）
			'search_visible' => true,     // 显示搜索框
			'search_dark_follow' => true, // 搜索框跟随深色模式，关闭时保留浅色玻璃
			'clock_time'    => true,      // 时间显示
			'clock_lunar'   => true,      // 农历显示
			'clock_week'    => true,      // 星期显示
			'clock_date'    => true,      // 日期显示
			'clock_24h'     => true,      // 24 小时制
			'clock_second'  => true,      // 精确到秒
			'clock_font'    => 'default', // 时间字体：default / mono / serif / round / aileron / corben / frick / dseg（后四个是插件内置字体，见 frontend/src/fonts/）
			'clock_size'    => 64,        // 时间大小，24-160（px）
			'clock_color'   => '#1c1c1e', // 文字颜色（浅色主题下默认深字；旧默认 #ffffff 由前端兜底成深字）
			'hot_override'  => '{}',      // 热榜来源的个人覆盖：JSON 对象 {slug: 0|1}，只记用户显式改过的那几个；没记的按后台的「默认显示」算
			'page_cycle'    => true,      // 页面循环滚动：页签滚到底是否循环，默认开
			'menu_hidden'   => false,     // 隐藏侧边菜单（右侧竖排页签栏）
			'menu_pos'      => 'right',   // 页面菜单位置：left / right
			'add_button'    => true,      // 显示「新增图标」按钮（网格末尾那个 ＋）
			'open_new_tab'  => true,      // 始终新页面打开；关掉则在本页跳转
			'remember_scroll' => true,    // 刷新记住页面滚动位置与当前页签
			'wallpaper'     => '',        // 当前壁纸地址；空 = 默认渐变，local:<id> = 浏览器本地那张
			'wallpaper_dim' => 20,        // 壁纸上的白色提亮蒙版百分比，0-80（旧版语义是压暗，浅色主题下翻成了提亮）
			'wallpaper_bright' => 100,    // 壁纸亮度，0-100（%）
			'wallpaper_blur' => 0,        // 壁纸模糊，0-40（px）
			'wallpaper_dark_dim' => false, // 深色模式自动压暗（深色模式未上线，先存着）
			'wall_auto_switch' => 'never', // 自动随机切换：never / load / hour / day
			'wall_oneclick' => false,     // 一键换壁纸：开后桌面右键菜单多一项「换一张壁纸」
			'wall_hold_visible' => true,  // 标签页在前台时不自动切换

			/*
			 * 底栏（Dock）。数值单位是 px；dock_hide_below 是「屏宽小于它就不显示」的阈值，
			 * 下限 320（再窄就没有能跑的屏了），320 等于基本不隐藏。
			 * dock_pos 三档：center / left / right。
			 * dock_on_page 管书签页内那一根，dock_on_global 管其余页面的全站那一根。
			 */
			'dock_on_page'   => true,     // 书签页显示底栏
			'dock_home'      => true,     // 书签页底栏左上角显示「回站点首页」（全站那根不加）
			'dock_on_global' => true,     // 全站显示（书签页以外的页面）：默认开，不想看就在底栏右上角齿轮里关
			'dock_reserve'   => false,    // 默认不增高页面底部；用户可主动开启以避开悬浮底栏
			'dock_exclude'   => '',       // 不显示底栏的页面 ID，逗号分隔
			'dock_hide_below' => 768,     // 屏宽小于此值隐藏，320-1920
			'dock_size'      => 60,       // 图标大小，50-100
			'dock_gap'       => 15,       // 图标间距，4-28
			'dock_padding'   => 10,       // 底栏内边距，4-28
			'dock_radius'    => 22,       // 底栏圆角，0-40
			'dock_icon_radius' => 12,     // 图标圆角，0-26
			'dock_opacity'   => 68,       // 背景不透明度，0-100
			'dock_blur'      => 36,       // 毛玻璃强度，0-60
			'dock_tint'      => 'auto',   // 玻璃色调：auto（书签页白 / 全站暗）/ white / blue / dark
			'dock_glass'     => 'liquid', // 玻璃风格：liquid（带棱与光带）/ frost（普通毛玻璃）
			'dock_pos'       => 'center', // 位置：center / left / right
			'dock_bottom'    => 20,       // 距底边，4-120
		);
	}

	/**
	 * 游客首屏的底栏预设（5 条）。
	 *
	 * 这里是权威源：书签页通过 wp_localize_script 下发（前端 localSource 用它铺第一屏），
	 * 全站那段游客脚本也直接内联这一份。frontend/src/data/preset.js 里的 GUEST_DOCK
	 * 只是断网时的兜底副本 —— 改这里记得跟一份。
	 *
	 * icon 用共享库那套 favicon 模板拼成完整地址，前端拿来就能塞进 <img>，不用再算一遍。
	 */
	public static function guest_dock_preset() {
		$template = Uptab_Nav_Library::icon_template();

		$sites = array(
			array( 'title' => '百度', 'url' => 'https://www.baidu.com' ),
			array( 'title' => '知乎', 'url' => 'https://www.zhihu.com' ),
			array( 'title' => '哔哩哔哩', 'url' => 'https://www.bilibili.com' ),
			array( 'title' => 'GitHub', 'url' => 'https://github.com' ),
			array( 'title' => '掘金', 'url' => 'https://juejin.cn' ),
		);

		$out = array();

		foreach ( $sites as $index => $site ) {
			$out[] = array(
				'title'      => $site['title'],
				'url'        => $site['url'],
				'icon'       => str_replace( '%url%', rawurlencode( $site['url'] ), $template ),
				'sort_order' => $index,
			);
		}

		return $out;
	}

	/**
	 * 只认已知的键，多出来的丢掉，缺的补默认；类型按默认值的类型对齐。
	 *
	 * 类型对齐是防脏数据：库里存的、前端发来的都从这里过一道，
	 * 之后模板与前端拿到的就是同一套形状。
	 */
	public static function merge_settings( $saved ) {
		$out   = self::default_settings();
		$saved = (array) $saved;

		foreach ( $out as $key => $default ) {
			if ( ! array_key_exists( $key, $saved ) ) {
				continue;
			}

			$value = $saved[ $key ];

			if ( is_bool( $default ) ) {
				$out[ $key ] = (bool) $value;
			} elseif ( is_int( $default ) ) {
				$out[ $key ] = (int) $value;
			} elseif ( is_float( $default ) ) {
				$out[ $key ] = (float) $value;
			} else {
				// 字符串型（含 search_engines / search_disabled 这类 JSON 串）。
				// 传进来是数组就直接丢掉，免得 (string) 转换报 notice。
				$out[ $key ] = is_scalar( $value ) ? (string) $value : '';
			}
		}

		return $out;
	}
}
