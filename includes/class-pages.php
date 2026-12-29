<?php
/** @internal 页签读取和写入；关联删除由页签操作持有事务。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Pages {

	/**
	 * 某个用户的全部页签，按排序。
	 */
	public static function pages( $user_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return array();
		}

		$table = Uptab_Nav_Store_Context::table( 'pages' );
		$rows  = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT id, title, icon, sort_order FROM {$table} WHERE user_id = %d ORDER BY sort_order ASC, id ASC",
				$user_id
			),
			ARRAY_A
		);

		$pages = array();
		foreach ( (array) $rows as $row ) {
			$pages[] = array(
				'id'    => (int) $row['id'],
				'title' => (string) $row['title'],
				'icon'  => Uptab_Nav_Store_Context::clean_page_icon( isset( $row['icon'] ) ? $row['icon'] : '' ),
				'order' => (int) $row['sort_order'],
			);
		}

		$rows = Uptab_Nav_Store_Context::checked_read( $rows );
		return $pages;
	}

	/**
	 * 取第一页，没有就建一个「主页」，返回它的 id。
	 *
	 * 老用户第一次打开也直接有页，不用先点新建。
	 */
	public static function ensure_default_page( $user_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return 0;
		}

		$table = Uptab_Nav_Store_Context::table( 'pages' );
		$found = $wpdb->get_var(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE user_id = %d ORDER BY sort_order ASC, id ASC LIMIT 1",
				$user_id
			)
		);

		if ( $found ) {
			return (int) $found;
		}

		$now = current_time( 'mysql' );

		$wpdb->insert(
			$table,
			array(
				'user_id'    => $user_id,
				'title'      => '主页',
				'icon'       => 'home',
				'sort_order' => 0,
				'created_at' => $now,
				'updated_at' => $now,
			),
			array( '%d', '%s', '%s', '%d', '%s', '%s' )
		);

		return (int) $wpdb->insert_id;
	}

	/* ---------- 页签：增删改排序 ---------- */

	/**
	 * 新建一个页签，排在最后。
	 *
	 * $icon 是图标 id，空就空着 —— 前端会拿兜底图标顶上，不因为少个图标不给建。
	 *
	 * @return array|WP_Error { page, pages }
	 */
	public static function create_page( $user_id, $title, $icon = '' ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $title, $icon ) {
			return self::create_page_write( $user_id, $title, $icon );
		} );
	}

	private static function create_page_write( $user_id, $title, $icon = '' ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return new WP_Error( 'uptab_no_user', '用户无效', array( 'status' => 400 ) );
		}

		$table  = Uptab_Nav_Store_Context::table( 'pages' );
		$limits = Uptab_Nav_Store_Context::limits();

		$total = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d", $user_id )
		) );

		if ( $total >= (int) $limits['pages'] ) {
			return new WP_Error( 'uptab_pages_full', '页签数量已达上限', array( 'status' => 400 ) );
		}

		$title = Uptab_Nav_Store_Context::text( $title, 40 );
		if ( '' === $title ) {
			$title = '新页';
		}

		$icon = Uptab_Nav_Store_Context::clean_page_icon( $icon );

		$max = Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
			$wpdb->prepare( "SELECT MAX(sort_order) FROM {$table} WHERE user_id = %d", $user_id )
		) );

		$order = ( null === $max ) ? 0 : ( (int) $max + 1 );
		$now   = current_time( 'mysql' );

		$inserted = $wpdb->insert(
			$table,
			array(
				'user_id'    => $user_id,
				'title'      => $title,
				'icon'       => $icon,
				'sort_order' => $order,
				'created_at' => $now,
				'updated_at' => $now,
			),
			array( '%d', '%s', '%s', '%d', '%s', '%s' )
		);

		if ( ! $inserted ) {
			return new WP_Error( 'uptab_insert_failed', '没能新建页签，请再试一次', array( 'status' => 500 ) );
		}

		return array(
			'page'  => array(
				'id'    => (int) $wpdb->insert_id,
				'title' => $title,
				'icon'  => $icon,
				'order' => $order,
			),
			'pages' => Uptab_Nav_Store_Context::checked_read( self::pages( $user_id ) ),
		);
	}

	/**
	 * 改页签的名字与图标。
	 *
	 * $icon 传 null 表示这次不动图标（只改名）；传空串才是「清掉图标」。
	 *
	 * @return array|WP_Error { page, pages }
	 */
	public static function update_page( $user_id, $page_id, $title, $icon = null ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $page_id, $title, $icon ) {
			return self::update_page_write( $user_id, $page_id, $title, $icon );
		} );
	}

	private static function update_page_write( $user_id, $page_id, $title, $icon = null ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$page_id = (int) $page_id;

		if ( $user_id <= 0 || $page_id <= 0 ) {
			return new WP_Error( 'uptab_bad_page', '没有指定页签', array( 'status' => 400 ) );
		}

		if ( ! Uptab_Nav_Store_Context::page_belongs( $user_id, $page_id ) ) {
			return new WP_Error( 'uptab_page_missing', '这个页签不在了', array( 'status' => 404 ) );
		}

		$title = Uptab_Nav_Store_Context::text( $title, 40 );
		if ( '' === $title ) {
			return new WP_Error( 'uptab_no_title', '页签名称不能为空', array( 'status' => 400 ) );
		}

		$data   = array( 'title' => $title, 'updated_at' => current_time( 'mysql' ) );
		$format = array( '%s', '%s' );

		if ( null !== $icon ) {
			$data['icon'] = Uptab_Nav_Store_Context::clean_page_icon( $icon );
			$format[]     = '%s';
		}

		$updated = $wpdb->update(
			Uptab_Nav_Store_Context::table( 'pages' ),
			$data,
			array( 'id' => $page_id, 'user_id' => $user_id ),
			$format,
			array( '%d', '%d' )
		);
		if ( false === $updated ) return new WP_Error( 'uptab_page_failed', '页签未保存，请重试', array( 'status' => 500, 'outcome' => 'failed' ) );

		$page = array( 'id' => $page_id, 'title' => $title );

		if ( null !== $icon ) {
			$page['icon'] = Uptab_Nav_Store_Context::clean_page_icon( $icon );
		}

		return array(
			'page'  => $page,
			'pages' => Uptab_Nav_Store_Context::checked_read( self::pages( $user_id ) ),
		);
	}

	/**
	 * 删一个页签，页里的磁贴一起删（底栏不受影响，它的 page_id 是 0）。
	 * 至少留一个页签，删到最后一个直接拒。
	 *
	 * 不进撤销条：页与磁贴是两级数据，撤销要先把页建回来，留到以后再说。
	 *
	 * @return array|WP_Error { pages, removed }
	 */
	public static function delete_page( $user_id, $page_id ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $page_id ) {
			return self::delete_page_write( $user_id, $page_id );
		} );
	}

	private static function delete_page_write( $user_id, $page_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$page_id = (int) $page_id;

		if ( $user_id <= 0 || $page_id <= 0 ) {
			return new WP_Error( 'uptab_bad_page', '没有指定页签', array( 'status' => 400 ) );
		}

		if ( ! Uptab_Nav_Store_Context::page_belongs( $user_id, $page_id ) ) {
			return new WP_Error( 'uptab_page_missing', '这个页签不在了', array( 'status' => 404 ) );
		}

		$pages = Uptab_Nav_Store_Context::checked_read( self::pages( $user_id ) );

		if ( count( $pages ) <= 1 ) {
			return new WP_Error( 'uptab_last_page', '至少要留一个页签', array( 'status' => 400 ) );
		}

		$items_table = Uptab_Nav_Store_Context::table( 'items' );
		$pages_table = Uptab_Nav_Store_Context::table( 'pages' );

		$removed = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col(
			$wpdb->prepare( "SELECT id FROM {$items_table} WHERE user_id = %d AND page_id = %d", $user_id, $page_id )
		) );
		$removed = array_map( 'intval', (array) $removed );

		Uptab_Nav_Store_Context::checked_write( $wpdb->delete( $items_table, array( 'user_id' => $user_id, 'page_id' => $page_id ), array( '%d', '%d' ) ) );
		Uptab_Nav_Store_Context::checked_write( $wpdb->delete( $pages_table, array( 'id' => $page_id, 'user_id' => $user_id ), array( '%d', '%d' ) ) );

		Uptab_Nav_Store_Context::checked_write( Uptab_Nav_Store_Context::purge_notes( $user_id, $removed ) );

		// 剩下页签的排序重排一遍，不留空洞。
		$ids = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col(
			$wpdb->prepare( "SELECT id FROM {$pages_table} WHERE user_id = %d ORDER BY sort_order ASC, id ASC", $user_id )
		) );

		foreach ( array_map( 'intval', (array) $ids ) as $index => $id ) {
			Uptab_Nav_Store_Context::checked_write( $wpdb->update(
				$pages_table,
				array( 'sort_order' => $index ),
				array( 'id' => $id, 'user_id' => $user_id ),
				array( '%d' ),
				array( '%d', '%d' )
			) );
		}

		return array(
			'pages'   => Uptab_Nav_Store_Context::checked_read( self::pages( $user_id ) ),
			'removed' => $removed,
		);
	}

	/**
	 * 页签上移 / 下移一位。dir 只认 up / down。
	 *
	 * @return array|WP_Error { pages }
	 */
	public static function move_page( $user_id, $page_id, $dir ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $page_id, $dir ) {
			return self::move_page_write( $user_id, $page_id, $dir );
		} );
	}

	private static function move_page_write( $user_id, $page_id, $dir ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$page_id = (int) $page_id;
		$dir     = ( 'down' === $dir ) ? 'down' : 'up';

		if ( $user_id <= 0 || $page_id <= 0 ) {
			return new WP_Error( 'uptab_bad_page', '没有指定页签', array( 'status' => 400 ) );
		}

		$table = Uptab_Nav_Store_Context::table( 'pages' );
		$ids   = array_map(
			'intval',
			(array) Uptab_Nav_Store_Context::checked_read( $wpdb->get_col(
				$wpdb->prepare( "SELECT id FROM {$table} WHERE user_id = %d ORDER BY sort_order ASC, id ASC", $user_id )
			) )
		);

		$at = array_search( $page_id, $ids, true );
		if ( false === $at ) {
			return new WP_Error( 'uptab_page_missing', '这个页签不在了', array( 'status' => 404 ) );
		}

		$swap = ( 'up' === $dir ) ? $at - 1 : $at + 1;
		if ( $swap >= 0 && $swap < count( $ids ) ) {
			$tmp          = $ids[ $at ];
			$ids[ $at ]   = $ids[ $swap ];
			$ids[ $swap ] = $tmp;

			foreach ( $ids as $index => $id ) {
				Uptab_Nav_Store_Context::checked_write( $wpdb->update(
					$table,
					array( 'sort_order' => $index, 'updated_at' => current_time( 'mysql' ) ),
					array( 'id' => $id, 'user_id' => $user_id ),
					array( '%d', '%s' ),
					array( '%d', '%d' )
				) );
			}
		}

		return array( 'pages' => Uptab_Nav_Store_Context::checked_read( self::pages( $user_id ) ) );
	}
}
