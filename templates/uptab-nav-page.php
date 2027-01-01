<?php
/**
 * Template Name: uptab 书签导航页
 *
 * 由插件注入主题的页面模板列表，文件本体留在插件里，不复制进主题。
 *
 * 登录与未登录都挂应用：
 *   - 已登录 → 数据走 uptab/v1 接口，落在服务器上；
 *   - 未登录 → 游客模式，数据走浏览器本地（前端 data/localSource.js），
 *     写操作一个字节都不上传，清掉浏览器站点数据即归零。
 *
 * 所以这里不再拦一道「登录门」：未登录的人也能直接进来用，
 * 登录入口在应用内侧边菜单的末尾（见前端 pages/PageTabs.vue）。
 *
 * 这里不走 get_header() / get_footer()：界面是整屏自己的，套主题头尾会串版式。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/*
 * 这一页绝不能进任何缓存。
 *
 * 页面 HTML 里写着「你是不是游客」「登录用户名」「REST nonce」—— 一旦被缓存
 * （nginx 的 fastcgi_cache、CDN、整站缓存插件），登录用户会拿到游客版 HTML，
 * 前端据此走本地数据源，直接落进游客默认界面。那时清浏览器缓存、开无痕全都没用，
 * 因为那份缓存不在浏览器里。
 *
 * 三条一起发，是因为不同的缓存层认的不一样：
 *   - Cache-Control: no-store   标准头，CDN 与浏览器都认；
 *   - X-Accel-Expires: 0        nginx 专用，宝塔的 fastcgi_cache 会忽略
 *                               Cache-Control，但没忽略这个；
 *   - Pragma: no-cache          HTTP/1.0 的老客户端与中间层。
 */
if ( ! headers_sent() ) {
	nocache_headers();
	header( 'Cache-Control: no-store, no-cache, must-revalidate, max-age=0' );
	header( 'X-Accel-Expires: 0' );
	header( 'Pragma: no-cache' );
}

$uptab_logged_in = is_user_logged_in();
$uptab_redirect  = get_permalink();
$uptab_login_url = wp_login_url( $uptab_redirect );
$uptab_assets    = Uptab_Nav_Plugin::assets();
$uptab_wallpaper = array_intersect_key(
	$uptab_logged_in ? Uptab_Nav_Store::settings( get_current_user_id() ) : Uptab_Nav_Store::default_settings(),
	array_flip( array( 'wallpaper', 'wallpaper_dim', 'wallpaper_bright', 'wallpaper_blur', 'theme', 'minimal', 'search_dark_follow', 'wallpaper_dark_dim' ) )
);

if ( $uptab_assets['dev'] && '' !== $uptab_assets['origin'] ) {
	wp_enqueue_script( 'uptab-nav-vite-client', $uptab_assets['origin'] . '/@vite/client', array(), null, true );
}

foreach ( $uptab_assets['css'] as $uptab_i => $uptab_href ) {
	wp_enqueue_style( 'uptab-nav-' . $uptab_i, $uptab_href, array(), UPTAB_NAV_VERSION );
}

