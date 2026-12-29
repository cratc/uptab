<?php
/**
 * 「获取信息」用的一次性抓取。给自定义网站表单填标题与描述用。
 *
 * 这是插件里唯一一处对公网发起请求的地方，所以防护写在前面：
 * 只允许 http/https；交给 WP 的 reject_unsafe_urls 挡内网与可疑端口；
 * 超时 5 秒、最多跟 3 次跳转、响应只读前 256KB。
 * 抓回来的内容只用来提标题、描述、图标地址，不落库、不外传。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Fetch {

	const TIMEOUT   = 5;
	const MAX_BYTES = 262144; // 256KB
	const REDIRECTS = 3;
	const UA        = 'uptab-nav';

	/**
	 * @return array|WP_Error
	 */
	public static function info( $url ) {
		$url = self::safe_url( $url );
		if ( is_wp_error( $url ) ) {
			return $url;
		}

		$response = wp_remote_get(
			$url,
			array(
				'timeout'             => self::TIMEOUT,
				'redirection'         => self::REDIRECTS,
				'reject_unsafe_urls'  => true,
				'limit_response_size' => self::MAX_BYTES,
				'sslverify'           => true,
				'user-agent'          => self::UA . '/' . UPTAB_NAV_VERSION . '; ' . home_url( '/' ),
				'headers'             => array(
					'Accept' => 'text/html,application/xhtml+xml',
				),
			)
		);

		if ( is_wp_error( $response ) ) {
			return new WP_Error(
				'uptab_fetch_failed',
				'没能打开这个网址，可能对方不让抓或响应太慢',
				array( 'status' => 200 )
			);
		}

		$html = (string) wp_remote_retrieve_body( $response );
		$html = substr( $html, 0, self::MAX_BYTES );

		if ( '' === trim( $html ) ) {
			return new WP_Error(
				'uptab_fetch_empty',
				'页面没有返回内容，请手动填写',
				array( 'status' => 200 )
			);
		}

		$charset = self::charset( $response );
		if ( 'UTF-8' !== $charset ) {
			$html = self::to_utf8( $html, $charset );
		}

		$data = self::parse( $html, $url );

		return array(
			'title' => $data['title'],
			'desc'  => $data['desc'],
			'icons' => $data['icons'],
			'url'   => $url,
		);
	}

	/**
	 * 只放行 http/https，且必须有 host。其余一律挡掉。
	 *
	 * 组件（如热榜）也要往外抓，判定放在这里一处，不再各写一遍保护。
	 *
	 * @return string|WP_Error
	 */
	public static function safe_url( $url ) {
		$url = trim( (string) $url );

		if ( '' === $url ) {
			return new WP_Error( 'uptab_fetch_no_url', '请先填网址', array( 'status' => 200 ) );
		}

		if ( 0 === strpos( $url, '//' ) ) {
			$url = 'https:' . $url;
		} elseif ( ! preg_match( '#^https?://#i', $url ) ) {
			$url = 'https://' . $url;
		}

		$parts = wp_parse_url( $url );
		$scheme = isset( $parts['scheme'] ) ? strtolower( (string) $parts['scheme'] ) : '';

		if ( ! in_array( $scheme, array( 'http', 'https' ), true ) || empty( $parts['host'] ) ) {
			return new WP_Error( 'uptab_fetch_bad_url', '只支持 http 与 https 网址', array( 'status' => 200 ) );
		}

		// 自己先挡一道内网与本机。
		// WP 的 wp_http_validate_url 对「和本站同主机」的地址是放行的，
		// 本地开发站的 home 恰好就是 127.0.0.1，光靠它挡不住。
		if ( ! self::host_allowed( (string) $parts['host'] ) ) {
			return new WP_Error( 'uptab_fetch_private', '内网与本机地址不允许抓取', array( 'status' => 200 ) );
		}

		// 再交给 WP 那一层：可疑端口、畸形主机名在这里挡掉。
		if ( ! wp_http_validate_url( $url ) ) {
			return new WP_Error( 'uptab_fetch_unsafe', '这个地址不允许抓取', array( 'status' => 200 ) );
		}

		return $url;
	}

	/**
	 * 这个主机名能不能抓。私网、保留地址、本机一律不行。
	 */
	private static function host_allowed( $host ) {
		$host = strtolower( trim( $host, "[] \t\n\r\0\x0B" ) );

		if ( '' === $host ) {
			return false;
		}

		if ( 'localhost' === $host || '.localhost' === substr( $host, -10 ) || '.local' === substr( $host, -6 ) ) {
			return false;
		}

		$flags = FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE;

		// 直接就是 IP 的，就地判。
		if ( false !== filter_var( $host, FILTER_VALIDATE_IP ) ) {
			return false !== filter_var( $host, FILTER_VALIDATE_IP, $flags );
		}

		// 域名：解析一次，只要有一个地址落在私网或保留段就拒绝。
		$resolved = gethostbynamel( $host );

		if ( ! is_array( $resolved ) ) {
			// 解析不出来就交给后面的实际请求去失败，不在这里下结论。
			return true;
		}

		foreach ( $resolved as $ip ) {
			if ( false === filter_var( $ip, FILTER_VALIDATE_IP, $flags ) ) {
				return false;
			}
		}

		return true;
	}

	/**
	 * 响应头里的编码。没有就按 UTF-8 处理。
	 */
	private static function charset( $response ) {
		$type = (string) wp_remote_retrieve_header( $response, 'content-type' );

		if ( preg_match( '/charset=([a-z0-9_-]+)/i', $type, $m ) ) {
			return strtoupper( $m[1] );
		}

		return 'UTF-8';
	}

	private static function to_utf8( $html, $charset ) {
		if ( 'GB2312' === $charset || 'GBK' === $charset ) {
			$charset = 'GBK';
		}

		if ( function_exists( 'mb_convert_encoding' ) ) {
			$converted = @mb_convert_encoding( $html, 'UTF-8', $charset );
			if ( is_string( $converted ) && '' !== $converted ) {
				return $converted;
			}
		}

		$converted = @iconv( $charset, 'UTF-8//IGNORE', $html );

		return is_string( $converted ) && '' !== $converted ? $converted : $html;
	}

	/**
	 * 提三样：标题、描述、图标候选。
	 *
	 * 正则会比 DOMDocument 宽松，抓到就够用；抓不到留空让用户手填，
	 * 不在这里编造内容。
	 */
	private static function parse( $html, $base ) {
		$title = '';
		$desc  = '';
		$icons = array();

		if ( preg_match( '#<title[^>]*>(.*?)</title>#is', $html, $m ) ) {
			$title = self::text( $m[1], 160 );
		}

		if ( preg_match_all( '#<meta\s[^>]*>#is', $html, $metas ) ) {
			foreach ( $metas[0] as $tag ) {
				$is_desc = preg_match( '#(?:name|property)=["\'](?:description|og:description)["\']#i', $tag );
				if ( ! $is_desc ) {
					continue;
				}

				if ( preg_match( '#content=["\']([^"\']*)["\']#i', $tag, $c ) ) {
					$desc = self::text( $c[1], 200 );
					break;
				}
			}
		}

		if ( preg_match_all( '#<link\s[^>]*>#is', $html, $links ) ) {
			foreach ( $links[0] as $tag ) {
				if ( ! preg_match( '#rel=["\'][^"\']*icon[^"\']*["\']#i', $tag ) ) {
					continue;
				}

				if ( ! preg_match( '#href=["\']([^"\']+)["\']#i', $tag, $h ) ) {
					continue;
				}

				$abs = self::absolutize( $h[1], $base );
				if ( '' !== $abs ) {
					$icons[] = $abs;
				}

				if ( count( $icons ) >= 4 ) {
					break;
				}
			}
		}

		$icons = array_values( array_unique( $icons ) );

		// 页面自己没写图标时，用 favicon 接口兜一个，和仓库里的取法一致。
		$fallback = Uptab_Nav_Library::icon_for_url( $base );
		if ( '' !== $fallback ) {
			array_unshift( $icons, $fallback );
			$icons = array_values( array_unique( $icons ) );
		}

		return array(
			'title' => $title,
			'desc'  => $desc,
			'icons' => array_slice( $icons, 0, 6 ),
		);
	}

	/**
	 * 相对地址补成绝对，只认 http/https 结果。
	 */
	private static function absolutize( $href, $base ) {
		$href = trim( html_entity_decode( (string) $href, ENT_QUOTES, 'UTF-8' ) );

		if ( '' === $href || 0 === strpos( $href, 'data:' ) ) {
			return '';
		}

		if ( preg_match( '#^https?://#i', $href ) ) {
			return esc_url_raw( $href );
		}

		$parts = wp_parse_url( $base );
		if ( empty( $parts['scheme'] ) || empty( $parts['host'] ) ) {
			return '';
		}

		$root = $parts['scheme'] . '://' . $parts['host'];
		if ( ! empty( $parts['port'] ) ) {
			$root .= ':' . (int) $parts['port'];
		}

		if ( 0 === strpos( $href, '//' ) ) {
			return esc_url_raw( $parts['scheme'] . ':' . $href );
		}

		if ( 0 === strpos( $href, '/' ) ) {
			return esc_url_raw( $root . $href );
		}

		$path = isset( $parts['path'] ) ? (string) $parts['path'] : '/';
		$dir  = substr( $path, 0, strrpos( $path, '/' ) + 1 );

		return esc_url_raw( $root . $dir . $href );
	}

	/**
	 * 去标签、解实体、压空白，再截到长度上限。
	 */
	private static function text( $raw, $limit ) {
		$text = html_entity_decode( (string) $raw, ENT_QUOTES, 'UTF-8' );
		$text = strip_tags( $text );
		$text = preg_replace( '/\s+/u', ' ', $text );
		$text = trim( (string) $text );

		if ( function_exists( 'mb_substr' ) ) {
			return mb_substr( $text, 0, $limit, 'UTF-8' );
		}

		return substr( $text, 0, $limit );
	}
}
