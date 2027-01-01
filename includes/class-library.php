<?php
/**
 * 共享库读取层。只读 OneNav 的 sites 文章与 favorites 分类。
 *
 * 主题数据始终只读；插件仅维护自己的短期缓存及仓库版本。
 *
 * 分类不写死：换一个站，分类名跟着那个站变。
 * 仓库列表反映主站内容；加入桌面时复制为个人书签，之后不覆盖用户的修改。
 * site_id 保留来源，lookup 用于显式检查来源及兼容旧书签。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Library {

	const POST_TYPE = 'sites';
	const TAXONOMY  = 'favorites';

	const META_LINK = '_sites_link';
	const META_DESC = '_sites_sescribe';
	const META_ICON = '_thumbnail';

	const CACHE_KEY = 'uptab_nav_library_cats';
	const CACHE_TTL = 300;
	const VERSION_KEY = 'uptab_nav_library_version';
	const LIST_CACHE_TTL = 60;
	const LIST_CACHE_SLOTS = 64;
	private static $initialized = false;

	/** 主站变化立即换版本；缓存槽固定，旧版本不会累积 transient。 */
	public static function init() {
		if ( self::$initialized ) return;
		self::$initialized = true;
		add_action( 'save_post_' . self::POST_TYPE, array( __CLASS__, 'invalidate' ) );
		add_action( 'save_post_attachment', array( __CLASS__, 'attachment_changed' ) );
		add_action( 'deleted_post', array( __CLASS__, 'post_deleted' ), 10, 2 );
		foreach ( array( 'added_post_meta', 'updated_post_meta', 'deleted_post_meta' ) as $hook ) {
			add_action( $hook, array( __CLASS__, 'meta_changed' ), 10, 4 );
		}
		add_action( 'set_object_terms', array( __CLASS__, 'terms_changed' ), 10, 6 );
		add_action( 'deleted_term_relationships', array( __CLASS__, 'relationships_deleted' ), 10, 3 );
		foreach ( array( 'created_', 'edited_', 'delete_' ) as $hook ) {
			add_action( $hook . self::TAXONOMY, array( __CLASS__, 'invalidate' ) );
		}
		add_action( 'updated_option', array( __CLASS__, 'option_updated' ), 10, 3 );
		add_action( 'added_option', array( __CLASS__, 'option_added' ), 10, 2 );
		add_action( 'delete_option', array( __CLASS__, 'option_deleting' ) );
		add_action( 'switch_theme', array( __CLASS__, 'invalidate' ) );
	}

	public static function version() {
		return (string) get_option( self::VERSION_KEY, '1' ) . ':' . substr( md5( self::favicon_template() ), 0, 12 );
	}

	public static function invalidate() {
		update_option( self::VERSION_KEY, sprintf( '%.6f', microtime( true ) ) . '-' . wp_rand(), false );
		delete_transient( self::CACHE_KEY );
	}

	public static function post_deleted( $post_id, $post = null ) {
		if ( $post && self::POST_TYPE === $post->post_type ) self::invalidate();
		elseif ( $post && 'attachment' === $post->post_type ) self::attachment_changed( $post_id );
	}

	public static function meta_changed( $meta_id, $post_id, $key, $value ) {
		$type = get_post_type( $post_id );
		if ( self::POST_TYPE === $type && in_array( $key, array( self::META_LINK, self::META_DESC, self::META_ICON, '_thumbnail_id' ), true ) ) self::invalidate();
		elseif ( 'attachment' === $type && in_array( $key, array( '_wp_attachment_metadata', '_wp_attached_file' ), true ) ) self::attachment_changed( $post_id );
	}

	/** 仅附件被仓库图标引用时失效，普通壁纸上传不扰动仓库缓存。 */
	public static function attachment_changed( $attachment_id ) {
		global $wpdb;
		$referenced = $wpdb->get_var( $wpdb->prepare(
			"SELECT p.ID FROM {$wpdb->posts} p INNER JOIN {$wpdb->postmeta} m ON m.post_id = p.ID WHERE p.post_type = %s AND m.meta_key IN (%s, %s) AND m.meta_value = %s LIMIT 1",
			self::POST_TYPE, self::META_ICON, '_thumbnail_id', (string) (int) $attachment_id
		) );
		if ( $referenced ) self::invalidate();
	}

	public static function terms_changed( $object_id, $terms, $tt_ids, $taxonomy, $append, $old_tt_ids ) {
		if ( self::TAXONOMY === $taxonomy ) self::invalidate();
	}

	public static function relationships_deleted( $object_id, $tt_ids, $taxonomy ) {
		if ( self::TAXONOMY === $taxonomy ) self::invalidate();
	}

	/** OneNav 版本可能将 favicon_api 放在不同的主题 option 数组内。 */
	private static function favicon_options( $value ) {
		if ( ! is_array( $value ) ) return array();
		$out = array();
		foreach ( $value as $key => $child ) {
			if ( 'favicon_api' === $key ) $out[ $key ] = $child;
			elseif ( is_array( $child ) ) {
				$nested = self::favicon_options( $child );
				if ( $nested ) $out[ $key ] = $nested;
			}
		}
		return $out;
	}

	public static function option_updated( $name, $old, $new ) {
		if ( self::VERSION_KEY === $name || 0 === strpos( $name, '_transient_' ) ) return;
		if ( ( in_array( $name, array( 'favicon_api', 'permalink_structure', 'home', 'siteurl' ), true ) && $old !== $new ) || self::favicon_options( $old ) !== self::favicon_options( $new ) ) self::invalidate();
	}

	public static function option_added( $name, $value ) {
		self::option_updated( $name, null, $value );
	}

	public static function option_deleting( $name ) {
		if ( self::VERSION_KEY === $name || 0 === strpos( $name, '_transient_' ) ) return;
		self::option_updated( $name, get_option( $name ), null );
	}

	/**
	 * 主题里到底有没有网址库。没有就让前端出空态，不报错。
	 */
	public static function available() {
		return post_type_exists( self::POST_TYPE ) && taxonomy_exists( self::TAXONOMY );
	}

	/**
	 * 网站仓库顶部的分类横滑。
	 *
	 * 返回带 children 的分类树，计数按整棵子树的已发布站点去重。
	 * 单次批量读取分类关系，避免每个顶级分类单独查询和计数。
	 */
	public static function categories() {
		if ( ! self::available() ) {
			return array();
		}

		$version = self::version();
		$cached = get_transient( self::CACHE_KEY );
		if ( is_array( $cached ) && isset( $cached['version'], $cached['categories'] ) && $version === $cached['version'] ) {
			return $cached['categories'];
		}

		$terms = get_terms(
			array(
				'taxonomy'   => self::TAXONOMY,
				'hide_empty' => false,
				'orderby'    => 'name',
				'order'      => 'ASC',
			)
		);

		if ( is_wp_error( $terms ) ) {
			return array();
		}

		global $wpdb;
		$relations = $wpdb->get_results( $wpdb->prepare(
			"SELECT DISTINCT tt.term_id, r.object_id FROM {$wpdb->term_taxonomy} tt INNER JOIN {$wpdb->term_relationships} r ON r.term_taxonomy_id = tt.term_taxonomy_id INNER JOIN {$wpdb->posts} p ON p.ID = r.object_id WHERE tt.taxonomy = %s AND p.post_type = %s AND p.post_status = 'publish'",
			self::TAXONOMY, self::POST_TYPE
		) );
		if ( null === $relations || '' !== $wpdb->last_error ) return array();
		$nodes = array();
		$children = array();
		$members = array();
		foreach ( $terms as $term ) {
			$id = (int) $term->term_id;
			$nodes[ $id ] = $term;
			$children[ (int) $term->parent ][] = $id;
			$members[ $id ] = array();
		}
		foreach ( (array) $relations as $relation ) {
			$id = (int) $relation->term_id;
			$seen = array();
			// 一个站点同时挂父子或多个子分类，只计一次。防损坏分类树成环。
			while ( isset( $nodes[ $id ] ) && ! isset( $seen[ $id ] ) ) {
				$seen[ $id ] = true;
				$members[ $id ][ (int) $relation->object_id ] = true;
				$id = (int) $nodes[ $id ]->parent;
			}
		}
		$out = self::category_branch( 0, $nodes, $children, $members );
		set_transient( self::CACHE_KEY, array( 'version' => $version, 'categories' => $out ), self::CACHE_TTL );

		return $out;
	}

	/**
	 * 将批量统计结果整理为分类树。
	 */
	private static function category_branch( $parent, &$nodes, &$children, &$members, $path = array() ) {
		$out = array();
		foreach ( isset( $children[ $parent ] ) ? $children[ $parent ] : array() as $id ) {
			if ( isset( $path[ $id ] ) || empty( $members[ $id ] ) ) continue;
			$next = $path;
			$next[ $id ] = true;
			$out[] = array(
				'id' => $id,
				'name' => html_entity_decode( (string) $nodes[ $id ]->name, ENT_QUOTES, 'UTF-8' ),
				'slug' => (string) $nodes[ $id ]->slug,
				'count' => count( $members[ $id ] ),
				'children' => self::category_branch( $id, $nodes, $children, $members, $next ),
			);
		}
		return $out;
	}

	/**
	 * 网站仓库的列表。
	 *
	 * @param array $args term / search / page / per_page。
	 */
	public static function sites( $args = array() ) {
		$args = wp_parse_args(
			$args,
			array(
				'term'     => 0,
				'search'   => '',
				'page'     => 1,
				'per_page' => 24,
			)
		);

		$per_page = (int) $args['per_page'];
		$per_page = min( 60, max( 1, $per_page ) );

		$page = max( 1, (int) $args['page'] );
		$term = (int) $args['term'];
		$search = trim( sanitize_text_field( (string) $args['search'] ) );
		$search = function_exists( 'mb_substr' ) ? mb_substr( $search, 0, 200 ) : substr( $search, 0, 200 );
		$version = self::version();
		$empty = array( 'items' => array(), 'total' => 0, 'page' => $page, 'per_page' => $per_page, 'pages' => 0, 'has_more' => false, 'version' => $version );
		if ( ! self::available() || $term < 0 || ( $term > 0 && ! term_exists( $term, self::TAXONOMY ) ) ) return $empty;

		$fingerprint = md5( wp_json_encode( array( $version, $term, $search, $page, $per_page ) ) );
		// 固定槽上限：高基数搜索和并发覆盖都只能淘汰缓存，不能串查询结果。
		$cache_key = 'uptab_nav_library_page_' . ( hexdec( substr( $fingerprint, 0, 4 ) ) % self::LIST_CACHE_SLOTS );
		$cached = get_transient( $cache_key );
		if ( is_array( $cached ) && isset( $cached['key'], $cached['data'] ) && $fingerprint === $cached['key'] ) return $cached['data'];

		$query = array(
			'post_type'              => self::POST_TYPE,
			'post_status'            => 'publish',
			'posts_per_page'         => $per_page,
			'paged'                  => $page,
			'orderby'                => array( 'title' => 'ASC', 'ID' => 'ASC' ),
			'order'                  => 'ASC',
			'ignore_sticky_posts'    => true,
			'update_post_term_cache' => false,
			'update_post_meta_cache' => true,
		);

		if ( $term > 0 ) {
			$query['tax_query'] = array(
				array(
					'taxonomy'         => self::TAXONOMY,
					'field'            => 'term_id',
					'terms'            => $term,
					'include_children' => true,
				),
			);
		}

		$result = new WP_Query();
		$search_filter = null;
		if ( '' !== $search ) {
			// 对这一 WP_Query 实例生效，不污染嵌套查询；兼容 WP 6.0。
			$search_filter = function ( $where, $wp_query ) use ( $result, $search ) {
				if ( $wp_query !== $result ) return $where;
				global $wpdb;
				$like = '%' . $wpdb->esc_like( $search ) . '%';
				return $where . $wpdb->prepare(
					" AND ({$wpdb->posts}.post_title LIKE %s OR EXISTS (SELECT 1 FROM {$wpdb->postmeta} uptab_link WHERE uptab_link.post_id = {$wpdb->posts}.ID AND uptab_link.meta_key = %s AND uptab_link.meta_value LIKE %s))",
					$like, self::META_LINK, $like
				);
			};
			add_filter( 'posts_where', $search_filter, 10, 2 );
		}
		try {
			$result->query( $query );
		} finally {
			if ( $search_filter ) remove_filter( 'posts_where', $search_filter, 10 );
		}
		$items  = array();

		foreach ( $result->posts as $post ) {
			$items[] = self::shape( $post );
		}

		$pages = (int) $result->max_num_pages;

		$data = array(
			'items'    => $items,
			'total'    => (int) $result->found_posts,
			'page'     => $page,
			'per_page' => $per_page,
			'pages'    => $pages,
			'has_more' => $page < $pages,
			'version'  => $version,
		);
		set_transient( $cache_key, array( 'key' => $fingerprint, 'data' => $data ), self::LIST_CACHE_TTL );
		return $data;
	}

	/**
	 * 按 ID 批量取已发布站点，供检查来源及旧磁贴补空使用。
	 *
	 * 只认已发布的：查不到的 ID 就是被删或被撤下的，
	 * 不修改已经保存的个人书签副本。
	 *
	 * @return array site_id => 站点数组
	 */
	public static function lookup( $ids ) {
		$ids = array_values( array_unique( array_filter( array_map( 'intval', (array) $ids ) ) ) );
		if ( ! $ids ) {
			return array();
		}

		$posts = get_posts(
			array(
				'post_type'              => self::POST_TYPE,
				'post_status'            => 'publish',
				'post__in'               => $ids,
				'posts_per_page'         => count( $ids ),
				'orderby'                => 'post__in',
				'no_found_rows'          => true,
				'update_post_term_cache' => false,
				'update_post_meta_cache' => true,
			)
		);

		$map = array();
		foreach ( $posts as $post ) {
			$map[ (int) $post->ID ] = self::shape( $post );
		}

		return $map;
	}

	/**
	 * 一条站点拿出来给前端的样子。
	 */
	private static function shape( $post ) {
		$url  = trim( (string) get_post_meta( $post->ID, self::META_LINK, true ) );
		$desc = trim( (string) get_post_meta( $post->ID, self::META_DESC, true ) );

		return array(
			'site_id' => (int) $post->ID,
			'detail_url' => (string) get_permalink( $post->ID ),
			'title'   => html_entity_decode( (string) $post->post_title, ENT_QUOTES, 'UTF-8' ),
			'url'     => $url,
			'desc'    => $desc,
			'icon'    => self::icon_for_post( $post->ID ),
			'dead'    => ( '' === $url ),
		);
	}

	/**
	 * 站点图标。
	 *
	 * 和主题一致：先看 _thumbnail（OneNav 存的是附件 ID 或图片地址），没有才走 favicon 接口。
	 * 这个站 4422 篇都没有 _thumbnail，所以实际上都走接口。
	 */
	public static function icon_for_post( $post_id ) {
		$thumb = get_post_meta( $post_id, self::META_ICON, true );

		if ( is_array( $thumb ) ) {
			$thumb = isset( $thumb['url'] ) ? $thumb['url'] : '';
		}

		$thumb = trim( (string) $thumb );

		if ( '' !== $thumb ) {
			if ( is_numeric( $thumb ) ) {
				$image = wp_get_attachment_image_url( (int) $thumb, 'thumbnail' );
				if ( $image ) {
					return esc_url_raw( $image );
				}
			} else {
				return esc_url_raw( $thumb );
			}
		}

		return self::icon_for_url( (string) get_post_meta( $post_id, self::META_LINK, true ) );
	}

	/**
	 * 按网址拼 favicon 地址。
	 */
	public static function icon_for_url( $url ) {
		$url = trim( (string) $url );
		if ( '' === $url ) {
			return '';
		}

		$parts = wp_parse_url( $url );
		if ( empty( $parts['host'] ) ) {
			return '';
		}

		$template = self::favicon_template();
		if ( '' === $template ) {
			return '';
		}

		$link = str_replace(
			array( '%host%', '%url%' ),
			array( $parts['host'], $url ),
			$template
		);

		return esc_url_raw( $link );
	}

	/**
	 * favicon 接口模板，取主题的选项，改主题这边跟着改。
	 * 主题不在或不给值时用同一族的默认模板兜底。
	 */
	private static function favicon_template() {
		$template = '';

		if ( function_exists( 'io_get_option' ) ) {
			$template = (string) io_get_option( 'favicon_api', '' );
		}

		if ( '' === trim( $template ) ) {
			$template = 'https://t1.gstatic.cn/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&size=128&url=%url%';
		}

		// 主题选项里存的是 HTML 实体（&amp;），不还原的话接口参数是错的。
		$template = html_entity_decode( $template, ENT_QUOTES, 'UTF-8' );

		if ( false === strpos( $template, '%url%' ) && false === strpos( $template, '%host%' ) ) {
			return '';
		}

		return $template;
	}

	/**
	 * 给游客模式用：前端要自己拼图标地址，得知道用哪个接口模板。
	 * 只是开一个 public 的出口，逻辑仍在 favicon_template 里。
	 */
	public static function icon_template() {
		return self::favicon_template();
	}
}
