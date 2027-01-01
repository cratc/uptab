<?php
/**
 * 启动。
 *
 * 这里只挂钩子，不写业务。页面模板的注册与定位也在这，
 * 因为模板文件必须留在插件里，不能复制进主题目录。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Plugin {

	const TEMPLATE_SLUG = 'uptab-nav-page';

	private static $instance = null;

	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}

		return self::$instance;
	}

	private function __construct() {
		Uptab_Nav_Library::init();
		Uptab_Nav_Library_Bridge::init();
		add_action( 'init', array( $this, 'init' ) );
		add_action( 'rest_api_init', array( 'Uptab_Nav_REST', 'register' ) );
		add_filter( 'theme_page_templates', array( $this, 'page_templates' ) );
		add_filter( 'template_include', array( $this, 'template_include' ) );
		add_filter( 'script_loader_tag', array( $this, 'module_tag' ), 10, 2 );

		/*
		 * 全站底栏。前台每个页面都会问它一句「今天要不要出」，
		 * 判断在类里，没开「全站显示」时它不做任何输出。
		 */
		Uptab_Nav_Dock::init();

		// 后台只有壁纸图库一个菜单页，前台不需要它。
		if ( is_admin() ) {
			Uptab_Nav_Admin::init();
		}
	}

	public function init() {
		Uptab_Nav_Install::maybe_upgrade();
	}

	/**
	 * 把「uptab 书签导航页」加进页面属性的模板下拉。
	 */
	public function page_templates( $templates ) {
		$templates[ self::TEMPLATE_SLUG ] = 'uptab 书签导航页';

		return $templates;
	}

	/**
	 * 选中这个模板的页面，用插件里的文件渲染。
	 */
	public function template_include( $template ) {
		if ( ! is_page() ) {
			return $template;
		}

		$page_id = get_queried_object_id();
		if ( ! $page_id || self::TEMPLATE_SLUG !== get_page_template_slug( $page_id ) ) {
			return $template;
		}

		$file = UPTAB_NAV_DIR . 'templates/uptab-nav-page.php';

		return file_exists( $file ) ? $file : $template;
	}

	/**
	 * Vite 产物是 ES module，普通 <script> 加载不了。
	 */
	public function module_tag( $tag, $handle ) {
		if ( in_array( $handle, array( 'uptab-nav', 'uptab-nav-vite-client' ), true ) ) {
			$tag = preg_replace( '/^<script /', '<script type="module" ', $tag, 1 );
		}

		return $tag;
	}

	/**
	 * 前端产物。
	 *
	 * 正式：读 assets/dist 里的 manifest。
	 * 开发：apply_filters( 'uptab_nav_vite_dev', true ) 打开，改走 Vite dev server。
	 */
	public static function assets() {
		if ( self::vite_dev() ) {
			$origin = self::vite_origin();

			return array(
				'dev'    => true,
				'origin' => $origin,
				'js'     => $origin . '/src/main.js',
				'css'    => array(),
			);
		}

		$manifest = self::manifest();
		$entry    = null;

		foreach ( array( 'src/main.js', 'main.js' ) as $key ) {
			if ( isset( $manifest[ $key ] ) ) {
				$entry = $manifest[ $key ];
				break;
			}
		}

		if ( ! is_array( $entry ) || empty( $entry['file'] ) ) {
			return array( 'dev' => false, 'origin' => '', 'js' => '', 'css' => array() );
		}

		$css = array();
		foreach ( (array) ( isset( $entry['css'] ) ? $entry['css'] : array() ) as $file ) {
			$css[] = UPTAB_NAV_URL . 'assets/dist/' . ltrim( (string) $file, '/' );
		}

		return array(
			'dev'    => false,
			'origin' => '',
			'js'     => UPTAB_NAV_URL . 'assets/dist/' . ltrim( (string) $entry['file'], '/' ),
			'css'    => $css,
		);
	}

	public static function vite_dev() {
		return (bool) apply_filters( 'uptab_nav_vite_dev', false );
	}

	public static function vite_origin() {
		return untrailingslashit( (string) apply_filters( 'uptab_nav_vite_origin', 'http://localhost:5173' ) );
	}

	/**
	 * 产物清单。两个位置都找，按下面的顺序，选中「文件真的在」的那一份。
	 *
	 *   1. assets/dist/manifest.json        —— 构建后复制的普通文件，FTP 一定传得上去；
	 *   2. assets/dist/.vite/manifest.json  —— Vite 自己写的，点开头目录常被 FTP / 解压工具跳过。
	 *
	 * 顺序不能反。以前是先读 .vite 那份，结果服务器上残留一份旧清单时，
	 * 它指向的 main-旧hash.js 已经被 emptyOutDir 清掉了，浏览器一片 404、页面停在「正在载入」。
	 * 所以除了倒序，还要验一下入口文件是否真的存在：旧清单直接跳过，换下一份。
	 */
	private static function manifest() {
		static $manifest = null;

		if ( null !== $manifest ) {
			return $manifest;
		}

		$manifest = array();

		foreach ( array( 'assets/dist/manifest.json', 'assets/dist/.vite/manifest.json' ) as $relative ) {
			$file = UPTAB_NAV_DIR . $relative;
			if ( ! file_exists( $file ) ) {
				continue;
			}

			$decoded = json_decode( (string) file_get_contents( $file ), true );
			if ( ! is_array( $decoded ) ) {
				continue;
			}

			$manifest = $decoded;

			if ( self::manifest_entry_exists( $decoded ) ) {
				break;
			}
		}

		return $manifest;
	}

	/**
	 * 清单里指的入口 js 是否真的落在磁盘上。
	 */
	private static function manifest_entry_exists( $manifest ) {
		foreach ( array( 'src/main.js', 'main.js' ) as $key ) {
			if ( empty( $manifest[ $key ]['file'] ) ) {
				continue;
			}

			$path = UPTAB_NAV_DIR . 'assets/dist/' . ltrim( (string) $manifest[ $key ]['file'], '/' );

			return file_exists( $path );
		}

		return false;
	}
}
