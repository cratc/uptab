<?php
/**
 * 共享库读取层。只读 OneNav 的 sites 文章与 favorites 分类。
 *
 * 这个文件里没有一条写主题数据的语句，全是 SELECT / get_posts。
 * 插件唯一写主题数据的地方是阶段 7 审核通过后新建 sites，不在这里。
 *
 * 分类不写死：换一个站，分类名跟着那个站变。
 * 站点正文也不复制：调用方只拿 site_id，标题、链接、图标每次回读，
 * 所以主题里改了标题，这边刷新就能看到新标题。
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

	/**
	 * 主题里到底有没有网址库。没有就让前端出空态，不报错。
	 */
	public static function available() {
		return post_type_exists( self::POST_TYPE ) && taxonomy_exists( self::TAXONOMY );
	}

	/**
	 * 网站仓库顶部的分类横滑。
	 *
	 * 只给顶级分类：这个站的 favorites 是层级分类，一级 10 个、下面挂了 100 多个子分类，
	 * 全部平铺横滑太长。选一个顶级等于选它整棵子树（include_children）。
	 *
	 * 计数按子树算，因为 OneNav 里站点基本都挂在子分类下，顶级自己的 count 是 0。
	 * 一个都没挂站点的顶级不返回，免得点进去是空的。
	 */
	public static function categories() {
		if ( ! self::available() ) {
			return array();
		}

		$cached = get_transient( self::CACHE_KEY );
		if ( is_array( $cached ) ) {
			return $cached;
		}

		$terms = get_terms(
			array(
				'taxonomy'   => self::TAXONOMY,
				'parent'     => 0,
				'hide_empty' => false,
				'orderby'    => 'name',
				'order'      => 'ASC',
			)
		);

		if ( is_wp_error( $terms ) ) {
			return array();
		}

		$out = array();

		foreach ( $terms as $term ) {
			$count = self::count_for_term( (int) $term->term_id );
			if ( $count < 1 ) {
				continue;
			}

			$out[] = array(
				'id'    => (int) $term->term_id,
				'name'  => html_entity_decode( (string) $term->name, ENT_QUOTES, 'UTF-8' ),
				'slug'  => (string) $term->slug,
				'count' => $count,
			);
		}

		set_transient( self::CACHE_KEY, $out, self::CACHE_TTL );

		return $out;
	}

	/**
	 * 某个分类（含全部子分类）下已发布的站点数。
	 */
	private static function count_for_term( $term_id ) {
		$query = new WP_Query(
			array(
				'post_type'              => self::POST_TYPE,
				'post_status'            => 'publish',
				'posts_per_page'         => 1,
				'fields'                 => 'ids',
				'no_found_rows'          => false,
				'update_post_term_cache' => false,
				'update_post_meta_cache' => false,
				'tax_query'              => array(
					array(
						'taxonomy'         => self::TAXONOMY,
						'field'            => 'term_id',
						'terms'            => (int) $term_id,
						'include_children' => true,
					),
				),
			)
		);

		return (int) $query->found_posts;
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

		$query = array(
			'post_type'              => self::POST_TYPE,
			'post_status'            => 'publish',
			'posts_per_page'         => $per_page,
			'paged'                  => $page,
			'orderby'                => 'title',
			'order'                  => 'ASC',
			'ignore_sticky_posts'    => true,
			'update_post_term_cache' => false,
			'update_post_meta_cache' => true,
		);

		$term = (int) $args['term'];
		if ( $term > 0 && term_exists( $term, self::TAXONOMY ) ) {
			$query['tax_query'] = array(
				array(
					'taxonomy'         => self::TAXONOMY,
					'field'            => 'term_id',
					'terms'            => $term,
					'include_children' => true,
				),
			);
		}

		$search = trim( (string) $args['search'] );
		if ( '' !== $search ) {
			$query['s'] = $search;

			// 只搜标题。搜正文会把分类名、随机正文里出现的词也带进来。
			if ( version_compare( (string) $GLOBALS['wp_version'], '6.2', '>=' ) ) {
				$query['search_columns'] = array( 'post_title' );
			}
		}

		$result = new WP_Query( $query );
		$items  = array();

		foreach ( $result->posts as $post ) {
			$items[] = self::shape( $post );
		}

		$pages = (int) $result->max_num_pages;

		return array(
			'items'    => $items,
			'total'    => (int) $result->found_posts,
			'page'     => $page,
			'per_page' => $per_page,
			'pages'    => $pages,
			'has_more' => $page < $pages,
		);
	}

	/**
	 * 按 ID 批量取站点，给磁贴补实时字段用。
	 *
	 * 只认已发布的：查不到的 ID 就是被删或被撤下的，
	 * 调用方据此把卡片标成失效，而不是把旧标题留在库里当正文。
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
