<?php
/**
 * 热榜。
 *
 * 插件里第二处对公网发起请求的地方（第一处是「获取信息」），防护复用 Uptab_Nav_Fetch::safe_url。
 *
 * 有哪些来源、地址是什么，全在数据库的 uptab_hot_sources 表里，管理员在后台维护；
 * 这个文件不认识任何一家站点，也不写任何一家的选择器。取数是「通用」的：
 * 按来源声明的解析方式（auto / json / rss）走对应的通用规则 ——
 * JSON 递归找一份像列表的数据，XML 认 RSS 2.0 的 <item> 与 Atom 的 <entry>，
 * 再不行才退到 HTML 里的链接。因此对方改版或接口挂掉时，结果是「显示失败」，
 * 而不是把别人家的页面结构抄进代码里。
 *
 * 解析方式认死很关键：RSS 源如果掉进 HTML 兜底，会把正文和相关阅读里的链接
 * 当成条目 —— 实测过，一个 10 条的订阅源能被抓出 50 条标题全错的「热榜」。
 *
 * 结果缓存 5 分钟；失败缓存 1 分钟，避免反复打空接口。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Widget_Hot {

	const CACHE_PREFIX = 'uptab_hot_';
	const TTL_OK       = 300;
	const TTL_FAIL     = 60;
	const TIMEOUT      = 6;
	const MAX_BYTES    = 262144; // 256KB
	const DEFAULT_MAX  = 15;

	/**
	 * 取一份热榜。
	 *
	 * @param array $args source（来源 slug）、url（临时地址，只为兼容老磁贴）、limit。
	 * @return array|WP_Error
	 */
	public static function data( $args ) {
		$args   = is_array( $args ) ? $args : array();
		$slug   = Uptab_Nav_Store::clean_slug( isset( $args['source'] ) ? $args['source'] : '' );
		$adhoc  = isset( $args['url'] ) ? trim( (string) $args['url'] ) : '';
		$limit  = isset( $args['limit'] ) ? (int) $args['limit'] : self::DEFAULT_MAX;
		$limit  = max( 5, min( 50, $limit ? $limit : self::DEFAULT_MAX ) );

		$label = '热榜';
		$urls  = array();
		$kind  = 'auto';

		$source = '' === $slug ? null : Uptab_Nav_Store::hot_source( $slug );

		if ( $source && ! empty( $source['enabled'] ) ) {
			$label = $source['title'];
			$urls  = $source['urls'];
			$kind  = $source['kind'];
		} elseif ( '' !== $adhoc ) {
			/*
			 * 兼容老磁贴：早先「自定义接口」是填在磁贴设置里的，地址可能还留在
			 * payload.config 里。现在地址统一收归后台，这条只是不让老数据变成砖。
			 * 前端设置里已经没有这个入口了。
			 */
			$slug  = 'custom';
			$label = '自定义热榜';
			$urls  = array( $adhoc );
		} else {
			// 来源没了或被停用，退到后台列表里的第一个，别让磁贴整个坏掉。
			foreach ( Uptab_Nav_Store::hot_sources( true ) as $one ) {
				$slug  = $one['slug'];
				$label = $one['title'];
				$urls  = $one['urls'];
				$kind  = $one['kind'];
				break;
			}
		}

		if ( ! $urls ) {
			return new WP_Error(
				'uptab_hot_no_source',
				'没有可用的热榜来源。去「设置 → 热榜来源」打开一个，或让管理员在后台加。',
				array( 'status' => 200 )
			);
		}

		$key    = self::CACHE_PREFIX . md5( $slug . '|' . implode( ',', $urls ) . '|' . $kind . '|' . $limit );
		$cached = get_transient( $key );

		if ( is_array( $cached ) ) {
			if ( ! empty( $cached['ok'] ) ) {
				return $cached;
			}

			$last = get_transient( $key . '_last' ); if ( $last ) return array_merge( $last, array( 'stale' => true, 'message' => $cached['message'] ) );
            return new WP_Error( 'uptab_hot_failed', (string) $cached['message'], array( 'status' => 200 ) );
		}

		$items = array();
		$used  = '';

		foreach ( $urls as $candidate ) {
			$safe = Uptab_Nav_Fetch::safe_url( $candidate );

			if ( is_wp_error( $safe ) ) {
				continue;
			}

			$body = self::grab( $safe );

			if ( is_wp_error( $body ) || '' === $body ) {
				continue;
			}

			$rows = self::parse( $body, $safe, $kind );

			if ( $rows ) {
				$items = array_slice( $rows, 0, $limit );
				$used  = $safe;
				break;
			}
		}

		if ( ! $items ) {
			$message = '「' . $label . '」没能拉到：接口不可用或已改版。稍后再试，或让管理员在后台换一个地址。';

			set_transient( $key, array( 'ok' => false, 'message' => $message ), self::TTL_FAIL );

			$last = get_transient( $key . '_last' ); if ( $last ) return array_merge( $last, array( 'stale' => true, 'message' => $message ) );
            return new WP_Error( 'uptab_hot_failed', $message, array( 'status' => 200 ) );
		}

		$result = array(
			'ok'      => true,
			'source'  => $slug,
			'label'   => $label,
			'kind'    => $kind,
			'url'     => $used,
			'updated' => current_time( 'mysql' ),
			'items'   => array_values( $items ),
		);

		set_transient( $key, $result, self::TTL_OK );
        set_transient( $key . '_last', $result, DAY_IN_SECONDS );

		return $result;
	}

	/**
	 * 抓一次。超时 6 秒、只读前 256KB。
	 *
	 * @return string|WP_Error
	 */
	private static function grab( $url ) {
		$response = wp_remote_get(
			$url,
			array(
				'timeout'             => self::TIMEOUT,
				'redirection'         => 2,
				'reject_unsafe_urls'  => true,
				'limit_response_size' => self::MAX_BYTES,
				'sslverify'           => true,
				'user-agent'          => 'uptab-nav/' . UPTAB_NAV_VERSION . '; ' . home_url( '/' ),
				'headers'             => array(
					'Accept' => 'application/json,text/plain,*/*',
				),
			)
		);

		if ( is_wp_error( $response ) ) {
			return $response;
		}

		$code = (int) wp_remote_retrieve_response_code( $response );

		if ( $code < 200 || $code >= 300 ) {
			return new WP_Error( 'uptab_hot_http', '接口返回 ' . $code, array( 'status' => 200 ) );
		}

		$body = (string) wp_remote_retrieve_body( $response );

		if ( '' === trim( $body ) ) {
			return new WP_Error( 'uptab_hot_empty', '接口没有返回内容', array( 'status' => 200 ) );
		}

		return $body;
	}

	/**
	 * 一份内容 → 一排条目。
	 *
	 * kind 由来源在后台声明：
	 *   json —— 只按 JSON 找，找不到再退 HTML（接口偶尔返回一个列表页的情况留着）
	 *   rss  —— 只按 XML 找。**绝不能掉进 HTML 兜底**，否则会把正文里的链接
	 *           当成条目，出来一堆标题全错的假数据
	 *   auto —— 先嗅探：看着像 XML 就按 XML 解，解不出就认了，不再退 HTML；
	 *           否则按 JSON，再不行才退 HTML
	 */
	private static function parse( $body, $base, $kind = 'auto' ) {
		// 去掉 BOM，不然「开头是不是 <」这种判断会被一个不可见字符骗过去。
		$body = preg_replace( '/^\xEF\xBB\xBF/', '', (string) $body );

		if ( 'rss' === $kind ) {
			return self::rows_from_xml( $body );
		}

		if ( 'json' === $kind ) {
			$rows = self::rows_from_json_body( $body );

			return $rows ? $rows : self::rows_from_html( $body, $base );
		}

		if ( self::looks_like_xml( $body ) ) {
			return self::rows_from_xml( $body );
		}

		$rows = self::rows_from_json_body( $body );

		if ( $rows ) {
			return $rows;
		}

		return self::rows_from_html( $body, $base );
	}

	/**
	 * 看着像一份 XML 文档吗。
	 */
	private static function looks_like_xml( $body ) {
		return (bool) preg_match( '#^\s*(<\?xml|<rss\b|<feed\b|<rdf)#i', (string) $body );
	}

	/**
	 * JSON 一份内容 → 条目。认纯 JSON，也认 JSONP 外壳。
	 */
	private static function rows_from_json_body( $body ) {
		$text = ltrim( (string) $body );

		if ( '' === $text || ( '{' !== $text[0] && '[' !== $text[0] && ! preg_match( '/^[\w$_.]+\(/', $text ) ) ) {
			return array();
		}

		$json = self::decode( $text );

		return is_array( $json ) ? self::rows_from_json( $json ) : array();
	}

	/**
	 * RSS 2.0 的 <item> 与 Atom 的 <entry>，两种一起认。
	 *
	 * 只用这两个标签框出条目范围 —— 这正是订阅源与「随便一个网页」的区别，
	 * 比在正文里瞎捞 <a> 可靠得多。
	 */
	private static function rows_from_xml( $body ) {
		if ( ! preg_match_all( '#<(item|entry)\b[^>]*>(.*?)</\1>#is', (string) $body, $chunks, PREG_SET_ORDER ) ) {
			return array();
		}

		$rows = array();

		foreach ( $chunks as $chunk ) {
			$block = $chunk[2];
			$title = self::xml_value( $block, 'title' );

			if ( '' === $title ) {
				continue;
			}

			// RSS 2.0：<link>https://…</link>
			$url = self::xml_value( $block, 'link' );

			// Atom：<link href="https://…" rel="alternate"/>
			if ( '' === $url ) {
				$url = self::atom_link( $block );
			}

			$url = trim( (string) $url );

			if ( '' !== $url && ! preg_match( '#^https?://#i', $url ) ) {
				$url = '';
			}

			$rows[] = array(
				'rank'  => count( $rows ) + 1,
				'title' => self::text( $title, 120 ),
				'url'   => '' !== $url ? esc_url_raw( $url ) : '',
				'hot'   => '',
			);

			if ( count( $rows ) >= 50 ) {
				break;
			}
		}

		return $rows;
	}

	/**
	 * 取 <tag>…</tag> 之间的原文，CDATA 的壳剥掉，实体留给 text() 统一处理。
	 */
	private static function xml_value( $block, $tag ) {
		if ( ! preg_match( '#<' . $tag . '\b[^>]*>(.*?)</' . $tag . '>#is', (string) $block, $m ) ) {
			return '';
		}

		return trim( (string) preg_replace( '#<!\[CDATA\[(.*?)\]\]>#s', '$1', $m[1] ) );
	}

	/**
	 * Atom 的链接。优先 rel="alternate"（正文明细页），没写 rel 的也认。
	 */
	private static function atom_link( $block ) {
		if ( ! preg_match_all( '#<link\b([^>]*)/?>#i', (string) $block, $found, PREG_SET_ORDER ) ) {
			return '';
		}

		$fallback = '';

		foreach ( $found as $one ) {
			$attrs = $one[1];

			if ( ! preg_match( '#\bhref\s*=\s*["\']([^"\']+)["\']#i', $attrs, $h ) ) {
				continue;
			}

			$href = trim( $h[1] );

			if ( '' === $href ) {
				continue;
			}

			if ( preg_match( '#\brel\s*=\s*["\']alternate["\']#i', $attrs ) ) {
				return $href;
			}

			if ( '' === $fallback ) {
				$fallback = $href;
			}
		}

		return $fallback;
	}

	/**
	 * 去掉 JSONP 外壳再解一次。
	 */
	private static function decode( $text ) {
		$json = json_decode( $text, true );

		if ( is_array( $json ) ) {
			return $json;
		}

		// JSONP：callback({...});
		if ( preg_match( '/^[^(]*\((.*)\)[;\s]*$/s', $text, $m ) ) {
			$json = json_decode( trim( $m[1] ), true );

			if ( is_array( $json ) ) {
				return $json;
			}
		}

		return null;
	}

	/**
	 * 在 JSON 里找第一份「像热榜」的列表。
	 *
	 * 各家字段名不一样，这里按常见的几种认，认不出就当拿不到，
	 * 不针对某一家写结构。
	 */
	private static function rows_from_json( $data, $depth = 0 ) {
		if ( ! is_array( $data ) || $depth > 5 ) {
			return array();
		}

		if ( self::is_row_list( $data ) ) {
			return self::normalize_rows( $data );
		}

		foreach ( $data as $value ) {
			if ( is_array( $value ) ) {
				$found = self::rows_from_json( $value, $depth + 1 );

				if ( $found ) {
					return $found;
				}
			}
		}

		return array();
	}

	/**
	 * 是不是「一行一条」的列表：顺序数组，且每项都有标题味的字段。
	 */
	private static function is_row_list( $data ) {
		if ( ! $data || array_keys( $data ) !== range( 0, count( $data ) - 1 ) ) {
			return false;
		}

		$hits = 0;

		foreach ( array_slice( $data, 0, 5 ) as $row ) {
			if ( is_array( $row ) && self::first_key( $row, self::title_keys() ) ) {
				$hits++;
			}
		}

		return $hits >= 2 || ( 1 === count( $data ) && $hits >= 1 );
	}

	private static function title_keys() {
		return array( 'title', 'name', 'word', 'hotword', 'keyword', 'query', 'titleText', 'note' );
	}

	private static function url_keys() {
		return array( 'url', 'link', 'href', 'mobilUrl', 'mobilurl', 'mobileUrl', 'mobile_url', 'wapUrl' );
	}

	private static function hot_keys() {
		return array( 'hot', 'hotValue', 'hotvalue', 'hot_value', 'hot_score', 'hots', 'score', 'heat', 'view', 'index', 'rank', 'num' );
	}

	private static function normalize_rows( $list ) {
		$rows = array();

		foreach ( $list as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}

			$title = self::first_key( $row, self::title_keys() );

			if ( '' === $title ) {
				continue;
			}

			$url = self::first_key( $row, self::url_keys() );
			$hot = self::first_key( $row, self::hot_keys() );

			$rows[] = array(
				'rank'  => count( $rows ) + 1,
				'title' => self::text( $title, 120 ),
				'url'   => preg_match( '#^https?://#i', $url ) ? esc_url_raw( $url ) : '',
				'hot'   => self::heat( $hot ),
			);
		}

		return $rows;
	}

	/**
	 * 热度值排版。接口给的是裸数字（有的上百万），这里换成「万 / 亿」。
	 */
	private static function heat( $raw ) {
		$raw = trim( (string) $raw );

		if ( '' === $raw ) {
			return '';
		}

		if ( ! is_numeric( $raw ) ) {
			return self::text( $raw, 20 );
		}

		$num = (float) $raw;

		if ( $num >= 100000000 ) {
			return round( $num / 100000000, 1 ) . ' 亿';
		}

		if ( $num >= 10000 ) {
			return round( $num / 10000, 1 ) . ' 万';
		}

		return (string) (int) $num;
	}

	/**
	 * 在对象里按候选键名取第一个非空值。
	 */
	private static function first_key( $row, $keys ) {
		foreach ( $keys as $key ) {
			if ( isset( $row[ $key ] ) && is_scalar( $row[ $key ] ) ) {
				$value = trim( (string) $row[ $key ] );

				if ( '' !== $value ) {
					return $value;
				}
			}
		}

		return '';
	}

	/**
	 * HTML 兜底：把列表里的链接捞出来。
	 *
	 * 只认「像标题的链接文字」，跳过导航用的短词，不做站点专属选择器。
	 */
	private static function rows_from_html( $html, $base ) {
		if ( ! preg_match_all( '#<a\s[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>#is', $html, $found, PREG_SET_ORDER ) ) {
			return array();
		}

		$skip = array( '首页', '登录', '注册', '更多', '上一页', '下一页', '返回', '展开', '收起', '查看' );
		$rows = array();
		$seen = array();

		foreach ( $found as $one ) {
			$title = self::text( $one[2], 120 );

			if ( self::length( $title ) < 4 || in_array( $title, $skip, true ) ) {
				continue;
			}

			if ( isset( $seen[ $title ] ) ) {
				continue;
			}

			$seen[ $title ] = true;

			$href = trim( (string) $one[1] );

			if ( '' !== $href && ! preg_match( '#^https?://#i', $href ) && '#' !== substr( $href, 0, 1 ) ) {
				$parts = wp_parse_url( $base );

				if ( ! empty( $parts['scheme'] ) && ! empty( $parts['host'] ) ) {
					$href = $parts['scheme'] . '://' . $parts['host'] . '/' . ltrim( $href, '/' );
				} else {
					$href = '';
				}
			}

			$rows[] = array(
				'rank'  => count( $rows ) + 1,
				'title' => $title,
				'url'   => preg_match( '#^https?://#i', $href ) ? esc_url_raw( $href ) : '',
				'hot'   => '',
			);

			if ( count( $rows ) >= 50 ) {
				break;
			}
		}

		return $rows;
	}

	private static function text( $raw, $limit ) {
		$text = html_entity_decode( (string) $raw, ENT_QUOTES, 'UTF-8' );
		$text = wp_strip_all_tags( $text );
		$text = preg_replace( '/\s+/u', ' ', (string) $text );
		$text = trim( (string) $text );

		if ( function_exists( 'mb_substr' ) ) {
			return mb_substr( $text, 0, $limit, 'UTF-8' );
		}

		return substr( $text, 0, $limit );
	}

	private static function length( $text ) {
		return function_exists( 'mb_strlen' ) ? mb_strlen( $text, 'UTF-8' ) : strlen( $text );
	}
}

Uptab_Nav_Widgets::register(
	'hot',
	array(
		'label' => '热榜',
		'data'  => array( 'Uptab_Nav_Widget_Hot', 'data' ),
	)
);
