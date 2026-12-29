<?php
/** @internal 共享持久化工具：事务、用户归属、输入规范化及关联行操作。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Store_Context {
	private static $owner = 0;
	private static $after_commit = array();
	private static $after_rollback = array();

	/** Files are cleaned only after the outermost transaction has a known outcome. */
	public static function after_commit( $callback ) { self::$after_commit[] = $callback; }
	public static function after_rollback( $callback ) { self::$after_rollback[] = $callback; }
	private static function finish_files( $outcome ) {
		$callbacks = 'commit' === $outcome ? self::$after_commit : ( 'rollback' === $outcome ? self::$after_rollback : array() );
		self::$after_commit = self::$after_rollback = array();
		foreach ( $callbacks as $callback ) {
			try { call_user_func( $callback ); } catch ( Throwable $error ) { error_log( 'Uptab private image cleanup failed' ); }
		}
	}

	const TABLES = array( 'pages', 'items', 'notes', 'submissions', 'wallpapers', 'userlib', 'hot_sources', 'userlib_categories', 'operations', 'user_state', 'snapshots', 'media' );

	/**
	 * 表名。名字只从插件内的白名单里来，不接受外部拼字符串。
	 */
	public static function table( $name ) {
		global $wpdb;

		if ( ! in_array( $name, Uptab_Nav_Store_Context::TABLES, true ) ) {
			return '';
		}

		return $wpdb->prefix . 'uptab_' . $name;
	}

	/** 旧站点可能使用 MyISAM；未确认事务能力时不得开始破坏性写入。 */
	public static function require_transactions( $with_receipts = false ) {
		global $wpdb;
		$tables = array_map( array( __CLASS__, 'table' ), array( 'pages', 'items', 'notes', 'userlib', 'userlib_categories', 'user_state', 'operations', 'snapshots', 'media' ) );
		$tables[] = $wpdb->users;
		if ( $with_receipts ) $tables[] = $wpdb->usermeta;
		$holes = implode( ',', array_fill( 0, count( $tables ), '%s' ) );
		$rows = $wpdb->get_results( $wpdb->prepare(
			"SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ({$holes})", $tables
		), ARRAY_A );
		if ( $wpdb->last_error || count( (array) $rows ) !== count( $tables ) || array_filter( (array) $rows, function ( $row ) { return 'innodb' !== strtolower( $row['ENGINE'] ); } ) ) {
			return new WP_Error( 'uptab_transactions_required', '数据表需要支持 InnoDB 事务，当前操作尚未执行，请联系管理员', array( 'status' => 503, 'outcome' => 'failed' ) );
		}
		return true;
	}

	/** 同一用户的写入串行执行，配额检查和关联变更都包含在提交内。 */
	public static function atomic_write( $user_id, $write, $with_meta = false ) {
		global $wpdb;
		$user_id = (int) $user_id;
		if ( self::$owner ) {
			if ( self::$owner !== $user_id ) throw new RuntimeException( 'Different nested owner' );
			return call_user_func( $write );
		}
		if ( $user_id <= 0 ) return new WP_Error( 'uptab_no_user', '用户无效', array( 'status' => 400 ) );
		$ready = self::require_transactions( $with_meta );
		if ( is_wp_error( $ready ) ) return $ready;
		if ( false === $wpdb->query( 'START TRANSACTION' ) ) return new WP_Error( 'uptab_write_failed', '尚未开始保存，请重试', array( 'status' => 500, 'outcome' => 'failed' ) );
		self::$after_commit = self::$after_rollback = array();
		try {
			$locked = self::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT ID FROM {$wpdb->users} WHERE ID = %d FOR UPDATE", $user_id ) ) );
			if ( ! $locked ) throw new RuntimeException( 'Missing write owner' );
			if ( $with_meta ) wp_cache_delete( $user_id, 'user_meta' );
			self::$owner = $user_id;
			$before = Uptab_Nav_Operations::fingerprint( $user_id );
			$revision = Uptab_Nav_Operations::revision( $user_id );
			$result = call_user_func( $write );
			if ( ! is_wp_error( $result ) && $before !== Uptab_Nav_Operations::fingerprint( $user_id ) && $revision === Uptab_Nav_Operations::revision( $user_id ) ) Uptab_Nav_Operations::advance( $user_id );
		} catch ( Throwable $error ) {
			$result = new WP_Error( 'uptab_write_failed', '写入失败，修改尚未保存，请重试', array( 'status' => 500, 'outcome' => 'failed' ) );
		}
		self::$owner = 0;
		if ( is_wp_error( $result ) ) {
			$rolled_back = false !== $wpdb->query( 'ROLLBACK' );
			self::finish_files( $rolled_back ? 'rollback' : 'unknown' );
			if ( ! $rolled_back ) $result = new WP_Error( 'uptab_write_unknown', '写入结果未确认，请先核对数据', array( 'status' => 500, 'outcome' => 'unknown' ) );
			wp_cache_delete( $user_id, 'user_meta' );
			return $result;
		}
		if ( false === $wpdb->query( 'COMMIT' ) ) {
			$wpdb->query( 'ROLLBACK' );
			// A lost COMMIT response may already have committed: retain both old and staged files.
			self::finish_files( 'unknown' );
			wp_cache_delete( $user_id, 'user_meta' );
			return new WP_Error( 'uptab_write_unknown', '保存结果未确认，请先核对数据', array( 'status' => 500, 'outcome' => 'unknown' ) );
		}
		self::finish_files( 'commit' );
		return $result;
	}

	public static function checked_write( $result ) {
		if ( false === $result ) throw new RuntimeException( 'Database write failed' );
		return $result;
	}

	public static function checked_read( $result ) {
		global $wpdb;
		if ( $wpdb->last_error ) throw new RuntimeException( 'Database read failed' );
		return $result;
	}

	/**
	 * 页签图标只存一个短 id（home / folder 这种），图本身由前端画出来 ——
	 * 跟组件那套一个思路：后端不认识「有哪些图标」，只负责把值收干净。
	 * 前端遇到不认识的 id 会退回兜底图标，所以这里不必维护白名单。
	 */
	public static function clean_page_icon( $icon ) {
		$icon = strtolower( trim( (string) $icon ) );
		$icon = preg_replace( '/[^a-z0-9_-]/', '', $icon );

		return substr( (string) $icon, 0, 32 );
	}

	/**
	 * 单行转类型。payload 是 JSON，解出来给前端当对象用。
	 */
	public static function cast_item( $row ) {
		$payload = array();
		if ( ! empty( $row['payload'] ) ) {
			$decoded = json_decode( (string) $row['payload'], true );
			if ( is_array( $decoded ) ) {
				$payload = $decoded;
			}
		}
		$payload = self::clean_payload( $payload, $row['source'], $row['kind'] );
		if ( isset( $payload['config'] ) && ! $payload['config'] ) $payload['config'] = new stdClass();

		return array(
			'id'         => (int) $row['id'],
			'page_id'    => (int) $row['page_id'],
			'parent_id'  => (int) $row['parent_id'],
			'zone'       => (string) $row['zone'],
			'kind'       => (string) $row['kind'],
			'source'     => (string) $row['source'],
			'site_id'    => (int) $row['site_id'],
			'title'      => (string) $row['title'],
			'url'        => (string) $row['url'],
			'icon'       => (string) $row['icon'],
			'w'          => (int) $row['w'],
			'h'          => (int) $row['h'],
			'pos_x'      => (int) $row['pos_x'],
			'pos_y'      => (int) $row['pos_y'],
			'sort_order' => (int) $row['sort_order'],
			'payload'    => $payload,
			'desc'       => '',
			'dead'       => false,
		);
	}

	/**
	 * 给共享库来的磁贴补空。
	 *
	 * 添加时已经复制了一份自己的副本，正常情况这里什么都不做。
	 * 只有早先那批「字段靠回读」的老数据（标题/链接/图标为空）才回读一次补上，
	 * 补完不落库，下次读到还是同样的结果。
	 *
	 * 不再标 dead：副本跟主题已经没关系，主题那边撤稿不影响这条磁贴。
	 */
	public static function attach_library_fields( $items ) {
		$ids = array();

		foreach ( $items as $item ) {
			if ( 'library' !== $item['source'] || $item['site_id'] <= 0 ) {
				continue;
			}

			if ( '' === $item['title'] || '' === $item['url'] || '' === $item['icon'] ) {
				$ids[] = $item['site_id'];
			}
		}

		if ( ! $ids ) {
			return $items;
		}

		$map = Uptab_Nav_Library::lookup( $ids );

		foreach ( $items as $index => $item ) {
			if ( 'library' !== $item['source'] || $item['site_id'] <= 0 ) {
				continue;
			}

			if ( ! isset( $map[ $item['site_id'] ] ) ) {
				continue;
			}

			$site = $map[ $item['site_id'] ];

			if ( '' === $items[ $index ]['title'] ) {
				$items[ $index ]['title'] = $site['title'];
			}

			if ( '' === $items[ $index ]['url'] ) {
				$items[ $index ]['url'] = $site['url'];
			}

			if ( '' === $items[ $index ]['icon'] ) {
				$items[ $index ]['icon'] = $site['icon'];
			}
		}

		return $items;
	}

	/**
	 * 上限。activate 时写过一次，这里读出并补默认。
	 */
	public static function limits() {
		$saved = get_option( 'uptab_nav_limits', array() );

		return wp_parse_args(
			is_array( $saved ) ? $saved : array(),
			array(
				'pages'   => 12,
				'items'   => 800,
				'folders' => 80,
				'dock'    => 16,
				'notes'   => 200,
				'widgets' => 40,
				'import'  => 500,
				'userlib' => 500,
			)
		);
	}

	/**
	 * 这个页签是不是这个用户的。不收「查谁」，只收一个 id 做归属校验。
	 */
	public static function page_belongs( $user_id, $page_id ) {
		global $wpdb;

		$table = self::table( 'pages' );
		$found = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE id = %d AND user_id = %d",
				(int) $page_id,
				(int) $user_id
			)
		);

		return (bool) $found;
	}

	/**
	 * 磁贴没了，挂在它上面的笔记一起清掉，不留孤儿。
	 */
	public static function purge_notes( $user_id, $item_ids ) {
		global $wpdb;

		$ids = array_values( array_filter( array_map( 'intval', (array) $item_ids ) ) );

		if ( ! $ids ) {
			return 0;
		}

		$table = self::table( 'notes' );
		$holes = implode( ',', array_fill( 0, count( $ids ), '%d' ) );

		return $wpdb->query(
			$wpdb->prepare(
				"DELETE FROM {$table} WHERE user_id = %d AND item_id IN ({$holes})",
				array_merge( array( (int) $user_id ), $ids )
			)
		);
	}

	public static function cast_note( $row ) {
		return array(
			'id'         => (int) $row['id'],
			'item_id'    => (int) $row['item_id'],
			'title'      => (string) $row['title'],
			'content'    => (string) $row['content'],
			'type'       => ( 'todo' === (string) $row['type'] ) ? 'todo' : 'note',
			'checked'    => (bool) (int) $row['checked'],
            'category' => (string) ( $row['category'] ?? '' ), 'due_date' => (string) ( $row['due_date'] ?? '' ), 'archived' => ! empty( $row['archived'] ),
			'sort_order' => (int) $row['sort_order'],
		);
	}

	/**
	 * 这枚磁贴是不是这个用户的。
	 */
	public static function item_belongs( $user_id, $item_id ) {
		global $wpdb;

		$table = self::table( 'items' );
		$found = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE id = %d AND user_id = %d",
				(int) $item_id,
				(int) $user_id
			)
		);

		return (bool) $found;
	}

	/**
	 * 多行正文。压掉控制字符与多余空行，截到上限。
	 *
	 * 不过滤 HTML：正文由前端转义之后才渲染，这里不拿它当标签用。
	 */
	public static function long_text( $raw, $limit ) {
		$text = (string) $raw;
		$text = str_replace( array( "\r\n", "\r" ), "\n", $text );
		$text = preg_replace( '/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $text );
		$text = trim( (string) $text );

		if ( function_exists( 'mb_substr' ) ) {
			return mb_substr( $text, 0, $limit, 'UTF-8' );
		}

		return substr( $text, 0, $limit );
	}

	/**
	 * 一枚磁贴的原始行，带 user_id 条件。
	 */
	public static function load_row( $user_id, $item_id ) {
		global $wpdb;

		$table = self::table( 'items' );

		return $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d AND user_id = %d", (int) $item_id, (int) $user_id ),
			ARRAY_A
		);
	}

	/**
	 * 读回一枚，补上共享库的实时字段。
	 */
	public static function fresh_item( $user_id, $item_id ) {
		$row = self::load_row( $user_id, $item_id );

		if ( ! $row ) {
			return null;
		}

		$one = self::attach_library_fields( array( self::cast_item( $row ) ) );

		return $one[0];
	}

	/**
	 * 一组磁贴（同页、同区域、同父级），按排序。
	 */
	public static function group_items( $user_id, $page, $zone, $parent ) {
		global $wpdb;

		$table = self::table( 'items' );
		$rows  = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$table}
				 WHERE user_id = %d AND page_id = %d AND zone = %s AND parent_id = %d
				 ORDER BY sort_order ASC, id ASC",
				(int) $user_id,
				(int) $page,
				(string) $zone,
				(int) $parent
			),
			ARRAY_A
		);

		$items = array();
		foreach ( (array) $rows as $row ) {
			$items[] = self::cast_item( $row );
		}

		return self::attach_library_fields( $items );
	}

	public static function count_children( $user_id, $parent_id ) {
		global $wpdb;

		$table = self::table( 'items' );

		return (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT COUNT(*) FROM {$table} WHERE user_id = %d AND parent_id = %d",
				(int) $user_id,
				(int) $parent_id
			)
		);
	}

	/**
	 * 把一组的 sort_order 重排成 0..n-1。
	 *
	 * $insert_id 不为 0 时，先把这条从组里摘出来，再插到 $before_id 前面（$before_id 为 0 就排末尾）。
	 * 顺序只由后端决定，前端不碰 sort_order。
	 */
	public static function normalize_group( $user_id, $page, $zone, $parent, $insert_id = 0, $before_id = 0 ) {
		global $wpdb;

		$table = self::table( 'items' );
		$rows  = self::checked_read( $wpdb->get_col(
			$wpdb->prepare(
				"SELECT id FROM {$table}
				 WHERE user_id = %d AND page_id = %d AND zone = %s AND parent_id = %d
				 ORDER BY sort_order ASC, id ASC",
				(int) $user_id,
				(int) $page,
				(string) $zone,
				(int) $parent
			)
		) );

		$ids = array_map( 'intval', (array) $rows );

		if ( $insert_id > 0 ) {
			$ids = array_values( array_diff( $ids, array( (int) $insert_id ) ) );
			$at  = count( $ids );

			if ( $before_id > 0 ) {
				$pos = array_search( (int) $before_id, $ids, true );
				if ( false !== $pos ) {
					$at = (int) $pos;
				}
			}

			array_splice( $ids, $at, 0, array( (int) $insert_id ) );
		}

		foreach ( $ids as $index => $id ) {
			self::checked_write( $wpdb->update(
				$table,
				array( 'sort_order' => $index ),
				array( 'id' => $id, 'user_id' => (int) $user_id ),
				array( '%d' ),
				array( '%d', '%d' )
			) );
		}

		return $ids;
	}

	/**
	 * 白名单取一个值。
	 */
	public static function pick( $value, $allowed, $fallback ) {
		$value = (string) $value;

		return in_array( $value, $allowed, true ) ? $value : $fallback;
	}

	/**
	 * 占格只认记录里的那几种：宽 1/2/4，高 1/2。
	 */
	public static function pick_dimention( $value, $allowed, $fallback ) {
		$value = (int) $value;

		return in_array( $value, $allowed, true ) ? $value : $fallback;
	}

	/**
	 * 磁贴自带的附加数据。
	 *
	 * 自定义网站与共享库来的书签都存外观小项；组件存「类型 + 一层扁平的设置项」。
	 */
	public static function clean_payload( $payload, $source, $kind = 'bookmark' ) {
		if ( ! is_array( $payload ) ) {
			return array();
		}

		/*
		 * 组件：只认类型与一层设置项。
		 *
		 * 设置项的名字由各组件自己定（前端各自目录里），后端不认识它们叫什么，
		 * 只保证「键名规矩、值是标量、长度有限」，脏数据进不来，后端也不必跟着组件加字段。
		 */
		if ( 'widget' === $kind ) {
			$type = isset( $payload['widget_type'] ) ? strtolower( trim( (string) $payload['widget_type'] ) ) : '';

			if ( ! preg_match( '/^[a-z0-9_]{1,32}$/', $type ) ) {
				return array();
			}

			$raw    = ( isset( $payload['config'] ) && is_array( $payload['config'] ) ) ? $payload['config'] : array();
			$config = array();

			foreach ( $raw as $key => $value ) {
				$key = is_string( $key ) ? strtolower( $key ) : '';

				if ( '' === $key || ! preg_match( '/^[a-z0-9_]{1,32}$/', $key ) ) {
					continue;
				}

				if ( is_bool( $value ) ) {
					$config[ $key ] = $value;
				} elseif ( is_int( $value ) || is_float( $value ) ) {
					$config[ $key ] = 0 + $value;
				} elseif ( is_scalar( $value ) ) {
					$config[ $key ] = self::text( $value, 300 );
				}
			}

			return array(
				'widget_type' => $type,
				'config'      => $config,
			);
		}

		if ( 'private' !== $source && 'library' !== $source ) {
			return array();
		}

		$mode = self::pick( isset( $payload['mode'] ) ? $payload['mode'] : '', array( 'icon', 'text', 'upload' ), 'icon' );

		$glyph = isset( $payload['glyph'] ) ? self::text( $payload['glyph'], 2 ) : '';
		if ( 'text' === $mode && '' === $glyph ) {
			$mode = 'icon';
		}

		$color  = isset( $payload['color'] ) ? sanitize_hex_color( (string) $payload['color'] ) : '';
		$margin = isset( $payload['margin'] ) ? max( 0, min( 40, (int) $payload['margin'] ) ) : 0;

		return array(
			'mode'   => $mode,
			'glyph'  => $glyph,
			'color'  => $color ? $color : '',
			'margin' => $margin,
			'desc'   => isset( $payload['desc'] ) ? self::text( $payload['desc'], 200 ) : '',
		);
	}

	/**
	 * 一行文本：去标签、压空白、截断。
	 */
	public static function text( $raw, $limit ) {
		$text = trim( wp_strip_all_tags( (string) $raw ) );

		if ( function_exists( 'mb_substr' ) ) {
			return mb_substr( $text, 0, $limit, 'UTF-8' );
		}

		return substr( $text, 0, $limit );
	}
}
