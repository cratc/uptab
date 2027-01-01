<?php
/** @internal 磁贴、文件夹、布局和删除恢复；恢复回执与笔记关联在同一事务内完成。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Items {

	/**
	 * 某个用户的全部磁贴，grid 与 dock 都在里面，前端自己按 zone 分。
	 *
	 * 从共享库加过来的那条（source=library），添加时就把标题、链接、图标、
	 * 描述复制进了自家表，之后跟主题两不相干：主题那边改什么都影响不到它，
	 * 它改了也不碰主题。site_id 只留着记「当初从哪一条加过来的」。
	 */
	public static function items( $user_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return array();
		}

		$table = Uptab_Nav_Store_Context::table( 'items' );
		$rows  = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$table} WHERE user_id = %d ORDER BY page_id ASC, zone ASC, sort_order ASC, id ASC",
				$user_id
			),
			ARRAY_A
		);

		$rows = Uptab_Nav_Store_Context::checked_read( $rows );
		$items = array();
		foreach ( (array) $rows as $row ) {
			$items[] = Uptab_Nav_Store_Context::cast_item( $row );
		}

		return Uptab_Nav_Store_Context::attach_library_fields( $items );
	}

	/**
	 * 只要底栏（zone='dock'）那几条。
	 *
	 * 全站渲染 Dock 时用：那里不需要网格磁贴，犯不上把整张 items 拉出来再筛一遍。
	 * 排序与前端一致：sort_order 优先，再按 id。
	 */
	public static function dock_items( $user_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return array();
		}

		$table = Uptab_Nav_Store_Context::table( 'items' );
		$rows  = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$table} WHERE user_id = %d AND zone = 'dock' ORDER BY sort_order ASC, id ASC",
				$user_id
			),
			ARRAY_A
		);

		$rows = Uptab_Nav_Store_Context::checked_read( $rows );
		$items = array();
		foreach ( (array) $rows as $row ) {
			$items[] = Uptab_Nav_Store_Context::cast_item( $row );
		}

		return Uptab_Nav_Store_Context::attach_library_fields( $items );
	}

	/**
	 * 往墙上或底栏加一枚磁贴。
	 *
	 * 共享库来的：复制标题、链接、图标和描述，site_id 保留来源。
	 * 自定义的：标题、链接、图标、底色这些都存自家表，属于用户自己的数据。
	 *
	 * @return array|WP_Error
	 */
	public static function add_item( $user_id, $data ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $data ) {
			return self::add_item_write( $user_id, $data );
		} );
	}

	private static function add_item_write( $user_id, $data ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return new WP_Error( 'uptab_no_user', '用户无效', array( 'status' => 400 ) );
		}

		$zone   = ( isset( $data['zone'] ) && 'dock' === $data['zone'] ) ? 'dock' : 'grid';
		$kind   = Uptab_Nav_Store_Context::pick( isset( $data['kind'] ) ? $data['kind'] : '', array( 'bookmark', 'folder', 'widget' ), 'bookmark' );
		$source = Uptab_Nav_Store_Context::pick( isset( $data['source'] ) ? $data['source'] : '', array( 'library', 'private' ), 'private' );
		if ( 'library' === $source ) $kind = 'bookmark';

		// 底栏只放书签：组件与文件夹都不进。（move_item 里也挡了一道，创建这条路不能漏。）
		if ( 'dock' === $zone && 'bookmark' !== $kind ) {
			return new WP_Error( 'uptab_dock_bookmark_only', '底栏只能放书签', array( 'status' => 400 ) );
		}

		$table  = Uptab_Nav_Store_Context::table( 'items' );
		$limits = Uptab_Nav_Store_Context::limits();

		$total = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d", $user_id )
		) );

		if ( $total >= (int) $limits['items'] ) {
			return new WP_Error( 'uptab_items_full', '磁贴数量已达上限', array( 'status' => 400 ) );
		}
		if ( 'folder' === $kind ) {
			$folders = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d AND kind = 'folder'", $user_id ) ) );
			if ( $folders >= (int) $limits['folders'] ) return new WP_Error( 'uptab_folders_full', '文件夹数量已达上限', array( 'status' => 400 ) );
		}

		if ( 'widget' === $kind ) {
			$widgets = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
				$wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d AND kind = 'widget'", $user_id )
			) );

			if ( $widgets >= (int) $limits['widgets'] ) {
				return new WP_Error( 'uptab_widgets_full', '组件数量已达上限', array( 'status' => 400 ) );
			}
		}

		$page_id = 0;

		if ( 'grid' === $zone ) {
			$page_id = isset( $data['page_id'] ) ? (int) $data['page_id'] : 0;

			if ( ! Uptab_Nav_Store_Context::page_belongs( $user_id, $page_id ) ) {
				return new WP_Error( 'uptab_bad_page', '这个页签不存在', array( 'status' => 400 ) );
			}
		} else {
			$in_dock = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
				$wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d AND zone = 'dock'", $user_id )
			) );

			if ( $in_dock >= (int) $limits['dock'] ) {
				return new WP_Error( 'uptab_dock_full', '底栏已满', array( 'status' => 400 ) );
			}
		}

		$parent_id = (int) ( $data['parent_id'] ?? 0 );
		if ( $parent_id ) {
			$parent = Uptab_Nav_Store_Context::load_row( $user_id, $parent_id );
			if ( ! $parent || 'folder' !== $parent['kind'] || 'grid' !== $zone || 'bookmark' !== $kind || (int) $parent['page_id'] !== $page_id || (int) $parent['parent_id'] !== 0 ) return new WP_Error( 'uptab_bad_parent', '目标文件夹不在当前页签中', array( 'status' => 400 ) );
		}
		$title = '';
		$url   = '';
		$icon  = '';
		$desc  = '';
		$site_id = 0;

		if ( 'library' === $source ) {
			$kind    = 'bookmark';
			$site_id = isset( $data['site_id'] ) ? (int) $data['site_id'] : 0;

			if ( $site_id <= 0 ) {
				return new WP_Error( 'uptab_no_site', '没有指定要添加的网址', array( 'status' => 400 ) );
			}

			$map = Uptab_Nav_Library::lookup( array( $site_id ) );
			if ( ! isset( $map[ $site_id ] ) || '' === $map[ $site_id ]['url'] ) {
				return new WP_Error( 'uptab_site_missing', '共享库里找不到这条网址了', array( 'status' => 400 ) );
			}

			/*
			 * 复制一份带走：标题、链接、图标、描述全存进自己的表，
			 * 从此这条磁贴跟主题没关系了 —— 主题那边改标题、换图标、撤稿，
			 * 都不再影响它；反过来插件也一个字节不写主题。
			 *
			 * 不去重：同一个网址想加几条就加几条（墙上、底栏都算）。
			 * site_id 只留着记「当初是从哪一条加过来的」。
			 */
			$site  = $map[ $site_id ];
			$title = $site['title'];
			$url   = $site['url'];
			$icon  = $site['icon'];
			$desc  = $site['desc'];
		} else {
			$title = Uptab_Nav_Store_Context::text( isset( $data['title'] ) ? $data['title'] : '', 160 );

			if ( '' === $title ) {
				return new WP_Error( 'uptab_no_title', '请填名称', array( 'status' => 400 ) );
			}

			// 组件没有网址：它是个小组件入口，不是一条链接。标题（组件名）仍然要有。
			if ( 'bookmark' === $kind ) {
				$url  = isset( $data['url'] ) ? esc_url_raw( trim( (string) $data['url'] ) ) : '';
				$icon = isset( $data['icon'] ) ? esc_url_raw( trim( (string) $data['icon'] ) ) : '';

				if ( '' === $url ) {
					return new WP_Error( 'uptab_no_url', '请填网址', array( 'status' => 400 ) );
				}
			}
		}

		$payload = Uptab_Nav_Store_Context::clean_payload( isset( $data['payload'] ) ? $data['payload'] : array(), $source, $kind );

		if ( 'widget' === $kind && empty( $payload['widget_type'] ) ) {
			return new WP_Error( 'uptab_no_widget_type', '没有指定组件类型', array( 'status' => 400 ) );
		}

		$w = Uptab_Nav_Store_Context::pick_dimention( isset( $data['w'] ) ? $data['w'] : 1, array( 1, 2, 4 ), 1 );
		$h = Uptab_Nav_Store_Context::pick_dimention( isset( $data['h'] ) ? $data['h'] : 1, array( 1, 2 ), 1 );

		$max = Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
			$wpdb->prepare(
				"SELECT MAX(sort_order) FROM {$table} WHERE user_id = %d AND page_id = %d AND zone = %s AND parent_id = %d",
				$user_id,
				$page_id,
				$zone,
				$parent_id
			)
		) );

		$payload = Uptab_Nav_Store_Context::clean_payload( isset( $data['payload'] ) ? $data['payload'] : array(), $source, $kind );

		// 共享库那条的描述也复制一份带走，之后不再回头读主题。
		if ( '' !== $desc ) {
			$payload['desc'] = Uptab_Nav_Store_Context::text( $desc, 200 );
		}

		$now = current_time( 'mysql' );

		$inserted = $wpdb->insert(
			$table,
			array(
				'user_id'    => $user_id,
				'page_id'    => $page_id,
				'parent_id'  => $parent_id,
				'zone'       => $zone,
				'kind'       => $kind,
				'source'     => $source,
				'site_id'    => $site_id,
				'title'      => $title,
				'url'        => $url,
				'icon'       => $icon,
				'w'          => $w,
				'h'          => $h,
				'pos_x'      => isset( $data['pos_x'] ) && (int) $data['pos_x'] >= 0 ? (int) $data['pos_x'] : -1,
				'pos_y'      => isset( $data['pos_y'] ) && (int) $data['pos_y'] >= 0 ? (int) $data['pos_y'] : -1,
				'sort_order' => ( null === $max ? 0 : ( (int) $max + 1 ) ),
				'payload'    => $payload ? wp_json_encode( $payload ) : '',
				'created_at' => $now,
				'updated_at' => $now,
			),
			array( '%d', '%d', '%d', '%s', '%s', '%s', '%d', '%s', '%s', '%s', '%d', '%d', '%d', '%d', '%d', '%s', '%s', '%s' )
		);

		if ( ! $inserted ) {
			return new WP_Error( 'uptab_insert_failed', '没能保存，请再试一次', array( 'status' => 500 ) );
		}

		$item_id = (int) $wpdb->insert_id;

		$row = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row(
			$wpdb->prepare( "SELECT * FROM {$table} WHERE id = %d AND user_id = %d", $item_id, $user_id ),
			ARRAY_A
		) );

		if ( ! $row ) {
			return new WP_Error( 'uptab_insert_lost', '保存后读不回来，请刷新页面', array( 'status' => 500 ) );
		}

		$one = Uptab_Nav_Store_Context::attach_library_fields( array( Uptab_Nav_Store_Context::cast_item( $row ) ) );

		return $one[0];
	}

	/**
	 * 读取磁贴、文件夹子项及关联笔记的完整快照，所有查询限定当前用户。
	 * 删除事务内可锁定这些行，读取失败时不继续删除。
	 *
	 * @return array|WP_Error { items, notes }
	 */
	public static function item_snapshot( $user_id, $item_id, $lock = false ) {
		global $wpdb;
		$user_id = (int) $user_id;
		$item_id = (int) $item_id;
		$table = Uptab_Nav_Store_Context::table( 'items' );
		$suffix = $lock ? ' FOR UPDATE' : '';
		$row = $wpdb->get_row( $wpdb->prepare(
			"SELECT * FROM {$table} WHERE id = %d AND user_id = %d" . $suffix, $item_id, $user_id
		), ARRAY_A );
		if ( $wpdb->last_error ) {
			return new WP_Error( 'uptab_snapshot_failed', '没能读取删除快照', array( 'status' => 500 ) );
		}
		if ( ! $row ) {
			return new WP_Error( 'uptab_item_missing', '这枚磁贴不在了', array( 'status' => 404 ) );
		}
		$rows = array( $row );
		if ( 'folder' === $row['kind'] ) {
			$children = $wpdb->get_results( $wpdb->prepare(
				"SELECT * FROM {$table} WHERE user_id = %d AND parent_id = %d ORDER BY sort_order, id" . $suffix,
				$user_id, $item_id
			), ARRAY_A );
			if ( $wpdb->last_error ) {
				return new WP_Error( 'uptab_snapshot_failed', '没能读取文件夹快照', array( 'status' => 500 ) );
			}
			$rows = array_merge( $rows, $children );
		}
		$ids = array_map( 'intval', array_column( $rows, 'id' ) );
		$holes = implode( ',', array_fill( 0, count( $ids ), '%d' ) );
		$notes_table = Uptab_Nav_Store_Context::table( 'notes' );
		$notes = $wpdb->get_results( $wpdb->prepare(
			"SELECT * FROM {$notes_table} WHERE user_id = %d AND item_id IN ({$holes}) ORDER BY item_id, sort_order, id" . $suffix,
			array_merge( array( $user_id ), $ids )
		), ARRAY_A );
		if ( $wpdb->last_error ) {
			return new WP_Error( 'uptab_snapshot_failed', '没能读取笔记快照，尚未删除', array( 'status' => 500 ) );
		}
		return array(
			'items' => Uptab_Nav_Store_Context::attach_library_fields( array_map( array( 'Uptab_Nav_Store_Context', 'cast_item' ), $rows ) ),
			'notes' => array_map( array( 'Uptab_Nav_Store_Context', 'cast_note' ), $notes ),
		);
	}

	/** 删除磁贴及关联数据，返回完整快照、已删除 ID 和重新排序的同组磁贴。 */
	public static function delete_item( $user_id, $item_id ) {
		global $wpdb;
		$transactional = Uptab_Nav_Store_Context::require_transactions();
		if ( is_wp_error( $transactional ) ) return $transactional;
		if ( false === $wpdb->query( 'START TRANSACTION' ) ) {
			return new WP_Error( 'uptab_delete_failed', '没能开始删除，请重试', array( 'status' => 500 ) );
		}
		$locked = $wpdb->get_var( $wpdb->prepare( "SELECT ID FROM {$wpdb->users} WHERE ID = %d FOR UPDATE", (int) $user_id ) );
		if ( ! $locked || $wpdb->last_error ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'uptab_delete_failed', '没能确认删除用户', array( 'status' => 500, 'outcome' => 'failed' ) );
		}
		$snapshot = self::item_snapshot( $user_id, $item_id, true );
		if ( is_wp_error( $snapshot ) ) {
			$wpdb->query( 'ROLLBACK' );
			return $snapshot;
		}
		$row = $snapshot['items'][0];
		$removed = array_column( $snapshot['items'], 'id' );
		$table = Uptab_Nav_Store_Context::table( 'items' );
		$holes = implode( ',', array_fill( 0, count( $removed ), '%d' ) );
		$deleted = $wpdb->query( $wpdb->prepare(
			"DELETE FROM {$table} WHERE user_id = %d AND id IN ({$holes})",
			array_merge( array( (int) $user_id ), $removed )
		) );
		if ( count( $removed ) !== $deleted || false === Uptab_Nav_Store_Context::purge_notes( $user_id, $removed ) ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'uptab_delete_failed', '没能完整删除，请重试', array( 'status' => 500 ) );
		}
		$order = self::rewrite_group_order( $user_id, $row['page_id'], $row['zone'], $row['parent_id'] );
		if ( is_wp_error( $order ) ) {
			$wpdb->query( 'ROLLBACK' );
			return $order;
		}
		$items = array();
		foreach ( $order as $id ) {
			$item = Uptab_Nav_Store_Context::fresh_item( $user_id, $id );
			if ( ! $item ) {
				$wpdb->query( 'ROLLBACK' );
				return new WP_Error( 'uptab_delete_failed', '删除后无法读取结果，请重试', array( 'status' => 500 ) );
			}
			$items[] = $item;
		}
		try { Uptab_Nav_Operations::advance( $user_id ); } catch ( Throwable $error ) { $wpdb->query( 'ROLLBACK' ); return new WP_Error( 'uptab_write_failed', '无法记录数据版本', array( 'status' => 500, 'outcome' => 'failed' ) ); }
		if ( false === $wpdb->query( 'COMMIT' ) ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'uptab_delete_failed', '删除结果未确认，请重试', array( 'status' => 500 ) );
		}
		return array( 'item' => $row, 'removed' => $removed, 'snapshot' => $snapshot, 'items' => $items );
	}

	/** 恢复时按原位置插入，并检查每条排序写入的结果。 */
	private static function rewrite_group_order( $user_id, $page, $zone, $parent, $insertions = array() ) {
		global $wpdb;
		$table = Uptab_Nav_Store_Context::table( 'items' );
		$ids = $wpdb->get_col( $wpdb->prepare(
			"SELECT id FROM {$table} WHERE user_id = %d AND page_id = %d AND zone = %s AND parent_id = %d ORDER BY sort_order, id",
			(int) $user_id, (int) $page, $zone, (int) $parent
		) );
		if ( $wpdb->last_error ) {
			return new WP_Error( 'uptab_order_failed', '没能读取排序', array( 'status' => 500 ) );
		}
		$ids = array_values( array_diff( array_map( 'intval', $ids ), array_keys( $insertions ) ) );
		asort( $insertions, SORT_NUMERIC );
		foreach ( $insertions as $id => $position ) {
			array_splice( $ids, max( 0, min( count( $ids ), (int) $position ) ), 0, array( (int) $id ) );
		}
		foreach ( $ids as $index => $id ) {
			if ( false === $wpdb->update( $table, array( 'sort_order' => $index ),
				array( 'id' => $id, 'user_id' => (int) $user_id ), array( '%d' ), array( '%d', '%d' )
			) ) {
				return new WP_Error( 'uptab_order_failed', '没能保存排序', array( 'status' => 500 ) );
			}
		}
		return $ids;
	}

	/**
	 * 移动一枚磁贴：换页、换区域、进文件夹、排位置。
	 *
	 * 位置用「插到谁前面」表示（before_id，0 表示排到末尾），后端把整组重排一遍，
	 * 前端不用自己算 sort_order，也就不会算错。
	 *
	 * 规矩：
	 *   - 底栏只放书签，且不进文件夹；
	 *   - 文件夹不能塞进文件夹（不套娃）；
	 *   - 文件夹换页时，里面的书签跟着走；
	 *   - 把最后一枚书签从文件夹里拖走，空文件夹自动解散。
	 *
	 * @return array|WP_Error { item, items, removed }
	 */
	public static function move_item( $user_id, $item_id, $args ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $item_id, $args ) {
			return self::move_item_write( $user_id, $item_id, $args );
		} );
	}

	private static function move_item_write( $user_id, $item_id, $args ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$item_id = (int) $item_id;

		if ( $user_id <= 0 || $item_id <= 0 ) {
			return new WP_Error( 'uptab_bad_item', '没有指定要移动的磁贴', array( 'status' => 400 ) );
		}

		$table = Uptab_Nav_Store_Context::table( 'items' );
		$row   = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $item_id ) );

		if ( ! $row ) {
			return new WP_Error( 'uptab_item_missing', '这枚磁贴不在了', array( 'status' => 404 ) );
		}

		$kind     = (string) $row['kind'];
		$old_page = (int) $row['page_id'];
		$old_zone = (string) $row['zone'];
		$old_par  = (int) $row['parent_id'];

		$args = is_array( $args ) ? $args : array();

		$zone   = Uptab_Nav_Store_Context::pick( isset( $args['zone'] ) ? $args['zone'] : $old_zone, array( 'grid', 'dock' ), $old_zone );
		$page   = isset( $args['page_id'] ) ? (int) $args['page_id'] : $old_page;
		$parent = isset( $args['parent_id'] ) ? (int) $args['parent_id'] : $old_par;
		$before = isset( $args['before_id'] ) ? (int) $args['before_id'] : 0;

		if ( 'dock' === $zone ) {
			if ( 'bookmark' !== $kind ) {
				return new WP_Error( 'uptab_dock_bookmark_only', '底栏只能放书签', array( 'status' => 400 ) );
			}
			if ( 'dock' !== $old_zone ) {
				$in_dock = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d AND zone = 'dock'", $user_id ) ) );
				if ( $in_dock >= (int) Uptab_Nav_Store_Context::limits()['dock'] ) return new WP_Error( 'uptab_dock_full', '底栏已满', array( 'status' => 400 ) );
			}

			$page   = 0;
			$parent = 0;
		} else {
			if ( ! Uptab_Nav_Store_Context::page_belongs( $user_id, $page ) ) {
				return new WP_Error( 'uptab_bad_page', '这个页签不存在', array( 'status' => 400 ) );
			}

			if ( $parent > 0 ) {
				if ( 'bookmark' !== $kind ) {
					return new WP_Error( 'uptab_no_nest', '文件夹里不能再放文件夹', array( 'status' => 400 ) );
				}

				$folder = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $parent ) );

				if ( ! $folder || 'folder' !== (string) $folder['kind'] || 'grid' !== $folder['zone'] || (int) $folder['parent_id'] ) {
					return new WP_Error( 'uptab_bad_folder', '这个文件夹不在了', array( 'status' => 400 ) );
				}

				$page = (int) $folder['page_id'];
			}
		}

		if ( $page === $old_page && $zone === $old_zone && $parent === $old_par && ( $before <= 0 || $before === $item_id ) ) {
			return array(
				'item'    => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::fresh_item( $user_id, $item_id ) ),
				'items'   => array(),
				'removed' => array(),
			);
		}

		$now = current_time( 'mysql' );

		$fields  = array(
			'page_id'    => $page,
			'zone'       => $zone,
			'parent_id'  => $parent,
			'updated_at' => $now,
		);
		$formats = array( '%d', '%s', '%d', '%s' );

		// 换了页、换了区、进了文件夹：自由布局的格坐标就不作数了，
		// 清成「没定位过」，新位置自己按顺序铺到空位去。
		if ( $page !== $old_page || $zone !== $old_zone || $parent !== $old_par ) {
			$fields['pos_x'] = -1;
			$fields['pos_y'] = -1;
			$formats[]       = '%d';
			$formats[]       = '%d';
		}

		Uptab_Nav_Store_Context::checked_write( $wpdb->update(
			$table,
			$fields,
			array( 'id' => $item_id, 'user_id' => $user_id ),
			$formats,
			array( '%d', '%d' )
		) );

		// 文件夹换页或换区域，里面的书签一起搬。
		if ( 'folder' === $kind && ( $page !== $old_page || $zone !== $old_zone ) ) {
			Uptab_Nav_Store_Context::checked_write( $wpdb->update(
				$table,
				array( 'page_id' => $page, 'zone' => $zone, 'updated_at' => $now ),
				array( 'parent_id' => $item_id, 'user_id' => $user_id ),
				array( '%d', '%s', '%s' ),
				array( '%d', '%d' )
			) );
		}

		Uptab_Nav_Store_Context::normalize_group( $user_id, $page, $zone, $parent, $item_id, $before );

		$removed = array();

		if ( $old_page !== $page || $old_zone !== $zone || $old_par !== $parent ) {
			Uptab_Nav_Store_Context::normalize_group( $user_id, $old_page, $old_zone, $old_par );
			if ( $old_par > 0 ) {
				// 从文件夹里搬走了。空了就解散，不留空壳。
				if ( 0 === Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::count_children( $user_id, $old_par ) ) ) {
					Uptab_Nav_Store_Context::checked_write( $wpdb->delete( $table, array( 'id' => $old_par, 'user_id' => $user_id ), array( '%d', '%d' ) ) );
					$removed[] = $old_par;
					Uptab_Nav_Store_Context::normalize_group( $user_id, $old_page, 'grid', 0 );
				}
			}
		}

		$changed = array_merge(
			Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::group_items( $user_id, $page, $zone, $parent ) ),
			Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::group_items( $user_id, $old_page, $old_zone, $old_par ) ),
			'folder' === $kind ? Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::group_items( $user_id, $page, 'grid', $item_id ) ) : array(),
			$removed ? Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::group_items( $user_id, $old_page, 'grid', 0 ) ) : array()
		);
		$by_id = array();
		foreach ( $changed as $one ) $by_id[ $one['id'] ] = $one;
		return array(
			'item'    => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::fresh_item( $user_id, $item_id ) ),
			'items'   => array_values( $by_id ),
			'removed' => $removed,
		);
	}

	/* ---------- 自由布局（页面布局模式＝自由） ---------- */

	/**
	 * 本页顶层磁贴的自由布局底稿：id / w / h / pos_x / pos_y / sort_order。
	 * 按 sort_order 排好，铺位与推挤都以这个顺序为准。
	 */
	private static function free_group( $user_id, $page ) {
		global $wpdb;

		$table = Uptab_Nav_Store_Context::table( 'items' );

		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT id, w, h, pos_x, pos_y, sort_order FROM {$table}
				 WHERE user_id = %d AND page_id = %d AND zone = 'grid' AND parent_id = 0
				 ORDER BY sort_order ASC, id ASC",
				$user_id,
				$page
			),
			ARRAY_A
		);

		$out = array();

		foreach ( (array) $rows as $row ) {
			$out[] = array(
				'id'   => (int) $row['id'],
				'w'    => max( 1, (int) $row['w'] ),
				'h'    => max( 1, (int) $row['h'] ),
				'x'    => (int) $row['pos_x'],
				'y'    => (int) $row['pos_y'],
				'sort' => (int) $row['sort_order'],
			);
		}

		return $out;
	}

	/** 两块矩形是否相撞。x/y 是左上角格号，默认 -1 表示「还没定位过」。 */
	private static function hits_any( $x, $y, $w, $h, $placed ) {
		foreach ( $placed as $one ) {
			if (
				$x < $one['x'] + $one['w'] && $one['x'] < $x + $w &&
				$y < $one['y'] + $one['h'] && $one['y'] < $y + $h
			) {
				return true;
			}
		}

		return false;
	}

	/**
	 * 从 ( $sx, $sy ) 起，按「从左到右、从上到下」找第一块放得下 w×h 的空地。
	 * $cols 是一行能放几格，放不下的换行。
	 */
	private static function first_free( $sx, $sy, $w, $h, $placed, $cols ) {
		$cols = max( 1, (int) $cols );
		$w    = max( 1, (int) $w );
		$h    = max( 1, (int) $h );
		$sx   = max( 0, min( (int) $sx, max( 0, $cols - $w ) ) );
		$sy   = max( 0, (int) $sy );

		// 上限只是防呆：真排不下就摞到最后一行下面，不会转死。
		for ( $y = $sy; $y < $sy + 200; $y++ ) {
			$x0 = ( $y === $sy ) ? $sx : 0;

			for ( $x = $x0; $x + $w <= $cols; $x++ ) {
				if ( ! self::hits_any( $x, $y, $w, $h, $placed ) ) {
					return array( $x, $y );
				}
			}
		}

		return array( 0, $sy + count( $placed ) );
	}

	/**
	 * 按顺序铺一遍位：原来有坐标又不撞的留在原地，
	 * 其余（没定位过的、越界的、撞上的）塞进第一块空地。
	 *
	 * 既是「第一次切到自由模式」的底稿，也是推挤的起点。
	 */
	private static function layout_free( $list, $cols ) {
		$cols = max( 1, (int) $cols );
		$out  = array();

		foreach ( $list as $one ) {
			$has = ( (int) $one['x'] >= 0 && (int) $one['y'] >= 0 );

			if (
				$has &&
				(int) $one['x'] + (int) $one['w'] <= $cols &&
				! self::hits_any( (int) $one['x'], (int) $one['y'], $one['w'], $one['h'], $out )
			) {
				$one['x'] = (int) $one['x'];
				$one['y'] = (int) $one['y'];
			} else {
				$spot     = self::first_free( 0, 0, $one['w'], $one['h'], $out, $cols );
				$one['x'] = $spot[0];
				$one['y'] = $spot[1];
			}

			$out[] = $one;
		}

		return $out;
	}

	/**
	 * 把 $moving 插到目标位置，其余磁贴依次「占上一个的旧槽位」——
	 * 也就是拖动排序里那个「原来的图标后移一位腾位置」。
	 *
	 * 槽位表 = 本页所有磁贴**原来的格坐标**按「从左到右、从上到下」排的序列。
	 * 空档（洞）不在槽位表里，所以换顺序只换「谁占哪个槽」，洞还是洞。
	 *
	 * $k 是目标格序号（y * cols + x），决定插到第几枚磁贴前面。
	 */
	private static function push_layout( $base, $moving_id, $k, $cols ) {
		$cols = max( 1, (int) $cols );

		$by_xy = function ( $a, $b ) use ( $cols ) {
			$sa = (int) $a['y'] * $cols + (int) $a['x'];
			$sb = (int) $b['y'] * $cols + (int) $b['x'];

			return $sa - $sb;
		};

		$moving = null;
		$rest   = array();

		foreach ( $base as $one ) {
			if ( (int) $one['id'] === (int) $moving_id ) {
				$moving = $one;
			} else {
				$rest[] = $one;
			}
		}

		if ( ! $moving ) {
			return $base;
		}

		// 槽位：全员原坐标，按 row-major 排。
		$slots = $base;
		usort( $slots, $by_xy );

		$slot_xy = array();
		foreach ( $slots as $one ) {
			$slot_xy[] = array( (int) $one['x'], (int) $one['y'] );
		}

		// 其余磁贴也按 row-major 排，插入点才找得准。
		usort( $rest, $by_xy );

		$idx = count( $rest );

		foreach ( $rest as $i => $one ) {
			if ( ( (int) $one['y'] * $cols + (int) $one['x'] ) >= (int) $k ) {
				$idx = $i;
				break;
			}
		}

		array_splice( $rest, $idx, 0, array( $moving ) );

		// 新顺序依次占旧槽位。
		foreach ( $rest as $i => $one ) {
			if ( isset( $slot_xy[ $i ] ) ) {
				$rest[ $i ]['x'] = $slot_xy[ $i ][0];
				$rest[ $i ]['y'] = $slot_xy[ $i ][1];
			}
		}

		return $rest;
	}

	/** 把铺位/推挤的结果写回库（只写位置真变了的）。 */
	private static function save_free( $user_id, $placed, $before ) {
		global $wpdb;

		$table = Uptab_Nav_Store_Context::table( 'items' );
		$now   = current_time( 'mysql' );
		$old   = array();

		foreach ( (array) $before as $one ) {
			$old[ (int) $one['id'] ] = array( (int) $one['x'], (int) $one['y'] );
		}

		foreach ( $placed as $one ) {
			$id = (int) $one['id'];
			$nx = (int) $one['x'];
			$ny = (int) $one['y'];

			if ( isset( $old[ $id ] ) && $old[ $id ][0] === $nx && $old[ $id ][1] === $ny ) {
				continue;
			}

			Uptab_Nav_Store_Context::checked_write( $wpdb->update(
				$table,
				array( 'pos_x' => $nx, 'pos_y' => $ny, 'updated_at' => $now ),
				array( 'id' => $id, 'user_id' => $user_id ),
				array( '%d', '%d', '%s' ),
				array( '%d', '%d' )
			) );
		}
	}

	/**
	 * 给一页铺一遍自由布局的位（第一次切到自由模式、或列数变了重排时用）。
	 *
	 * @return array|WP_Error { items }
	 */
	public static function layout_page( $user_id, $page, $cols ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $page, $cols ) {
			return self::layout_page_write( $user_id, $page, $cols );
		} );
	}

	private static function layout_page_write( $user_id, $page, $cols ) {
		$user_id = (int) $user_id;
		$page    = (int) $page;

		if ( $user_id <= 0 || $page <= 0 || ! Uptab_Nav_Store_Context::page_belongs( $user_id, $page ) ) {
			return new WP_Error( 'uptab_bad_page', '这个页签不存在', array( 'status' => 400 ) );
		}

		$list   = Uptab_Nav_Store_Context::checked_read( self::free_group( $user_id, $page ) );
		$placed = self::layout_free( $list, max( 1, (int) $cols ) );

		self::save_free( $user_id, $placed, $list );

		return array( 'items' => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::group_items( $user_id, $page, 'grid', 0 ) ) );
	}

	/**
	 * 把一枚磁贴放到指定格，压到的往后挤（自由模式下的拖拽落库口）。
	 *
	 * 紧凑模式不走这里 —— 紧凑按 sort_order 流式排，用 move_item。
	 *
	 * @return array|WP_Error { item, items }
	 */
	public static function place_item( $user_id, $item_id, $x, $y, $cols ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $item_id, $x, $y, $cols ) {
			return self::place_item_write( $user_id, $item_id, $x, $y, $cols );
		} );
	}

	private static function place_item_write( $user_id, $item_id, $x, $y, $cols ) {
		$user_id = (int) $user_id;
		$item_id = (int) $item_id;

		if ( $user_id <= 0 || $item_id <= 0 ) {
			return new WP_Error( 'uptab_bad_item', '没有指定要移动的磁贴', array( 'status' => 400 ) );
		}

		$row = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $item_id ) );

		if ( ! $row ) {
			return new WP_Error( 'uptab_item_missing', '这枚磁贴不在了', array( 'status' => 404 ) );
		}

		if ( 'grid' !== (string) $row['zone'] || (int) $row['parent_id'] > 0 ) {
			return new WP_Error( 'uptab_not_grid', '只有墙面上的磁贴能自由摆放', array( 'status' => 400 ) );
		}

		$page   = (int) $row['page_id'];
		$cols   = max( 1, (int) $cols );
		$list   = Uptab_Nav_Store_Context::checked_read( self::free_group( $user_id, $page ) );
		$base   = self::layout_free( $list, $cols );
		$k      = max( 0, (int) $y ) * $cols + max( 0, (int) $x );
		$placed = self::push_layout( $base, $item_id, $k, $cols );

		self::save_free( $user_id, $placed, $base );

		return array(
			'item'  => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::fresh_item( $user_id, $item_id ) ),
			'items' => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::group_items( $user_id, $page, 'grid', 0 ) ),
		);
	}

	/**
	 * 两枚书签重合，建一个 1×1 的文件夹，把两枚装进去。
	 *
	 * 只在「同一页、都在墙面上、都不是文件夹」时才成立；别的组合直接拒，前端也不用兜底。
	 *
	 * @return array|WP_Error { folder, items, removed }
	 */
	public static function create_folder( $user_id, $a_id, $b_id ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $a_id, $b_id ) {
			return self::create_folder_write( $user_id, $a_id, $b_id );
		} );
	}

	private static function create_folder_write( $user_id, $a_id, $b_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$a_id    = (int) $a_id;
		$b_id    = (int) $b_id;

		if ( $user_id <= 0 || $a_id <= 0 || $b_id <= 0 || $a_id === $b_id ) {
			return new WP_Error( 'uptab_bad_folder_pair', '要选两个书签', array( 'status' => 400 ) );
		}

		$table = Uptab_Nav_Store_Context::table( 'items' );
		$a     = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $a_id ) );
		$b     = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $b_id ) );

		if ( ! $a || ! $b ) {
			return new WP_Error( 'uptab_item_missing', '有书签不在了', array( 'status' => 404 ) );
		}

		foreach ( array( $a, $b ) as $one ) {
			$ok = 'bookmark' === (string) $one['kind']
				&& 'grid' === (string) $one['zone']
				&& 0 === (int) $one['parent_id'];

			if ( ! $ok ) {
				return new WP_Error( 'uptab_folder_needs_two', '只能在两个书签之间新建文件夹', array( 'status' => 400 ) );
			}
		}

		if ( (int) $a['page_id'] !== (int) $b['page_id'] ) {
			return new WP_Error( 'uptab_folder_cross_page', '两个书签不在同一页', array( 'status' => 400 ) );
		}

		$limits  = Uptab_Nav_Store_Context::limits();
		$total = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d", $user_id ) ) );
		if ( $total >= (int) $limits['items'] ) return new WP_Error( 'uptab_items_full', '磁贴数量已达上限', array( 'status' => 400 ) );
		$folders = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var(
			$wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id = %d AND kind = 'folder'", $user_id )
		) );

		if ( $folders >= (int) $limits['folders'] ) {
			return new WP_Error( 'uptab_folders_full', '文件夹数量已达上限', array( 'status' => 400 ) );
		}

		$page = (int) $a['page_id'];
		$now  = current_time( 'mysql' );

		$inserted = $wpdb->insert(
			$table,
			array(
				'user_id'    => $user_id,
				'page_id'    => $page,
				'parent_id'  => 0,
				'zone'       => 'grid',
				'kind'       => 'folder',
				'source'     => 'private',
				'site_id'    => 0,
				'title'      => '文件夹',
				'url'        => '',
				'icon'       => '',
				'w'          => 1,
				'h'          => 1,
				'sort_order' => (int) $a['sort_order'],
				'payload'    => '',
				'created_at' => $now,
				'updated_at' => $now,
			),
			array( '%d', '%d', '%d', '%s', '%s', '%s', '%d', '%s', '%s', '%s', '%d', '%d', '%d', '%s', '%s', '%s' )
		);

		if ( ! $inserted ) {
			return new WP_Error( 'uptab_insert_failed', '没能建文件夹，请再试一次', array( 'status' => 500 ) );
		}

		$folder_id = (int) $wpdb->insert_id;

		Uptab_Nav_Store_Context::checked_write( $wpdb->update(
			$table,
			array( 'parent_id' => $folder_id, 'sort_order' => 0, 'pos_x' => -1, 'pos_y' => -1, 'updated_at' => $now ),
			array( 'id' => $a_id, 'user_id' => $user_id ),
			array( '%d', '%d', '%d', '%d', '%s' ),
			array( '%d', '%d' )
		) );

		Uptab_Nav_Store_Context::checked_write( $wpdb->update(
			$table,
			array( 'parent_id' => $folder_id, 'sort_order' => 1, 'pos_x' => -1, 'pos_y' => -1, 'updated_at' => $now ),
			array( 'id' => $b_id, 'user_id' => $user_id ),
			array( '%d', '%d', '%d', '%d', '%s' ),
			array( '%d', '%d' )
		) );

		Uptab_Nav_Store_Context::normalize_group( $user_id, $page, 'grid', 0 );

		return array(
			'folder'  => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::fresh_item( $user_id, $folder_id ) ),
			'items'   => array( Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::fresh_item( $user_id, $a_id ) ), Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::fresh_item( $user_id, $b_id ) ) ),
			'removed' => array(),
		);
	}

	/**
	 * 解散文件夹：里面的书签回到所在页，外框去掉。
	 *
	 * @return array|WP_Error { items, removed }
	 */
	public static function dissolve_folder( $user_id, $folder_id ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $folder_id ) {
			return self::dissolve_folder_write( $user_id, $folder_id );
		} );
	}

	private static function dissolve_folder_write( $user_id, $folder_id ) {
		global $wpdb;

		$user_id   = (int) $user_id;
		$folder_id = (int) $folder_id;

		if ( $user_id <= 0 || $folder_id <= 0 ) {
			return new WP_Error( 'uptab_bad_folder', '没有指定文件夹', array( 'status' => 400 ) );
		}

		$folder = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $folder_id ) );

		if ( ! $folder || 'folder' !== (string) $folder['kind'] ) {
			return new WP_Error( 'uptab_folder_missing', '这个文件夹不在了', array( 'status' => 404 ) );
		}

		$table  = Uptab_Nav_Store_Context::table( 'items' );
		$page   = (int) $folder['page_id'];
		$at     = (int) $folder['sort_order'];
		$now    = current_time( 'mysql' );
		$kids   = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col(
			$wpdb->prepare(
				"SELECT id FROM {$table} WHERE user_id = %d AND parent_id = %d ORDER BY sort_order ASC, id ASC",
				$user_id,
				$folder_id
			)
		) );
		$count  = count( (array) $kids );

		// 页面上排在它后面的往后退，给子书签腾出位置。
		if ( $count > 0 ) {
			Uptab_Nav_Store_Context::checked_write( $wpdb->query(
				$wpdb->prepare(
					"UPDATE {$table} SET sort_order = sort_order + %d
					 WHERE user_id = %d AND page_id = %d AND zone = 'grid' AND parent_id = 0 AND sort_order >= %d",
					$count,
					$user_id,
					$page,
					$at
				)
			) );

			foreach ( (array) $kids as $index => $kid_id ) {
				Uptab_Nav_Store_Context::checked_write( $wpdb->update(
					$table,
					array( 'parent_id' => 0, 'zone' => 'grid', 'page_id' => $page, 'sort_order' => $at + $index, 'pos_x' => -1, 'pos_y' => -1, 'updated_at' => $now ),
					array( 'id' => (int) $kid_id, 'user_id' => $user_id ),
					array( '%d', '%s', '%d', '%d', '%d', '%d', '%s' ),
					array( '%d', '%d' )
				) );
			}
		}

		Uptab_Nav_Store_Context::checked_write( $wpdb->delete( $table, array( 'id' => $folder_id, 'user_id' => $user_id ), array( '%d', '%d' ) ) );
		Uptab_Nav_Store_Context::normalize_group( $user_id, $page, 'grid', 0 );

		return array(
			'items'   => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::group_items( $user_id, $page, 'grid', 0 ) ),
			'removed' => array( $folder_id ),
		);
	}

	/**
	 * 改一枚磁贴：尺寸、标题、网址、图标、外观。
	 *
	 * 不论来源都放开。从共享库加来的那条在添加时就复制了一份自己的副本，
	 * 跟主题两不相干，改它不碰主题，主题也管不着它。
	 *
	 * @return array|WP_Error { item }
	 */
	public static function update_item( $user_id, $item_id, $data ) {
		return Uptab_Nav_Store_Context::atomic_write( $user_id, function () use ( $user_id, $item_id, $data ) {
			return self::update_item_write( $user_id, $item_id, $data );
		} );
	}

	private static function update_item_write( $user_id, $item_id, $data ) {
		global $wpdb;

		$user_id = (int) $user_id;
		$item_id = (int) $item_id;

		if ( $user_id <= 0 || $item_id <= 0 ) {
			return new WP_Error( 'uptab_bad_item', '没有指定磁贴', array( 'status' => 400 ) );
		}

		$row = Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::load_row( $user_id, $item_id ) );
		if ( ! $row ) {
			return new WP_Error( 'uptab_item_missing', '这枚磁贴不在了', array( 'status' => 404 ) );
		}

		$data    = is_array( $data ) ? $data : array();
		$source  = (string) $row['source'];

		$fields  = array();
		$formats = array();

		if ( isset( $data['w'] ) ) {
			$fields['w'] = Uptab_Nav_Store_Context::pick_dimention( $data['w'], array( 1, 2, 4 ), (int) $row['w'] );
			$formats[]   = '%d';
		}

		if ( isset( $data['h'] ) ) {
			$fields['h'] = Uptab_Nav_Store_Context::pick_dimention( $data['h'], array( 1, 2 ), (int) $row['h'] );
			$formats[]   = '%d';
		}

		// 不论来源都放开（见函数头注释）。
		if ( isset( $data['title'] ) ) {
			$title = Uptab_Nav_Store_Context::text( $data['title'], 160 );
			if ( '' === $title ) {
				return new WP_Error( 'uptab_no_title', '请填名称', array( 'status' => 400 ) );
			}
			$fields['title'] = $title;
			$formats[]       = '%s';
		}

		if ( isset( $data['url'] ) ) {
			$url = esc_url_raw( trim( (string) $data['url'] ) );
			if ( '' === $url ) {
				return new WP_Error( 'uptab_no_url', '请填网址', array( 'status' => 400 ) );
			}
			$fields['url'] = $url;
			$formats[]     = '%s';
		}

		if ( isset( $data['icon'] ) ) {
			$fields['icon'] = esc_url_raw( trim( (string) $data['icon'] ) );
			$formats[]      = '%s';
		}

		if ( isset( $data['payload'] ) ) {
			$payload           = Uptab_Nav_Store_Context::clean_payload( $data['payload'], $source, (string) $row['kind'] );
			if ( 'widget' === $row['kind'] && empty( $payload['widget_type'] ) ) return new WP_Error( 'uptab_no_widget_type', '没有指定组件类型', array( 'status' => 400 ) );
			if ( 'note' !== ( $payload['widget_type'] ?? '' ) && Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Notes::notes( $user_id, $item_id ) ) ) return new WP_Error( 'uptab_bad_note', '仍有笔记关联，不能更换组件类型', array( 'status' => 400 ) );
			$fields['payload'] = $payload ? wp_json_encode( $payload ) : '';
			$formats[]         = '%s';
		}

		if ( $fields ) {
			$fields['updated_at'] = current_time( 'mysql' );
			$formats[]            = '%s';

			if ( false === $wpdb->update( Uptab_Nav_Store_Context::table( 'items' ), $fields, array( 'id' => $item_id, 'user_id' => $user_id ), $formats, array( '%d', '%d' ) ) ) {
				return new WP_Error( 'uptab_item_failed', '磁贴未保存，请重试', array( 'status' => 500, 'outcome' => 'failed' ) );
			}
		}

		return array( 'item' => Uptab_Nav_Store_Context::checked_read( Uptab_Nav_Store_Context::fresh_item( $user_id, $item_id ) ) );
	}

	/**
	 * 恢复一批被删掉的磁贴（撤销用）。
	 *
	 * 前端把删之前存下的整行发回来，这里按原样子插回去，父级靠旧 id 重新牵上。
	 * 笔记与磁贴一起恢复；缺页、写入或排序失败时整批回滚。
	 *
	 * @return array|WP_Error { items, restored, notes }
	 */
	public static function restore_items( $user_id, $rows, $notes = array(), $request_id = '' ) {
		global $wpdb;
		$user_id = (int) $user_id;
		if ( $user_id <= 0 || ! is_array( $rows ) || ! $rows || ! is_array( $notes ) ) {
			return new WP_Error( 'uptab_bad_restore', '没有有效的恢复快照', array( 'status' => 400 ) );
		}
		if ( ! is_string( $request_id ) || ( '' !== $request_id && ! preg_match( '/^[a-zA-Z0-9_-]{16,80}$/', $request_id ) ) ) {
			return new WP_Error( 'uptab_bad_restore', '恢复请求标识无效', array( 'status' => 400 ) );
		}
		$transactional = Uptab_Nav_Store_Context::require_transactions( '' !== $request_id );
		if ( is_wp_error( $transactional ) ) return $transactional;
		if ( false === $wpdb->query( 'START TRANSACTION' ) ) {
			return new WP_Error( 'uptab_restore_failed', '没能开始恢复，请重试', array( 'status' => 500 ) );
		}
		$fail = function ( $code, $message, $status = 500 ) use ( $wpdb ) {
			$wpdb->query( 'ROLLBACK' );
			return new WP_Error( $code, $message, array( 'status' => $status ) );
		};

		// 同一用户的恢复串行执行，响应丢失后的相同请求复用已保存的 ID。
		$locked = $wpdb->get_var( $wpdb->prepare( "SELECT ID FROM {$wpdb->users} WHERE ID = %d FOR UPDATE", $user_id ) );
		if ( ! $locked ) {
			return $fail( 'uptab_restore_failed', '没能确认恢复用户' );
		}
		$receipts = array();
		$fingerprint = hash( 'sha256', wp_json_encode( array( $rows, $notes ) ) );
		if ( '' !== $request_id ) {
			$stored = $wpdb->get_var( $wpdb->prepare(
				"SELECT meta_value FROM {$wpdb->usermeta} WHERE user_id = %d AND meta_key = %s LIMIT 1",
				$user_id, '_uptab_restore_receipts'
			) );
			if ( $wpdb->last_error ) return $fail( 'uptab_restore_failed', '没能确认上次恢复结果' );
			$receipts = $stored ? maybe_unserialize( $stored ) : array();
			$receipts = is_array( $receipts ) ? array_filter( $receipts, function ( $receipt ) {
				return is_array( $receipt ) && isset( $receipt['expires'] ) && $receipt['expires'] > time();
			} ) : array();
			if ( isset( $receipts[ $request_id ] ) ) {
				$receipt = $receipts[ $request_id ];
				if ( $receipt['fingerprint'] !== $fingerprint ) {
					return $fail( 'uptab_restore_conflict', '此恢复请求已用于其他快照', 409 );
				}
				$result = self::read_restore_receipt( $user_id, $receipt );
				if ( is_wp_error( $result ) ) {
					$wpdb->query( 'ROLLBACK' );
					return $result;
				}
				if ( false === $wpdb->query( 'COMMIT' ) ) return $fail( 'uptab_restore_failed', '恢复结果未确认' );
				return $result;
			}
		}

		$table = Uptab_Nav_Store_Context::table( 'items' );
		$notes_table = Uptab_Nav_Store_Context::table( 'notes' );
		$limits = Uptab_Nav_Store_Context::limits();
		$by_id = array();
		$added = array( 'items' => count( $rows ), 'folders' => 0, 'widgets' => 0, 'dock' => 0 );
		foreach ( $rows as $one ) {
			if ( ! is_array( $one ) || empty( $one['id'] ) || (int) $one['id'] <= 0 || isset( $by_id[ (int) $one['id'] ] ) ) {
				return $fail( 'uptab_bad_restore', '磁贴快照的 ID 无效或重复', 400 );
			}
			$one['id'] = (int) $one['id'];
			$one['zone'] = isset( $one['zone'] ) && 'dock' === $one['zone'] ? 'dock' : 'grid';
			$one['kind'] = Uptab_Nav_Store_Context::pick( isset( $one['kind'] ) ? $one['kind'] : '', array( 'bookmark', 'folder', 'widget' ), 'bookmark' );
			if ( 'widget' === $one['kind'] && empty( Uptab_Nav_Store_Context::clean_payload( $one['payload'] ?? array(), 'private', 'widget' )['widget_type'] ) ) {
				return $fail( 'uptab_bad_restore', '恢复快照没有有效的组件类型', 400 );
			}
			$one['parent_id'] = isset( $one['parent_id'] ) ? (int) $one['parent_id'] : 0;
			$one['page_id'] = 'dock' === $one['zone'] ? 0 : ( isset( $one['page_id'] ) ? (int) $one['page_id'] : 0 );
			if ( 'grid' === $one['zone'] && ! Uptab_Nav_Store_Context::page_belongs( $user_id, $one['page_id'] ) ) {
				return $fail( 'uptab_bad_page', '原页签不在了，无法恢复', 400 );
			}
			if ( 'dock' === $one['zone'] && ( 'bookmark' !== $one['kind'] || $one['parent_id'] ) ) {
				return $fail( 'uptab_bad_restore', '底栏只能恢复独立书签', 400 );
			}
			$added['folders'] += 'folder' === $one['kind'] ? 1 : 0;
			$added['widgets'] += 'widget' === $one['kind'] ? 1 : 0;
			$added['dock'] += 'dock' === $one['zone'] ? 1 : 0;
			$by_id[ $one['id'] ] = $one;
		}
		foreach ( $by_id as $one ) {
			if ( ! $one['parent_id'] ) continue;
			$parent = isset( $by_id[ $one['parent_id'] ] ) ? $by_id[ $one['parent_id'] ] : Uptab_Nav_Store_Context::load_row( $user_id, $one['parent_id'] );
			if ( ! $parent || 'folder' !== $parent['kind'] || (int) $parent['parent_id'] || 'bookmark' !== $one['kind']
				|| 'grid' !== $parent['zone'] || (int) $parent['page_id'] !== $one['page_id'] ) {
				return $fail( 'uptab_bad_parent', '原文件夹不在了或归属不符，无法恢复', 400 );
			}
		}
		$note_ids = array();
		foreach ( $notes as $note ) {
			if ( ! is_array( $note ) || ! isset( $note['id'] ) || false === filter_var( $note['id'], FILTER_VALIDATE_INT ) || (int) $note['id'] <= 0 || isset( $note_ids[ (int) $note['id'] ] ) ) {
				return $fail( 'uptab_bad_note', '笔记快照的 ID 无效或重复', 400 );
			}
			$note_ids[ (int) $note['id'] ] = true;
			if ( ! isset( $note['item_id'], $by_id[ (int) $note['item_id'] ] ) ) {
				return $fail( 'uptab_bad_note', '笔记没有对应的恢复磁贴', 400 );
			}
			$owner = $by_id[ (int) $note['item_id'] ];
			if ( 'widget' !== $owner['kind'] || 'note' !== ( Uptab_Nav_Store_Context::clean_payload( $owner['payload'] ?? array(), 'private', 'widget' )['widget_type'] ?? '' ) ) {
				return $fail( 'uptab_bad_note', '笔记没有对应的恢复笔记组件', 400 );
			}
		}
		$totals = $wpdb->get_row( $wpdb->prepare(
			"SELECT COUNT(*) AS items, SUM(kind = 'folder') AS folders, SUM(kind = 'widget') AS widgets, SUM(zone = 'dock') AS dock FROM {$table} WHERE user_id = %d",
			$user_id
		), ARRAY_A );
		if ( $wpdb->last_error || ! $totals ) return $fail( 'uptab_restore_failed', '没能核对磁贴数量' );
		foreach ( $added as $kind => $count ) {
			if ( (int) $totals[ $kind ] + $count > (int) $limits[ $kind ] ) {
				return $fail( 'uptab_' . $kind . '_full', '恢复后将超过磁贴或组件数量上限', 400 );
			}
		}
		$note_count = $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$notes_table} WHERE user_id = %d", $user_id ) );
		if ( $wpdb->last_error ) return $fail( 'uptab_restore_failed', '没能核对笔记数量' );
		if ( (int) $note_count + count( $notes ) > (int) $limits['notes'] ) {
			return $fail( 'uptab_notes_full', '恢复后将超过笔记数量上限', 400 );
		}

		$rows = array_values( $by_id );
		usort( $rows, function ( $a, $b ) {
			$level = ( (bool) $a['parent_id'] ) <=> ( (bool) $b['parent_id'] );
			return $level ? $level : ( (int) ( $a['sort_order'] ?? 0 ) <=> (int) ( $b['sort_order'] ?? 0 ) );
		} );
		$map = array();
		$groups = array();
		$now = current_time( 'mysql' );
		foreach ( $rows as $one ) {
			$parent = $one['parent_id'] ? ( $map[ $one['parent_id'] ] ?? $one['parent_id'] ) : 0;
			$source = Uptab_Nav_Store_Context::pick( $one['source'] ?? '', array( 'library', 'private' ), 'private' );
			$payload = Uptab_Nav_Store_Context::clean_payload( $one['payload'] ?? array(), $source, $one['kind'] );
			$data = array(
				'user_id' => $user_id, 'page_id' => $one['page_id'], 'parent_id' => $parent,
				'zone' => $one['zone'], 'kind' => $one['kind'], 'source' => $source,
				'site_id' => (int) ( $one['site_id'] ?? 0 ), 'title' => Uptab_Nav_Store_Context::text( $one['title'] ?? '', 160 ),
				'url' => esc_url_raw( (string) ( $one['url'] ?? '' ) ), 'icon' => esc_url_raw( (string) ( $one['icon'] ?? '' ) ),
				'w' => Uptab_Nav_Store_Context::pick_dimention( $one['w'] ?? 1, array( 1, 2, 4 ), 1 ),
				'h' => Uptab_Nav_Store_Context::pick_dimention( $one['h'] ?? 1, array( 1, 2 ), 1 ),
				'pos_x' => max( -1, (int) ( $one['pos_x'] ?? -1 ) ), 'pos_y' => max( -1, (int) ( $one['pos_y'] ?? -1 ) ),
				'sort_order' => max( 0, (int) ( $one['sort_order'] ?? 0 ) ),
				'payload' => $payload ? wp_json_encode( $payload ) : '', 'created_at' => $now, 'updated_at' => $now,
			);
			if ( ! $wpdb->insert( $table, $data,
				array( '%d', '%d', '%d', '%s', '%s', '%s', '%d', '%s', '%s', '%s', '%d', '%d', '%d', '%d', '%d', '%s', '%s', '%s' )
			) ) return $fail( 'uptab_restore_failed', '没能恢复磁贴，已回滚' );
			$new_id = (int) $wpdb->insert_id;
			$map[ $one['id'] ] = $new_id;
			$key = $one['page_id'] . '|' . $one['zone'] . '|' . $parent;
			if ( ! isset( $groups[ $key ] ) ) $groups[ $key ] = array( $one['page_id'], $one['zone'], $parent, array() );
			$groups[ $key ][3][ $new_id ] = $data['sort_order'];
		}
		$new_notes = array();
		foreach ( $notes as $note ) {
			$data = array(
				'user_id' => $user_id, 'item_id' => $map[ (int) $note['item_id'] ],
				'title' => Uptab_Nav_Store_Context::text( $note['title'] ?? '', 160 ), 'content' => Uptab_Nav_Store_Context::long_text( $note['content'] ?? '', 20000 ),
				'type' => Uptab_Nav_Store_Context::pick( $note['type'] ?? '', array( 'note', 'todo' ), 'note' ),
				'category' => Uptab_Nav_Store_Context::text( $note['category'] ?? '', 80 ), 'due_date' => $note['due_date'] ?? '', 'archived' => empty( $note['archived'] ) ? 0 : 1, 'checked' => empty( $note['checked'] ) ? 0 : 1, 'sort_order' => max( 0, (int) ( $note['sort_order'] ?? 0 ) ),
				'created_at' => $now, 'updated_at' => $now,
			);
			if ( ! $wpdb->insert( $notes_table, $data, null ) ) {
				return $fail( 'uptab_restore_failed', '没能恢复笔记，已回滚' );
			}
			$data['id'] = (int) $wpdb->insert_id;
			$new_notes[] = Uptab_Nav_Store_Context::cast_note( $data );
		}
		$changed = array();
		foreach ( $groups as $group ) {
			$order = self::rewrite_group_order( $user_id, $group[0], $group[1], $group[2], $group[3] );
			if ( is_wp_error( $order ) ) {
				$wpdb->query( 'ROLLBACK' );
				return $order;
			}
			$changed = array_merge( $changed, $order );
		}
		$items = array();
		foreach ( array_unique( $changed ) as $id ) {
			$item = Uptab_Nav_Store_Context::fresh_item( $user_id, $id );
			if ( ! $item ) return $fail( 'uptab_restore_failed', '恢复后无法读取结果，已回滚' );
			$items[] = $item;
		}
		$result = array( 'items' => $items, 'restored' => $map, 'notes' => $new_notes );
		if ( '' !== $request_id ) {
			if ( count( $receipts ) >= 20 ) array_shift( $receipts );
			// 仅保存 ID，不把笔记正文再次复制到 user_meta。
			$receipts[ $request_id ] = array(
				'fingerprint' => $fingerprint, 'expires' => time() + DAY_IN_SECONDS,
				'item_ids' => array_column( $items, 'id' ), 'restored' => $map, 'note_ids' => array_column( $new_notes, 'id' ),
			);
			wp_cache_delete( $user_id, 'user_meta' );
			if ( false === update_user_meta( $user_id, '_uptab_restore_receipts', $receipts ) ) {
				return $fail( 'uptab_restore_failed', '没能保存恢复结果，已回滚' );
			}
		}
		try { Uptab_Nav_Operations::advance( $user_id ); } catch ( Throwable $error ) { return $fail( 'uptab_restore_failed', '无法记录数据版本' ); }
		if ( false === $wpdb->query( 'COMMIT' ) ) return $fail( 'uptab_restore_failed', '恢复结果未确认，请重试' );
		return $result;
	}

	private static function read_restore_receipt( $user_id, $receipt ) {
		global $wpdb;
		$items = array();
		foreach ( $receipt['item_ids'] as $id ) {
			$item = Uptab_Nav_Store_Context::fresh_item( $user_id, $id );
			if ( ! $item ) return new WP_Error( 'uptab_restore_changed', '上次恢复的内容已发生变化，请刷新检查', array( 'status' => 409 ) );
			$items[] = $item;
		}
		$notes = array();
		$ids = array_map( 'intval', $receipt['note_ids'] );
		if ( $ids ) {
			$table = Uptab_Nav_Store_Context::table( 'notes' );
			$holes = implode( ',', array_fill( 0, count( $ids ), '%d' ) );
			$rows = $wpdb->get_results( $wpdb->prepare(
				"SELECT * FROM {$table} WHERE user_id = %d AND id IN ({$holes}) ORDER BY id",
				array_merge( array( $user_id ), $ids )
			), ARRAY_A );
			if ( $wpdb->last_error || count( $rows ) !== count( $ids ) ) {
				return new WP_Error( 'uptab_restore_changed', '上次恢复的笔记已发生变化，请刷新检查', array( 'status' => 409 ) );
			}
			$notes = array_map( array( 'Uptab_Nav_Store_Context', 'cast_note' ), $rows );
		}
		return array( 'items' => $items, 'restored' => $receipt['restored'], 'notes' => $notes );
	}
}