if ( '' !== $uptab_assets['js'] ) {
	wp_enqueue_script( 'uptab-nav', $uptab_assets['js'], array(), UPTAB_NAV_VERSION, true );

	wp_localize_script(
		'uptab-nav',
		'uptabConfig',
		array(
			// 游客态也照样注入：只读的那几条（网站仓库、热榜、壁纸图库）游客一样要用，
			'pluginUrl' => UPTAB_NAV_URL,
			// 前端按 guest 标记决定写操作走本地还是走接口。
			'siteKey' => esc_url_raw( home_url( '/' ) ),
			'routes'  => array(
				// 会话探测：HTML 可能被缓存成游客版，登录态只能运行时问
				'session'           => esc_url_raw( rest_url( 'uptab/v1/session' ) ),
				'bootstrap'         => esc_url_raw( rest_url( 'uptab/v1/bootstrap' ) ),
				'preset'            => esc_url_raw( rest_url( 'uptab/v1/preset' ) ),
				'pages'             => esc_url_raw( rest_url( 'uptab/v1/pages' ) ),
				'settings'          => esc_url_raw( rest_url( 'uptab/v1/settings' ) ),
				'libraryCategories' => esc_url_raw( rest_url( 'uptab/v1/library/categories' ) ),
				'librarySites'      => esc_url_raw( rest_url( 'uptab/v1/library/sites' ) ),
				'libraryFetch'      => esc_url_raw( rest_url( 'uptab/v1/library/fetch' ) ),
				'items'             => esc_url_raw( rest_url( 'uptab/v1/items' ) ),
				'itemsRestore'      => esc_url_raw( rest_url( 'uptab/v1/items/restore' ) ),
				'folders'           => esc_url_raw( rest_url( 'uptab/v1/folders' ) ),
				'widgets'           => esc_url_raw( rest_url( 'uptab/v1/widgets' ) ),
				'widgetStats'       => esc_url_raw( rest_url( 'uptab/v1/widgets/stats' ) ),
				'notes'             => esc_url_raw( rest_url( 'uptab/v1/notes' ) ),
				'wallpapers'        => esc_url_raw( rest_url( 'uptab/v1/wallpapers' ) ),
				'hotSources'        => esc_url_raw( rest_url( 'uptab/v1/hot/sources' ) ),
				'userlib'           => esc_url_raw( rest_url( 'uptab/v1/userlib' ) ),
				'dataExport'        => esc_url_raw( rest_url( 'uptab/v1/data/export' ) ),
				'dataImport'        => esc_url_raw( rest_url( 'uptab/v1/data/import' ) ),
				'media'             => esc_url_raw( rest_url( 'wp/v2/media' ) ),
			),
			'siteKey' => untrailingslashit( (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH ) ),
            'searchServices' => Uptab_Nav_Search_Services::config(),
            'nonce'   => wp_create_nonce( 'wp_rest' ),
			'home'    => esc_url_raw( home_url( '/' ) ),
			'logout'  => esc_url_raw( wp_logout_url( $uptab_redirect ) ),
			'login'   => esc_url_raw( $uptab_login_url ),
			// 注册入口与开关。「个人中心」拿它决定注册按钮能不能点。
			// 注意：localize 会把顶层标量转成字符串，前端一律当真值判断。
			'register'    => esc_url_raw( wp_registration_url() ),
			'canRegister' => (bool) get_option( 'users_can_register' ),
			'guest'   => ! $uptab_logged_in,
			/*
			 * 游客首屏的底栏预设。权威源在 Uptab_Nav_Store::guest_dock_preset()，
			 * 全站那段游客脚本也用这一份；前端 data/preset.js 里留的只是断网兜底。
			 */
			'guestDock' => Uptab_Nav_Store::guest_dock_preset(),
			'user'    => array(
				'id'   => $uptab_logged_in ? (int) get_current_user_id() : 0,
				'name' => $uptab_logged_in ? wp_get_current_user()->display_name : '',
			),
			'version' => UPTAB_NAV_VERSION,
		)
	);
}

?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title><?php echo esc_html( wp_get_document_title() ); ?></title>
<script>
// 先恢复当前壁纸，让图片加载与构建资源、会话和桌面数据请求同时进行。
window.uptabWallpaperConfig = <?php echo wp_json_encode( array( 'guest' => ! $uptab_logged_in, 'settings' => $uptab_wallpaper, 'builtin' => Uptab_Nav_Builtin_Wallpapers::urls(), 'mediaBase' => rest_url( 'uptab/v1/media' ), 'nonce' => $uptab_logged_in ? wp_create_nonce( 'wp_rest' ) : '' ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ); ?>;
<?php echo file_get_contents( UPTAB_NAV_DIR . 'assets/theme.js' );
 echo file_get_contents( UPTAB_NAV_DIR . 'assets/wallpaper.js' ); ?>
</script>
<?php wp_head(); ?>
<style>
	html,body{margin:0;padding:0;height:100%}
	/* 首屏兜底（构建 CSS 加载前防闪色）。配色必须与 styles.css 的浅色主题保持一致，
	 * 它输出在 wp_head() 之后、与构建 CSS 同特异性 —— 这里写了什么 body 的字色就是什么。 */
	body.uptab-shell{background:#f2f2f7;color:#1c1c1e;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","SF Pro Text","PingFang SC","Segoe UI","Microsoft YaHei",sans-serif;-webkit-font-smoothing:antialiased}

	/* 挂载点保持透明，首屏提示和桌面共用外面的背景层。 */
	/* 整屏应用高于主题在 wp_footer 注入的悬浮工具，仍低于 WordPress 管理工具栏。 */
	.uptab-app{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;color:#1c1c1e}
	.uptab-boot{text-align:center;font-size:14px}
	.uptab-boot p{margin:0 0 8px;color:rgba(60,60,67,.75)}
	.uptab-boot .uptab-mark{color:#0084ff;letter-spacing:.24em;text-transform:uppercase;font-size:12px}
	.uptab-boot-flag{color:#0084ff !important}
<?php echo file_get_contents( UPTAB_NAV_DIR . 'assets/wallpaper.css' ); ?>
</style>
</head>
<body <?php body_class( 'uptab-shell' ); ?>>
<div class="uptab-wallpaper" aria-hidden="true"><div class="uptab-wallpaper__image"></div></div>
<?php wp_body_open(); ?>

<div id="uptab-app" class="uptab-app">
	<div class="uptab-boot">
		<p class="uptab-mark">uptab</p>
		<p>正在载入…</p>
		<?php if ( '' === $uptab_assets['js'] ) : ?>
			<p class="uptab-boot-flag">前端产物还没构建：到 frontend/ 跑 npm install，再 npm run build。</p>
		<?php endif; ?>
	</div>
</div>

<?php wp_footer(); ?>
</body>
</html>
