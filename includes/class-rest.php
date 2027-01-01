<?php
/**
 * 接口。命名空间 uptab/v1。
 *
 * 每条路由都过 require_login，登录校验只在这一处，不在回调里各写一遍。
 * 数据范围靠 Store 的 user_id 条件，路由不收「查谁」这种参数。
 *
 * 阶段 1 只开读的两条，写接口随各自的阶段加。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_REST {

	const NS = 'uptab/v1';

	public static function register() {
		Uptab_Nav_Development_REST::register();
		add_filter( 'rest_post_dispatch', array( __CLASS__, 'session_headers' ), 10, 3 );
		add_filter( 'rest_pre_serve_request', array( __CLASS__, 'session_cors_headers' ), 20, 4 );
		/*
		 * 会话探测。前端启动时第一件事就问它：我现在到底是不是登录态。
		 *
		 * 为什么需要它：页面上那份 uptabConfig（guest / nonce）是 PHP 写进 HTML 的，
		 * 一旦页面被任何一层缓存（nginx 的 fastcgi_cache、CDN、整站缓存插件）留住，
		 * 登录用户就可能拿到一份「游客版」的 HTML —— 前端据此走本地数据源，
		 * 直接落进游客默认界面，清浏览器缓存、开无痕都没用，因为缓存不在浏览器。
		 *
		 * 所以登录态不能只信 HTML，必须在运行时问一次服务器。这个口子公开可访问
		 * （游客也要问），返回的只有「你是谁」和一枚新 nonce，不含任何书签数据。
		 *
		 * 路径带一段数字（/session/1729xxx）是刻意的：很多缓存层会忽略 query string，
		 * 但不会忽略路径 —— 换个数字就是换个缓存键，永远打不到旧副本上。
		 */
		register_rest_route(
			self::NS,
			'/session/(?P<stamp>[0-9]+)',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'session' ),
				'permission_callback' => array( __CLASS__, 'allow_session' ),
			)
		);

		register_rest_route(
			self::NS,
			'/session',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'session' ),
				'permission_callback' => array( __CLASS__, 'allow_session' ),
			)
		);

		register_rest_route(
			self::NS,
			'/bootstrap',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'bootstrap' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		register_rest_route(
			self::NS,
			'/pages',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'pages' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( __CLASS__, 'create_page' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
				),
			)
		);

		// 改名与删除。页签改排序单独一条，语义是「往哪边走」。
		register_rest_route(
			self::NS,
			'/pages/(?P<id>\d+)',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( __CLASS__, 'update_page' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
					'args'                => self::id_arg(),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( __CLASS__, 'delete_page' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
					'args'                => self::id_arg(),
				),
			)
		);

		register_rest_route(
			self::NS,
			'/pages/(?P<id>\d+)/move',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'move_page' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
				'args'                => self::id_arg(),
			)
		);

		register_rest_route(
			self::NS,
			'/settings',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'save_settings' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		// 网站仓库：分类与站点列表，都是只读主题数据。游客也能逛，所以公开（带限流）。
		register_rest_route(
			self::NS,
			'/library/categories',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'library_categories' ),
				'permission_callback' => array( __CLASS__, 'allow_public' ),
			)
		);

		register_rest_route(
			self::NS,
			'/library/sites',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'library_sites' ),
				'permission_callback' => array( __CLASS__, 'allow_public' ),
			)
		);

		// 自定义网站的「获取信息」。会去抓一次目标网址，防护写在 Fetch 里。
		register_rest_route(
			self::NS,
			'/library/fetch',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'library_fetch' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		// 自己的磁贴：加与删。
		register_rest_route(
			self::NS,
			'/items',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'create_item' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		// 自由布局：给一页铺一遍位。必须先于 /items/(?P<id>\d+) 注册。
		register_rest_route(
			self::NS,
			'/items/layout',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'layout_items' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		// 撤销：把删之前存下的整行恢复回来。
		register_rest_route(
			self::NS,
			'/items/restore',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'restore_items' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		// 改一枚（尺寸 / 编辑）与删一枚。
		register_rest_route(
			self::NS,
			'/items/(?P<id>\d+)',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'item_snapshot' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
					'args'                => self::id_arg(),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( __CLASS__, 'update_item' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
					'args'                => self::id_arg(),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( __CLASS__, 'delete_item' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
					'args'                => self::id_arg(),
				),
			)
		);

		// 拖拽的落库口：换页、换区域、进文件夹、排位置都在这一条上。
		register_rest_route(
			self::NS,
			'/items/(?P<id>\d+)/move',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'move_item' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'validate_callback' => function ( $value ) {
							return is_numeric( $value ) && (int) $value > 0;
						},
					),
				),
			)
		);

		// 自由布局：把一枚磁贴放到指定格，压到的往后挤。
		register_rest_route(
			self::NS,
			'/items/(?P<id>\d+)/place',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'place_item' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'validate_callback' => function ( $value ) {
							return is_numeric( $value ) && (int) $value > 0;
						},
					),
				),
			)
		);

		// 两个书签重合，建文件夹。
		register_rest_route(
			self::NS,
			'/folders',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'create_folder' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		// 解散文件夹。右键菜单在阶段 5，接口先备好。
		register_rest_route(
			self::NS,
			'/folders/(?P<id>\d+)/dissolve',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'dissolve_folder' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'validate_callback' => function ( $value ) {
							return is_numeric( $value ) && (int) $value > 0;
						},
					),
				),
			)
		);
		// 组件数据。只有需要外部数据的组件被登记（见 includes/widgets/），
		// 其余类型回一句 ok=false，不当成接口错误。stats 是「已添加人数」。
		// 这两条也是只读的公共数据，游客的热榜磁贴要它们，所以公开。
		register_rest_route(
			self::NS,
			'/widgets/stats',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'widget_stats' ),
				'permission_callback' => array( __CLASS__, 'allow_public' ),
			)
		);

		register_rest_route(
			self::NS,
			'/widgets/(?P<type>[a-z0-9_]+)',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'widget_data' ),
				'permission_callback' => array( __CLASS__, 'allow_public' ),
			)
		);

		// 笔记：正文存在自己的表里，挂在磁贴上；磁贴只做入口。
		register_rest_route(
			self::NS,
			'/notes',
			array(
				array(
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => array( __CLASS__, 'notes' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
				),
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( __CLASS__, 'create_note' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
				),
			)
		);

		register_rest_route(
			self::NS,
			'/notes/(?P<id>\d+)',
			array(
				array(
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => array( __CLASS__, 'update_note' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
					'args'                => self::id_arg(),
				),
				array(
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => array( __CLASS__, 'delete_note' ),
					'permission_callback' => array( __CLASS__, 'require_login' ),
					'args'                => self::id_arg(),
				),
			)
		);

		// 壁纸图库：管理员在后台放进去的，这里只读已启用的。游客也要挑壁纸，所以公开。
		register_rest_route(
			self::NS,
			'/wallpapers',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'wallpapers' ),
				'permission_callback' => array( __CLASS__, 'allow_public' ),
			)
		);

		// 热榜来源：同样只读管理员启用了的。地址不下发，前端只需要 slug 和显示名。
		register_rest_route(
			self::NS,
			'/hot/sources',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'hot_sources' ),
				'permission_callback' => array( __CLASS__, 'allow_public' ),
			)
		);

		// 私有书签库：每用户一份，只写自己的，没有浏览入口。


		// 导出与覆盖式导入。
		register_rest_route(
			self::NS,
			'/data/export',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'export_data' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		register_rest_route(
			self::NS,
			'/data/import',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => array( __CLASS__, 'import_data' ),
				'permission_callback' => array( __CLASS__, 'require_login' ),
			)
		);

		// 游客模式的默认值：设置项默认 + 各种上限 + favicon 模板。
		// 都不含用户数据，所以公开。
		register_rest_route(
			self::NS,
			'/preset',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => array( __CLASS__, 'preset' ),
				'permission_callback' => array( __CLASS__, 'allow_public' ),
			)
		);
	}

	/**
	 * 未登录一律 401，且不透露站点里有什么。
	 */
	public static function require_login() {
		if ( ! is_user_logged_in() ) {
			return new WP_Error( 'uptab_need_login', '请先登录', array( 'status' => 401 ) );
		}

		return true;
	}

	/** 精确比较协议、主机和端口；不把同站子域当作同源。 */
	private static function url_origin( $url ) {
		$parts = wp_parse_url( $url );
		if ( ! is_array( $parts ) || empty( $parts['scheme'] ) || empty( $parts['host'] ) || isset( $parts['user'] ) || isset( $parts['pass'] ) ) {
			return '';
		}
		$scheme = strtolower( $parts['scheme'] );
		if ( ! in_array( $scheme, array( 'http', 'https' ), true ) ) {
			return '';
		}
		$port = isset( $parts['port'] ) ? (int) $parts['port'] : ( 'https' === $scheme ? 443 : 80 );
		$default_port = 'https' === $scheme ? 443 : 80;
		return $scheme . '://' . strtolower( $parts['host'] ) . ( $port === $default_port ? '' : ':' . $port );
	}

	/** 会话接口可用登录 cookie 换 nonce，因此必须在验签前检查请求来源。 */
	public static function allow_session( $request ) {
		$trusted = array_map( array( __CLASS__, 'url_origin' ), (array) apply_filters(
			'uptab_nav_session_origins', array( home_url(), site_url() )
		) );
		$trusted = array_filter( $trusted );
		$origin  = $request->get_header( 'origin' );
		$allowed = false;
		if ( null !== $origin && '' !== $origin ) {
			$allowed = preg_match( '~^https?://(?:\[[a-f0-9:]+\]|[a-z0-9.-]+)(?::[0-9]{1,5})?$~i', $origin )
				&& in_array( self::url_origin( $origin ), $trusted, true );
		} else {
			// 正常同源 GET 常常没有 Origin；老浏览器也可能不发送 Fetch Metadata。
			$site    = $request->get_header( 'sec-fetch-site' );
			$referer = $request->get_header( 'referer' );
			$allowed = ! in_array( $site, array( 'same-site', 'cross-site' ), true )
				&& ( ! $referer || in_array( self::url_origin( $referer ), $trusted, true ) );
		}
		return $allowed ? true : new WP_Error( 'uptab_untrusted_origin', '此来源不能读取登录会话', array( 'status' => 403 ) );
	}

	private static function is_session_request( $request ) {
		return (bool) preg_match( '~^/uptab/v1/session(?:/[0-9]+)?/?$~', $request->get_route() );
	}

	/** 错误响应也不能被缓存。 */
	public static function session_headers( $response, $server, $request ) {
		if ( self::is_session_request( $request ) ) {
			$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0' );
			$response->header( 'Pragma', 'no-cache' );
			$response->header( 'X-Accel-Expires', '0' );
			$response->header( 'Vary', 'Origin, Cookie, Sec-Fetch-Site' );
		}
		return $response;
	}

	/** WP 默认反射任意 Origin 并允许凭据；只收紧这两条敏感路由。 */
	public static function session_cors_headers( $served, $response, $request, $server ) {
		if ( self::is_session_request( $request ) && true !== self::allow_session( $request ) && ! headers_sent() ) {
			header_remove( 'Access-Control-Allow-Origin' );
			header_remove( 'Access-Control-Allow-Credentials' );
			header_remove( 'X-WP-Nonce' );
		}
		return $served;
	}

	/**
	 * 公开只读接口的通行证。
	 *
	 * 未登录也能读的那几条（网站仓库、热榜来源、壁纸图库、组件数据、preset），
	 * 用的是这个回调。放开之后这些口子就是无门槛入口了，所以顺手加一道
	 * 按 IP 的轻量限流挡住脚本刷；已登录用户不受限，行为与以前完全一致。
	 */
	public static function allow_public() {
		if ( is_user_logged_in() ) {
			return true;
		}

		if ( self::rate_limited( 'public', 60, 60 ) ) {
			return new WP_Error( 'uptab_rate_limited', '请求太频繁了，歇一会儿再试', array( 'status' => 429 ) );
		}

		return true;
	}

	/**
	 * 按 IP 计数：$window 秒内超过 $limit 次算超。
	 *
	 * 走 transient，过期自然清零，不落库、不留痕。IP 取不到时（极少数环境）
	 * 直接放行 —— 宁可少一道保险，也不要把正常访客挡在外面。
	 */
	private static function rate_limited( $bucket, $limit, $window ) {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ) ) : '';

		if ( '' === $ip ) {
			return false;
		}

		$key = 'uptab_rl_' . $bucket . '_' . md5( $ip );
		$now = time();
		$entry = get_transient( $key );
		if ( ! is_array( $entry ) || empty( $entry['reset'] ) || (int) $entry['reset'] <= $now ) {
			$entry = array( 'count' => 0, 'reset' => $now + $window );
		}
		$count = (int) $entry['count'];

		if ( $count >= $limit ) {
			return true;
		}

		$entry['count'] = $count + 1;
		set_transient( $key, $entry, max( 1, (int) $entry['reset'] - $now ) );

		return false;
	}

	/**
	 * 游客模式的默认值：设置的默认项与各种上限。
	 *
	 * 不含任何用户数据，所以能公开。前端游客态拿它当默认设置的权威源，
	 * 拿不到（断网、接口没上线）时用自己的副本兜底，见 frontend/src/data/preset.js。
	 *
	 * favicon_api 一并给出：游客的图标地址得前端自己拼，需要知道用哪个接口模板。
	 */
	public static function preset() {
		return rest_ensure_response(
			array(
				'defaults'    => Uptab_Nav_Store::default_settings(),
				'limits'      => Uptab_Nav_Store::limits(),
				'favicon_api' => Uptab_Nav_Library::icon_template(),
			)
		);
	}

	/**
	 * 会话探测。返回此刻真实的登录态与一枚新 nonce，不含任何书签数据。
	 *
	 * 三件必须做的事：
	 *   1. nocache_headers() —— 这份响应的价值全在「新鲜」，被缓存就等于撒谎；
	 *   2. 公开可访问 —— 游客也要问，只是答案里 user_id 为 0；
	 *   3. 顺便刷新 nonce —— HTML 被缓存时里面的 nonce 往往已经过期（WP 默认 12-24 小时），
	 *      前端拿到新的一枚，后面的写操作才不会 403。
	 */
	public static function session() {
		if ( ! headers_sent() ) {
			nocache_headers();

			// nginx 的 fastcgi_cache 在宝塔默认配置里会忽略 Cache-Control，
			// 但认这个头 —— 少了它，会话探测本身就会被缓存成旧答案。
			header( 'X-Accel-Expires: 0' );
		}

		/*
		 * 这一段的理由，是整个修复里最关键的一处：
		 *
		 * WordPress 的 REST 接口在「带 cookie 不带 nonce」时会主动把当前用户清成 0
		 * （rest_cookie_check_errors，防 CSRF）。而会话探测要解决的正是
		 * 「nonce 可能已经过期」这件事 —— 页面被缓存时，HTML 里那枚 nonce
		 * 往往是十几小时前生成的。于是会出现最讽刺的结果：
		 * 探测接口把登录用户判成游客，前端据此走本地数据源，直接进游客默认界面。
		 *
		 * 所以这里绕开 REST 那道校验，直接用 WP 自己的 cookie 验签函数确认身份。
		 * 它校验签名与过期时间。nonce 能授权后续写请求，所以 allow_session()
		 * 必须先限制来源，不能仅因为这里是 GET 就对跨域放行。
		 */
		if ( ! is_user_logged_in() && ! empty( $_COOKIE[ LOGGED_IN_COOKIE ] ) ) {
			$cookie_user = wp_validate_auth_cookie( (string) $_COOKIE[ LOGGED_IN_COOKIE ], 'logged_in' );

			if ( $cookie_user ) {
				wp_set_current_user( (int) $cookie_user );
			}
		}

		$user_id = get_current_user_id();
		$user    = wp_get_current_user();
		$name    = '';

		if ( $user_id ) {
			$name = $user->display_name ? $user->display_name : $user->user_login;
		}

		return rest_ensure_response(
			array(
				'user_id' => (int) $user_id,
				'guest'   => ! $user_id,
				'name'    => $name,
				'nonce'   => $user_id ? wp_create_nonce( 'wp_rest' ) : '',
			)
		);
	}

	public static function bootstrap() {
		$user_id = get_current_user_id();
		$pages   = Uptab_Nav_Store::pages( $user_id );

		// 老用户第一次打开，先把默认页备好，前端拿到的就不是空数组。
		if ( ! $pages ) {
			Uptab_Nav_Store::ensure_default_page( $user_id );
			$pages = Uptab_Nav_Store::pages( $user_id );
		}

		$user  = wp_get_current_user();
		$items = Uptab_Nav_Store::items( $user_id );

		// grid 与 dock 只差一个 zone，这里拆开给前端，省得它在墙上再筛一遍。
		$grid = array();
		$dock = array();

		foreach ( $items as $item ) {
			if ( 'dock' === $item['zone'] ) {
				$dock[] = $item;
			} else {
				$grid[] = $item;
			}
		}

		return rest_ensure_response(
			array(
				'user'     => array(
					'id'   => $user_id,
					'name' => $user->display_name ? $user->display_name : $user->user_login,
				),
				'pages'    => $pages,
				'settings' => Uptab_Nav_Store::settings( $user_id ),
				'defaults' => Uptab_Nav_Store::default_settings(),
				'limits'   => Uptab_Nav_Store::limits(),
				'items'    => $grid,
				'dock'     => $dock,
				'library'  => array(
					'available' => Uptab_Nav_Library::available(),
				),
				'revision' => Uptab_Nav_Operations::revision( $user_id ),
				'version'  => UPTAB_NAV_VERSION,
			)
		);
	}

	public static function pages() {
		return rest_ensure_response( Uptab_Nav_Store::pages( get_current_user_id() ) );
	}

	/**
	 * 新建页签。
	 */
	public static function create_page( $request ) {
		$params = self::params( $request );
		$res    = Uptab_Nav_Store::create_page(
			get_current_user_id(),
			isset( $params['title'] ) ? $params['title'] : '',
			isset( $params['icon'] ) ? $params['icon'] : ''
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 改页签名。
	 */
	public static function update_page( $request ) {
		$params = self::params( $request );
		$res    = Uptab_Nav_Store::update_page(
			get_current_user_id(),
			(int) $request->get_param( 'id' ),
			isset( $params['title'] ) ? $params['title'] : '',
			array_key_exists( 'icon', $params ) ? $params['icon'] : null
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 删页签。
	 */
	public static function delete_page( $request ) {
		$res = Uptab_Nav_Store::delete_page( get_current_user_id(), (int) $request->get_param( 'id' ) );

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 页签上移 / 下移。
	 */
	public static function move_page( $request ) {
		$params = self::params( $request );
		$res    = Uptab_Nav_Store::move_page(
			get_current_user_id(),
			(int) $request->get_param( 'id' ),
			isset( $params['dir'] ) ? (string) $params['dir'] : 'up'
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 保存外观设置。前端可以整份发，也可以只发变动的那几项。
	 */
	public static function save_settings( $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = (array) $request->get_params();
		}

		$settings = Uptab_Nav_Store::save_settings( get_current_user_id(), $params );
		if ( is_wp_error( $settings ) ) return $settings;
		return rest_ensure_response( array( 'settings' => $settings ) );
	}

	/**
	 * 网站仓库顶部的分类。分类名来自主题的 favorites，插件不写死任何一个。
	 */
	public static function library_categories() {
		return rest_ensure_response(
			array(
				'available'  => Uptab_Nav_Library::available(),
				'categories' => Uptab_Nav_Library::categories(),
				'version'    => Uptab_Nav_Library::version(),
			)
		);
	}

	/**
	 * 网站仓库的列表。term=0 表示「全部」，search 搜的是标题。
	 */
	public static function library_sites( $request ) {
		return rest_ensure_response(
			Uptab_Nav_Library::sites(
				array(
					'term'     => (int) $request->get_param( 'term' ),
					'search'   => (string) $request->get_param( 'search' ),
					'page'     => (int) $request->get_param( 'page' ),
					'per_page' => (int) $request->get_param( 'per_page' ),
				)
			)
		);
	}

	/**
	 * 「获取信息」。抓不到不算接口错误，返回 ok=false 让表单提示手填，
	 * 不然前端会把它当成请求失败弹一堆红字。
	 */
	public static function library_fetch( $request ) {
		$params = self::params( $request );
		$result = Uptab_Nav_Fetch::info( isset( $params['url'] ) ? $params['url'] : '' );

		if ( is_wp_error( $result ) ) {
			return rest_ensure_response(
				array(
					'ok'      => false,
					'message' => $result->get_error_message(),
				)
			);
		}

		return rest_ensure_response( array( 'ok' => true ) + $result );
	}

	/**
	 * 加一枚磁贴。共享库来的只存 site_id，自定义的存用户自己填的内容。
	 */
	public static function create_item( $request ) {
		$item = Uptab_Nav_Store::add_item( get_current_user_id(), self::params( $request ) );

		if ( is_wp_error( $item ) ) {
			return $item;
		}

		return rest_ensure_response( array( 'item' => $item ) );
	}

	/** 删除前读取完整快照；响应丢失时前端仍有可撤销的正文。 */
	public static function item_snapshot( $request ) {
		$result = Uptab_Nav_Store::item_snapshot( get_current_user_id(), (int) $request->get_param( 'id' ) );
		if ( is_wp_error( $result ) ) {
			return $result;
		}
		$response = rest_ensure_response( $result );
		$response->header( 'Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0' );
		$response->header( 'X-Accel-Expires', '0' );
		return $response;
	}

	/**
	 * 删一枚磁贴。返回删掉的全部 id（文件夹会连里面的一起删），阶段 5 的撤销要用。
	 */
	public static function delete_item( $request ) {
		$res = Uptab_Nav_Store::delete_item( get_current_user_id(), (int) $request->get_param( 'id' ) );

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 改一枚磁贴：尺寸，以及自定义项的标题 / 网址 / 图标 / 外观。
	 */
	public static function update_item( $request ) {
		$res = Uptab_Nav_Store::update_item(
			get_current_user_id(),
			(int) $request->get_param( 'id' ),
			self::params( $request )
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 撤销删除：把整行恢复回来。
	 */
	public static function restore_items( $request ) {
		$params = self::params( $request );
		$rows   = isset( $params['items'] ) ? $params['items'] : array();

		$notes = isset( $params['notes'] ) ? $params['notes'] : array();
		$request_id = isset( $params['request_id'] ) ? $params['request_id'] : '';
		$res = Uptab_Nav_Store::restore_items( get_current_user_id(), $rows, $notes, $request_id );

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 移动一枚磁贴。请求体里给的是「目标」，不是最终坐标。
	 */
	public static function move_item( $request ) {
		$res = Uptab_Nav_Store::move_item(
			get_current_user_id(),
			(int) $request->get_param( 'id' ),
			self::params( $request )
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 自由布局：给一页铺一遍位。body { page_id, cols }。
	 */
	public static function layout_items( $request ) {
		$params = self::params( $request );

		$res = Uptab_Nav_Store::layout_page(
			get_current_user_id(),
			isset( $params['page_id'] ) ? (int) $params['page_id'] : 0,
			isset( $params['cols'] ) ? (int) $params['cols'] : 1
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 自由布局：把一枚磁贴放到指定格。body { x, y, cols }。
	 */
	public static function place_item( $request ) {
		$params = self::params( $request );

		$res = Uptab_Nav_Store::place_item(
			get_current_user_id(),
			(int) $request->get_param( 'id' ),
			isset( $params['x'] ) ? (int) $params['x'] : 0,
			isset( $params['y'] ) ? (int) $params['y'] : 0,
			isset( $params['cols'] ) ? (int) $params['cols'] : 1
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 两个书签重合，建文件夹。
	 */
	public static function create_folder( $request ) {
		$params = self::params( $request );

		$res = Uptab_Nav_Store::create_folder(
			get_current_user_id(),
			isset( $params['a_id'] ) ? (int) $params['a_id'] : 0,
			isset( $params['b_id'] ) ? (int) $params['b_id'] : 0
		);

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 解散文件夹。
	 */
	public static function dissolve_folder( $request ) {
		$res = Uptab_Nav_Store::dissolve_folder( get_current_user_id(), (int) $request->get_param( 'id' ) );

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 组件「已添加人数」。按组件类型数一遍，市场卡片上显示。
	 */
	public static function widget_stats() {
		return rest_ensure_response( array( 'counts' => Uptab_Nav_Widgets::counts() ) );
	}

	/**
	 * 取组件数据（目前只有热榜要往外拿）。
	 *
	 * 拉不到不算接口错误：回 ok=false 与一句说明，前端显示失败态，
	 * 而不是弹一排红字。没登记的组件类型同样回 ok=false。
	 */
	public static function widget_data( $request ) {
		$type   = strtolower( (string) $request->get_param( 'type' ) );
		$params = (array) $request->get_params();
		$result = Uptab_Nav_Widgets::data( $type, $params );

		if ( null === $result ) {
			return rest_ensure_response(
				array(
					'ok'      => false,
					'message' => '这个组件不需要外部数据',
				)
			);
		}

		if ( is_wp_error( $result ) ) {
			return rest_ensure_response(
				array(
					'ok'      => false,
					'message' => $result->get_error_message(),
				)
			);
		}

		return rest_ensure_response( $result );
	}

	/**
	 * 一张磁贴上的笔记。item_id 不是自己的，就返回空数组。
	 */
	public static function notes( $request ) {
		return rest_ensure_response(
			array(
				'notes' => Uptab_Nav_Store::notes(
					get_current_user_id(),
					(int) $request->get_param( 'item_id' )
				),
			)
		);
	}

	/**
	 * 新建一条笔记 / 待办。
	 */
	public static function create_note( $request ) {
		$note = Uptab_Nav_Store::add_note( get_current_user_id(), self::params( $request ) );

		if ( is_wp_error( $note ) ) {
			return $note;
		}

		return rest_ensure_response( array( 'note' => $note ) );
	}

	/**
	 * 改一条笔记：标题、正文、类型、勾选。
	 */
	public static function update_note( $request ) {
		$note = Uptab_Nav_Store::update_note(
			get_current_user_id(),
			(int) $request->get_param( 'id' ),
			self::params( $request )
		);

		if ( is_wp_error( $note ) ) {
			return $note;
		}

		return rest_ensure_response( array( 'note' => $note ) );
	}

	/**
	 * 删一条笔记。
	 */
	public static function delete_note( $request ) {
		$res = Uptab_Nav_Store::delete_note( get_current_user_id(), (int) $request->get_param( 'id' ) );

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 壁纸图库列表。管理员后台放进来、且处于启用状态的。
	 */
	public static function wallpapers() {
		return rest_ensure_response(
			array( 'wallpapers' => array_merge( Uptab_Nav_Builtin_Wallpapers::items(), Uptab_Nav_Store::wallpapers( true ) ), 'sources' => array( 'builtin', 'site' ), 'catalog_schema' => 1 )
		);
	}

	/**
	 * 热榜来源列表。只给前端看的那几项：slug / 显示名 / 解析方式 / 是否默认显示。
	 *
	 * 接口地址不下发 —— 前端不需要，取数是后端做的，少一个能被人随手改成探测器的入口。
	 */
	public static function hot_sources() {
		$out = array();

		foreach ( Uptab_Nav_Store::hot_sources( true ) as $one ) {
			$out[] = array(
				'slug'       => $one['slug'],
				'title'      => $one['title'],
				'kind'       => $one['kind'],
				'note'       => $one['note'],
				'default_on' => ! empty( $one['default_on'] ),
			);
		}

		return rest_ensure_response( array( 'sources' => $out ) );
	}

	/**
	 * 把一枚书签存进自己的私有书签库。没有浏览入口，只写不读。
	 */
	public static function add_userlib( $request ) {
		$item = Uptab_Nav_Store::add_userlib( get_current_user_id(), self::params( $request ) );

		if ( is_wp_error( $item ) ) {
			return $item;
		}

		return rest_ensure_response( array( 'item' => $item ) );
	}

	/**
	 * 导出自己的页、磁贴、笔记。
	 */
	public static function export_data() {
		return rest_ensure_response( Uptab_Nav_Store::export_data( get_current_user_id() ) );
	}

	/**
	 * 覆盖式导入。请求体给 { data: 文件内容 }，也兼容直接发文件内容。
	 */
	public static function import_data( $request ) {
		$params = self::params( $request );
		$data   = ( isset( $params['data'] ) && is_array( $params['data'] ) ) ? $params['data'] : $params;

		$res = Uptab_Nav_Store::import_data( get_current_user_id(), $data );

		if ( is_wp_error( $res ) ) {
			return $res;
		}

		return rest_ensure_response( $res );
	}

	/**
	 * 路由里 id 的统一校验。多方法挂同一条路由时复用。
	 */
	private static function id_arg() {
		return array(
			'id' => array(
				'required'          => true,
				'validate_callback' => function ( $value ) {
					return is_numeric( $value ) && (int) $value > 0;
				},
			),
		);
	}

	/**
	 * 请求参数。前端统一发 JSON，这里兼容表单式提交。
	 */
	private static function params( $request ) {
		$params = $request->get_json_params();

		return is_array( $params ) ? $params : (array) $request->get_params();
	}
}
