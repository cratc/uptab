<?php
/** 主站来源与个人桌面的只读桥接；点击链接只发起确认，不直接创建书签。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Library_Bridge {
	const PAGE_CACHE_KEY = 'uptab_nav_desktop_page';
	private static $rendered = array();

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register' ) );
		add_filter( 'the_content', array( __CLASS__, 'append_desktop_link' ), 20 );
		// OneNav 在正文为空时不执行 the_content，但始终执行此单页钩子。
		add_action( 'io_single_after', array( __CLASS__, 'render_theme_entry' ) );
		add_shortcode( 'uptab_add_to_desktop', array( __CLASS__, 'shortcode' ) );
		add_action( 'save_post_page', array( __CLASS__, 'clear_page_cache' ) );
		add_action( 'deleted_post', array( __CLASS__, 'clear_page_cache' ) );
		add_action( 'trashed_post', array( __CLASS__, 'clear_page_cache' ) );
		add_action( 'untrashed_post', array( __CLASS__, 'clear_page_cache' ) );
		add_action( 'added_post_meta', array( __CLASS__, 'template_changed' ), 10, 4 );
		add_action( 'updated_post_meta', array( __CLASS__, 'template_changed' ), 10, 4 );
		add_action( 'deleted_post_meta', array( __CLASS__, 'template_changed' ), 10, 4 );
	}

	public static function register() {
		register_rest_route( 'uptab/v1', '/library/sites/(?P<id>\d+)', array(
			'methods' => 'GET',
			'callback' => array( __CLASS__, 'site' ),
			'permission_callback' => array( 'Uptab_Nav_REST', 'allow_public' ),
			'args' => array( 'id' => array( 'type' => 'integer', 'minimum' => 1, 'required' => true ) ),
		) );
	}

	public static function site( $request ) {
		if ( ! Uptab_Nav_Library::available() ) {
			return new WP_Error( 'uptab_library_unavailable', '当前站点没有可用的网站仓库。', array( 'status' => 404 ) );
		}
		$id = (int) $request['id'];
		$sites = Uptab_Nav_Library::lookup( array( $id ) );
		if ( ! isset( $sites[ $id ] ) ) {
			return new WP_Error( 'uptab_site_missing', '主站已撤下或删除这条网站，已有的个人书签仍可保留。', array( 'status' => 404 ) );
		}
		$site = $sites[ $id ];
		$site['detail_url'] = esc_url_raw( get_permalink( $id ) );
		$response = rest_ensure_response( array(
			'site' => $site,
			'available' => Uptab_Nav_Library::available(),
			'version' => method_exists( 'Uptab_Nav_Library', 'version' ) ? Uptab_Nav_Library::version() : '',
		) );
		$response->header( 'Cache-Control', 'no-store' );
		return $response;
	}

	public static function clear_page_cache() {
		delete_transient( self::PAGE_CACHE_KEY );
	}

	public static function template_changed( $meta_id, $post_id, $key, $value ) {
		if ( '_wp_page_template' === $key ) {
			self::clear_page_cache();
		}
	}

	public static function desktop_url( $site_id ) {
		$page_id = get_transient( self::PAGE_CACHE_KEY );
		if ( false === $page_id ) {
			$pages = get_posts( array(
				'post_type' => 'page', 'post_status' => 'publish', 'posts_per_page' => 1,
				'fields' => 'ids', 'orderby' => 'ID', 'order' => 'ASC',
				'meta_key' => '_wp_page_template', 'meta_value' => Uptab_Nav_Plugin::TEMPLATE_SLUG,
				'no_found_rows' => true,
			) );
			$page_id = $pages ? (int) $pages[0] : 0;
			set_transient( self::PAGE_CACHE_KEY, $page_id, 300 );
		}
		if ( ! $page_id || 'publish' !== get_post_status( $page_id ) || Uptab_Nav_Plugin::TEMPLATE_SLUG !== get_page_template_slug( $page_id ) ) {
			return '';
		}
		return add_query_arg( 'uptab_site', (int) $site_id, get_permalink( $page_id ) );
	}

	public static function shortcode( $attributes = array() ) {
		$attributes = shortcode_atts( array( 'site_id' => get_the_ID() ), $attributes, 'uptab_add_to_desktop' );
		$site_id = absint( $attributes['site_id'] );
		$post = get_post( $site_id );
		if ( ! $post || Uptab_Nav_Library::POST_TYPE !== $post->post_type || 'publish' !== $post->post_status ) {
			return '';
		}
		$url = self::desktop_url( $site_id );
		if ( ! $url ) {
			return '';
		}
		return '<p class="uptab-desktop-entry"><a class="uptab-add-to-desktop btn btn-outline-primary" href="' . esc_url( $url ) . '">添加到我的桌面</a></p>';
	}

	public static function append_desktop_link( $content ) {
		if ( is_admin() || is_feed() || ! is_singular( Uptab_Nav_Library::POST_TYPE ) || ! in_the_loop() || ! is_main_query() ) {
			return $content;
		}
		$id = get_the_ID();
		if ( false !== strpos( $content, 'uptab-add-to-desktop' ) ) {
			self::$rendered[ $id ] = true;
			return $content;
		}
		if ( isset( self::$rendered[ $id ] ) ) return $content;
		$link = self::shortcode( array( 'site_id' => $id ) );
		if ( $link ) self::$rendered[ $id ] = true;
		return $content . $link;
	}

	public static function render_theme_entry( $type ) {
		if ( 'sites' !== $type || is_admin() || is_feed() || ! is_singular( Uptab_Nav_Library::POST_TYPE ) ) return;
		$id = get_the_ID();
		if ( isset( self::$rendered[ $id ] ) ) return;
		$link = self::shortcode( array( 'site_id' => $id ) );
		if ( ! $link ) return;
		self::$rendered[ $id ] = true;
		echo $link; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- shortcode escapes the only dynamic URL.
	}
}
