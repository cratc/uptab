<?php
/** @internal 公共壁纸、热榜来源与用户私有书签库。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Catalog {

	/* ---------- 壁纸图库 ---------- */

	/**
	 * 壁纸图库。管理员在后台放进来的，前端只读「已启用」的那些。
	 */
	public static function wallpapers( $enabled_only = true ) {
		global $wpdb;

		$table = Uptab_Nav_Store_Context::table( 'wallpapers' );
		$sql   = "SELECT id, attachment_id, title, url, source, sort_order, enabled FROM {$table}";

		if ( $enabled_only ) {
			$sql .= ' WHERE enabled = 1';
		}

		$sql .= ' ORDER BY sort_order ASC, id ASC';

		$rows = $wpdb->get_results( $sql, ARRAY_A );

		$out = array();
		foreach ( (array) $rows as $row ) {
			$out[] = self::cast_wallpaper( $row );
		}

		return $out;
	}

	/**
	 * 一行壁纸。url 空但挂了附件时，现取一次附件地址。
	 */
	private static function cast_wallpaper( $row ) {
		$url = (string) $row['url'];

		if ( '' === $url && (int) $row['attachment_id'] > 0 ) {
			$url = (string) wp_get_attachment_image_url( (int) $row['attachment_id'], 'full' );
		}

		return array(
			'id'     => (int) $row['id'],
			'url'    => esc_url_raw( $url ),
			'title'  => (string) $row['title'],
			'source' => (string) $row['source'],
		);
	}

	/* ---------- 热榜接口 ---------- */

	/**
	 * 热榜来源。管理员在后台维护的，前端只读「启用」的那些。
	 *
	 * url 允许一行一个写多个候选地址，这里原样带回，由取数那边按顺序试。
	 */
	public static function hot_sources( $enabled_only = true ) {
		global $wpdb;

		$table = Uptab_Nav_Store_Context::table( 'hot_sources' );
		$sql   = "SELECT id, slug, title, url, kind, note, default_on, sort_order, enabled FROM {$table}";

		if ( $enabled_only ) {
			$sql .= ' WHERE enabled = 1';
		}

		$sql .= ' ORDER BY sort_order ASC, id ASC';

		$rows = $wpdb->get_results( $sql, ARRAY_A );

		$out = array();
		foreach ( (array) $rows as $row ) {
			$out[] = self::cast_hot_source( $row );
		}

		return $out;
	}

	/**
	 * 按 slug 找一条。取数那边用。
	 */
	public static function hot_source( $slug ) {
		global $wpdb;

		$slug = self::clean_slug( $slug );

		if ( '' === $slug ) {
			return null;
		}

		$table = Uptab_Nav_Store_Context::table( 'hot_sources' );
		$row   = $wpdb->get_row(
			$wpdb->prepare(
				"SELECT id, slug, title, url, kind, note, default_on, sort_order, enabled FROM {$table} WHERE slug = %s LIMIT 1",
				$slug
			),
			ARRAY_A
		);

		return $row ? self::cast_hot_source( $row ) : null;
	}

	private static function cast_hot_source( $row ) {
		$kind = strtolower( (string) $row['kind'] );

		if ( ! in_array( $kind, array( 'auto', 'json', 'rss' ), true ) ) {
			$kind = 'auto';
		}

		// url 一行一个，过滤掉空行与明显不是地址的。
		$urls = array();
		foreach ( preg_split( '/[\r\n]+/', (string) $row['url'] ) as $line ) {
			$line = trim( $line );

			if ( '' !== $line ) {
				$urls[] = $line;
			}
		}

		return array(
			'id'         => (int) $row['id'],
			'slug'       => self::clean_slug( $row['slug'] ),
			'title'      => (string) $row['title'],
			'urls'       => $urls,
			'kind'       => $kind,
			'note'       => (string) $row['note'],
			'default_on' => (int) $row['default_on'] > 0,
			'order'      => (int) $row['sort_order'],
			'enabled'    => (int) $row['enabled'] > 0,
		);
	}

	/**
	 * slug 只留小写字母数字和连字符下划线，前端拿它当键。
	 */
	public static function clean_slug( $slug ) {
		$slug = strtolower( trim( (string) $slug ) );
		$slug = preg_replace( '/[^a-z0-9_-]/', '', $slug );

		return substr( (string) $slug, 0, 32 );
	}

	/* ---------- 私有书签库 ---------- */

	/**
	 * 某个用户的私有书签库。与主题的 sites / favorites 无关，别人读不到。
	 */
	public static function userlib( $user_id, $limit = 200 ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return array();
		}

		$table = Uptab_Nav_Store_Context::table( 'userlib' );
		$rows  = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$table} WHERE user_id = %d ORDER BY created_at DESC, id DESC LIMIT %d",
				$user_id,
				max( 1, (int) $limit )
			),
			ARRAY_A
		);

		$out = array();
		foreach ( (array) $rows as $row ) {
			$out[] = self::cast_userlib( $row );
		}

		return $out;
	}

	/**
	 * 往私有库放一条。
	 *
	 * 传 item_id 时从自家磁贴取字段；也可以直接给 title / url / icon / description。
	 * 同一个网址只留一条，重复提交回 400，不叠一堆。
	 *
	 * @return array|WP_Error
	 */
	public static function add_userlib( $user_id, $data ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return new WP_Error( 'uptab_no_user', '用户无效', array( 'status' => 400 ) );
		}

		$data    = (array) $data;
		$item_id = isset( $data['item_id'] ) ? (int) $data['item_id'] : 0;

		if ( $item_id > 0 ) {
			$item = Uptab_Nav_Store_Context::fresh_item( $user_id, $item_id );

			if ( ! $item ) {
				return new WP_Error( 'uptab_item_missing', '这枚书签不在了', array( 'status' => 404 ) );
			}

			$payload = ( isset( $item['payload'] ) && is_array( $item['payload'] ) ) ? $item['payload'] : array();

			$fields = array(
				'title'       => $item['title'],
				'url'         => $item['url'],
				'icon'        => $item['icon'],
				'description' => isset( $item['desc'] ) && '' !== $item['desc']
					? $item['desc']
					: ( isset( $payload['desc'] ) ? $payload['desc'] : '' ),
				'source'      => ( 'library' === $item['source'] ) ? 'library' : 'submit',
			);
		} else {
			$fields = array(
				'title'       => isset( $data['title'] ) ? $data['title'] : '',
				'url'         => isset( $data['url'] ) ? $data['url'] : '',
				'icon'        => isset( $data['icon'] ) ? $data['icon'] : '',
				'description' => isset( $data['description'] ) ? $data['description'] : '',
				'source'      => 'submit',
			);
		}

		$title = Uptab_Nav_Store_Context::text( $fields['title'], 160 );
		$url   = esc_url_raw( (string) $fields['url'] );

		if ( '' === $title || '' === $url ) {
			return new WP_Error( 'uptab_userlib_bad', '名称与网址都要有', array( 'status' => 400 ) );
		}

		$table = Uptab_Nav_Store_Context::table( 'userlib' );

		$dupe = $wpdb->get_var(
			$wpdb->prepare( "SELECT id FROM {$table} WHERE user_id = %d AND url = %s LIMIT 1", $user_id, $url )
		);

		if ( $dupe ) {
			return new WP_Error( 'uptab_userlib_added', '这条已经在你的书签库里了', array( 'status' => 400 ) );
		}

		$limits = Uptab_Nav_Store_Context::limits();
		$total  = (int) $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d", $user_id )
		);

		if ( $total >= (int) $limits['userlib'] ) {
			return new WP_Error( 'uptab_userlib_full', '书签库已满', array( 'status' => 400 ) );
		}

		$now = current_time( 'mysql' );

		$ok = $wpdb->insert(
			$table,
			array(
				'user_id'     => $user_id,
				'title'       => $title,
				'url'         => $url,
				'icon'        => esc_url_raw( (string) $fields['icon'] ),
				'description' => Uptab_Nav_Store_Context::text( $fields['description'], 200 ),
				'source'      => Uptab_Nav_Store_Context::pick( $fields['source'], array( 'submit', 'library' ), 'submit' ),
				'item_id'     => $item_id,
				'created_at'  => $now,
				'updated_at'  => $now,
			),
			array( '%d', '%s', '%s', '%s', '%s', '%s', '%d', '%s', '%s' )
		);

		if ( ! $ok ) {
			return new WP_Error( 'uptab_insert_failed', '没能存进书签库', array( 'status' => 500 ) );
		}

		$row = $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d", (int) $wpdb->insert_id ),
			ARRAY_A
		);

		return self::cast_userlib( (array) $row );
	}

	private static function cast_userlib( $row ) {
		return array(
			'id'          => (int) $row['id'],
			'title'       => (string) $row['title'],
			'url'         => (string) $row['url'],
			'icon'        => (string) $row['icon'],
			'description' => (string) $row['description'],
			'source'      => (string) $row['source'],
			'item_id'     => (int) $row['item_id'],
			'created_at'  => (string) $row['created_at'],
		);
	}
}
