<?php
/** @internal 导入导出；完整校验后在同一事务中替换页签、磁贴与笔记。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Data_Transfer {

	private static function is_list( $value ) {
		return is_array( $value ) && ( ! $value || array_keys( $value ) === range( 0, count( $value ) - 1 ) );
	}

	/** 校验导入完整引用图，不能先清数据再猜测缺失的父级。 */
	public static function validate_import( $data, $restoring = false ) {
		if ( ! is_array( $data ) || ( $data['format'] ?? '' ) !== 'uptab-nav' ) {
			return new WP_Error( 'uptab_import_format', '这不是 uptab 导出的文件', array( 'status' => 400 ) );
		}
		if ( ( $data['schema'] ?? null ) !== 1 ) {
			return new WP_Error( 'uptab_import_schema', '不支持这个文件版本', array( 'status' => 400 ) );
		}
		$pages = $data['pages'] ?? null;
		$items = $data['items'] ?? null;
		$notes = array_key_exists( 'notes', $data ) ? $data['notes'] : array();
		if ( ! self::is_list( $pages ) || ! self::is_list( $items ) || ! self::is_list( $notes ) ) {
			return new WP_Error( 'uptab_import_shape', '导入数据结构无效', array( 'status' => 400 ) );
		}
		foreach ( array_merge( $pages, $items, $notes ) as $row ) {
			if ( ! is_array( $row ) ) return new WP_Error( 'uptab_import_shape', '导入数据行无效', array( 'status' => 400 ) );
			foreach ( array( 'title', 'url', 'icon', 'content' ) as $key ) {
				if ( array_key_exists( $key, $row ) && ! is_string( $row[ $key ] ) ) {
					return new WP_Error( 'uptab_import_shape', '导入字段类型无效', array( 'status' => 400 ) );
				}
			}
		}
		$limits = Uptab_Nav_Store_Context::limits();
		if ( ! $pages ) return new WP_Error( 'uptab_import_empty', '文件里没有页签', array( 'status' => 400 ) );
		if ( count( $pages ) > (int) $limits['pages'] ) return new WP_Error( 'uptab_import_pages', '页签数量超过上限', array( 'status' => 400 ) );
		if ( count( $items ) > (int) $limits[ $restoring ? 'items' : 'import' ] ) return new WP_Error( 'uptab_import_items', '导入磁贴数量超过上限', array( 'status' => 400 ) );
		foreach ( $items as &$row ) {
			$row += array( 'kind' => 'bookmark', 'zone' => 'grid', 'page_index' => 0, 'parent_index' => -1 );
		}
		unset( $row );
		$invalid = new WP_Error( 'uptab_import_reference', '导入数据存在无效的页签、父子或笔记引用', array( 'status' => 400 ) );
		$counts = array( 'items' => count( $items ), 'folders' => 0, 'widgets' => 0, 'dock' => 0, 'notes' => count( $notes ) );
		foreach ( $items as $index => $row ) {
			if ( ! in_array( $row['kind'], array( 'bookmark', 'folder', 'widget' ), true ) || ! in_array( $row['zone'], array( 'grid', 'dock' ), true ) ) return $invalid;
			if ( ! is_int( $row['page_index'] ) || ! isset( $pages[ $row['page_index'] ] ) || ! is_int( $row['parent_index'] ) || $row['parent_index'] < -1 ) return $invalid;
			if ( 'dock' === $row['zone'] && ( 'bookmark' !== $row['kind'] || -1 !== $row['parent_index'] ) ) return $invalid;
			if ( 'widget' === $row['kind'] && empty( Uptab_Nav_Store_Context::clean_payload( $row['payload'] ?? array(), 'private', 'widget' )['widget_type'] ) ) return $invalid;
			if ( $row['parent_index'] >= 0 ) {
				$parent = $items[ $row['parent_index'] ] ?? null;
				if ( $row['parent_index'] === $index || 'bookmark' !== $row['kind'] || 'grid' !== $row['zone'] || ! $parent ||
					'folder' !== $parent['kind'] || 'grid' !== $parent['zone'] || -1 !== $parent['parent_index'] || $parent['page_index'] !== $row['page_index'] ) return $invalid;
			}
			$counts['folders'] += 'folder' === $row['kind'] ? 1 : 0;
			$counts['widgets'] += 'widget' === $row['kind'] ? 1 : 0;
			$counts['dock'] += 'dock' === $row['zone'] ? 1 : 0;
		}
		foreach ( $notes as $note ) {
            $meta = Uptab_Nav_Notes::metadata( $note ); if ( is_wp_error( $meta ) ) return $meta;
			$owner = isset( $note['item_index'] ) && is_int( $note['item_index'] ) ? ( $items[ $note['item_index'] ] ?? null ) : null;
			if ( ! $owner || 'widget' !== $owner['kind'] || 'note' !== ( Uptab_Nav_Store_Context::clean_payload( $owner['payload'] ?? array(), 'private', 'widget' )['widget_type'] ?? '' ) ) return $invalid;
		}
		foreach ( $counts as $kind => $count ) {
			if ( $count > (int) $limits[ $kind ] ) return new WP_Error( 'uptab_' . $kind . '_full', '数据数量超过上限，请减少内容后重试', array( 'status' => 400 ) );
		}
		return array( 'pages' => $pages, 'items' => $items, 'notes' => $notes );
	}

	/* ---------- 导入导出 ---------- */

	/**
	 * 导出当前用户的页、磁贴、笔记。
	 *
	 * 磁贴用「第几页」「第几枚父级」表达关系，落库时 id 会变，所以不带 id。
	 * 外观设置不在导出范围，导入时也不动它。
	 */
	public static function export_data( $user_id ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return array( 'format' => 'uptab-nav', 'schema' => 1, 'pages' => array(), 'items' => array(), 'notes' => array() );
		}

		$pages_table = Uptab_Nav_Store_Context::table( 'pages' );
		$items_table = Uptab_Nav_Store_Context::table( 'items' );
		$notes_table = Uptab_Nav_Store_Context::table( 'notes' );

		$page_rows = Uptab_Nav_Store_Context::checked_read( $wpdb->get_results(
			$wpdb->prepare(
				"SELECT id, title, icon, sort_order FROM {$pages_table} WHERE user_id = %d ORDER BY sort_order ASC, id ASC",
				$user_id
			),
			ARRAY_A
		) );

		$pages      = array();
		$page_index = array();

		foreach ( (array) $page_rows as $row ) {
			$page_index[ (int) $row['id'] ] = count( $pages );
			$pages[]                        = array(
				'title'      => (string) $row['title'],
				'icon'       => Uptab_Nav_Store_Context::clean_page_icon( isset( $row['icon'] ) ? $row['icon'] : '' ),
				'sort_order' => (int) $row['sort_order'],
			);
		}

		$item_rows = Uptab_Nav_Store_Context::checked_read( $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$items_table} WHERE user_id = %d ORDER BY page_id ASC, zone ASC, parent_id ASC, sort_order ASC, id ASC",
				$user_id
			),
			ARRAY_A
		) );

		$items      = array();
		$item_index = array();
		$parents    = array();

		foreach ( (array) $item_rows as $row ) {
			$id                = (int) $row['id'];
			$item_index[ $id ] = count( $items );
			$parents[ $id ]    = (int) $row['parent_id'];

			$payload = Uptab_Nav_Store_Context::cast_item( $row )['payload'];

			$items[] = array(
				'page_index'   => isset( $page_index[ (int) $row['page_id'] ] ) ? $page_index[ (int) $row['page_id'] ] : 0,
				'parent_index' => -1,
				'parent_raw'   => (int) $row['parent_id'],
				'zone'         => (string) $row['zone'],
				'kind'         => (string) $row['kind'],
				'source'       => (string) $row['source'],
				'site_id'      => (int) $row['site_id'],
				'title'        => (string) $row['title'],
				'url'          => (string) $row['url'],
				'icon'         => (string) $row['icon'],
				'w'            => (int) $row['w'],
				'h'            => (int) $row['h'],
				'pos_x'        => (int) $row['pos_x'],
				'pos_y'        => (int) $row['pos_y'],
				'sort_order'   => (int) $row['sort_order'],
				'payload'      => $payload,
			);
		}

		// 父级先落库（排序里 parent_id ASC 已把顶层排在前面）。
		// 这里不要求父级下标小于子级：导入时是全部插完再牵父子，顺序不受限。
		foreach ( $items as $i => $one ) {
			$parent = (int) $one['parent_raw'];
			unset( $items[ $i ]['parent_raw'] );

			if ( $parent > 0 && isset( $item_index[ $parent ] ) ) {
				$items[ $i ]['parent_index'] = $item_index[ $parent ];
			}
		}

		$note_rows = Uptab_Nav_Store_Context::checked_read( $wpdb->get_results(
			$wpdb->prepare(
				"SELECT * FROM {$notes_table} WHERE user_id = %d ORDER BY item_id ASC, sort_order ASC, id ASC",
				$user_id
			),
			ARRAY_A
		) );

		$notes = array();
		foreach ( (array) $note_rows as $row ) {
			$ref = (int) $row['item_id'];

			if ( ! isset( $item_index[ $ref ] ) ) {
				continue;
			}

			$notes[] = array(
				'item_index' => $item_index[ $ref ],
				'title'      => (string) $row['title'],
				'content'    => (string) $row['content'],
				'type'       => ( 'todo' === (string) $row['type'] ) ? 'todo' : 'note',
				'checked'    => (int) $row['checked'] ? 1 : 0,
                'category' => (string) ( $row['category'] ?? '' ), 'due_date' => (string) ( $row['due_date'] ?? '' ), 'archived' => ! empty( $row['archived'] ),
				'sort_order' => (int) $row['sort_order'],
			);
		}

		return array(
			'format'      => 'uptab-nav',
			'schema'      => 1,
			'exported_at' => current_time( 'mysql' ),
			'pages'       => $pages,
			'items'       => $items,
			'notes'       => $notes,
		);
	}

	/**
	 * 覆盖式导入。
	 *
	 * 先清空当前用户的页、磁贴、笔记，再按文件重建；外观设置不在范围内。
	 * 整个过程包在事务里，中途出错整批回滚，不会留下删了一半的墙。
	 *
	 * @return array|WP_Error
	 */
	public static function import_data( $user_id, $payload ) {
		global $wpdb;

		$user_id = (int) $user_id;
		if ( $user_id <= 0 ) {
			return new WP_Error( 'uptab_no_user', '用户无效', array( 'status' => 400 ) );
		}

		$validated = self::validate_import( $payload );
		if ( is_wp_error( $validated ) ) return $validated;
		$raw_pages = $validated['pages'];
		$raw_items = $validated['items'];
		$raw_notes = $validated['notes'];
		$transactional = Uptab_Nav_Store_Context::require_transactions();
		if ( is_wp_error( $transactional ) ) return $transactional;

		$pages_table = Uptab_Nav_Store_Context::table( 'pages' );
		$items_table = Uptab_Nav_Store_Context::table( 'items' );
		$notes_table = Uptab_Nav_Store_Context::table( 'notes' );
		$now         = current_time( 'mysql' );

		if ( false === $wpdb->query( 'START TRANSACTION' ) ) {
			return new WP_Error( 'uptab_import_failed', '没能开始导入，原数据未修改', array( 'status' => 500 ) );
		}
		$fail = function ( $message, $unknown = false ) use ( $wpdb ) {
			$rolled_back = false !== $wpdb->query( 'ROLLBACK' );
			return new WP_Error( 'uptab_import_failed', $message, array( 'status' => 500, 'outcome' => $unknown || ! $rolled_back ? 'unknown' : 'failed' ) );
		};
		$locked = $wpdb->get_var( $wpdb->prepare( "SELECT ID FROM {$wpdb->users} WHERE ID = %d FOR UPDATE", $user_id ) );
		if ( ! $locked || $wpdb->last_error ) return $fail( '没能确认导入用户，原数据未修改' );
		try { $snapshot = Uptab_Nav_Snapshots::create_locked( $user_id, 'desktop' ); if ( is_wp_error( $snapshot ) ) return $fail( $snapshot->get_error_message() ); } catch ( Throwable $error ) { return $fail( '无法保存恢复点，原数据未修改' ); }
		foreach ( array( $notes_table, $items_table, $pages_table ) as $table ) {
			if ( false === $wpdb->delete( $table, array( 'user_id' => $user_id ), array( '%d' ) ) ) {
				return $fail( '清理旧数据时出错，已取消导入' );
			}
		}

		$page_ids = array();

		foreach ( $raw_pages as $i => $page ) {
			$page  = (array) $page;
			$title = Uptab_Nav_Store_Context::text( isset( $page['title'] ) ? $page['title'] : '', 40 );

			if ( '' === $title ) {
				$title = '页 ' . ( (int) $i + 1 );
			}

			$ok = $wpdb->insert(
				$pages_table,
				array(
					'user_id'    => $user_id,
					'title'      => $title,
					'icon'       => Uptab_Nav_Store_Context::clean_page_icon( isset( $page['icon'] ) ? $page['icon'] : '' ),
					'sort_order' => (int) $i,
					'created_at' => $now,
					'updated_at' => $now,
				),
				array( '%d', '%s', '%s', '%d', '%s', '%s' )
			);

			if ( ! $ok ) {
				return $fail( '写页签时出错，已取消导入' );
			}

			$page_ids[ (int) $i ] = (int) $wpdb->insert_id;
		}

		$item_ids    = array();
		$item_parent = array();

		foreach ( $raw_items as $i => $item ) {
			$item = (array) $item;

			$kind   = Uptab_Nav_Store_Context::pick( isset( $item['kind'] ) ? $item['kind'] : '', array( 'bookmark', 'folder', 'widget' ), 'bookmark' );
			$source = Uptab_Nav_Store_Context::pick( isset( $item['source'] ) ? $item['source'] : '', array( 'private', 'library' ), 'private' );
			$zone   = ( 'dock' === ( isset( $item['zone'] ) ? $item['zone'] : '' ) ) ? 'dock' : 'grid';

			$page_ref = isset( $item['page_index'] ) ? (int) $item['page_index'] : 0;
			$page_id  = isset( $page_ids[ $page_ref ] ) ? $page_ids[ $page_ref ] : $page_ids[0];

			// 一条磁贴自带它的全部内容（共享库来的也是复制一份），所以原样导回来。
			$title = Uptab_Nav_Store_Context::text( isset( $item['title'] ) ? $item['title'] : '', 160 );
			$url   = esc_url_raw( (string) ( isset( $item['url'] ) ? $item['url'] : '' ) );
			$icon  = esc_url_raw( (string) ( isset( $item['icon'] ) ? $item['icon'] : '' ) );

			if ( '' === $title && 'widget' !== $kind ) {
				$title = '未命名';
			}

			$payload = Uptab_Nav_Store_Context::clean_payload(
				isset( $item['payload'] ) ? $item['payload'] : array(),
				$source,
				$kind
			);

			$ok = $wpdb->insert(
				$items_table,
				array(
					'user_id'    => $user_id,
					'page_id'    => ( 'dock' === $zone ) ? 0 : $page_id,
					'parent_id'  => 0,
					'zone'       => $zone,
					'kind'       => $kind,
					'source'     => $source,
					'site_id'    => isset( $item['site_id'] ) ? (int) $item['site_id'] : 0,
					'title'      => $title,
					'url'        => $url,
					'icon'       => $icon,
					'w'          => Uptab_Nav_Store_Context::pick_dimention( isset( $item['w'] ) ? $item['w'] : 1, array( 1, 2, 4 ), 1 ),
					'h'          => Uptab_Nav_Store_Context::pick_dimention( isset( $item['h'] ) ? $item['h'] : 1, array( 1, 2 ), 1 ),
					'pos_x'      => ( isset( $item['pos_x'] ) && (int) $item['pos_x'] >= 0 ) ? (int) $item['pos_x'] : -1,
					'pos_y'      => ( isset( $item['pos_y'] ) && (int) $item['pos_y'] >= 0 ) ? (int) $item['pos_y'] : -1,
					'sort_order' => max( 0, (int) ( isset( $item['sort_order'] ) ? $item['sort_order'] : $i ) ),
					'payload'    => wp_json_encode( $payload ),
					'created_at' => $now,
					'updated_at' => $now,
				),
				array( '%d', '%d', '%d', '%s', '%s', '%s', '%d', '%s', '%s', '%s', '%d', '%d', '%d', '%d', '%d', '%s', '%s', '%s' )
			);

			if ( ! $ok ) {
				return $fail( '写书签时出错，已取消导入' );
			}

			$item_ids[ (int) $i ]    = (int) $wpdb->insert_id;
			$item_parent[ (int) $i ] = isset( $item['parent_index'] ) ? (int) $item['parent_index'] : -1;
		}

		// 引用已完整校验；全部插入后再关联，允许文件中的子级先于父级。
		foreach ( $item_parent as $i => $parent_ref ) {
			if ( $parent_ref < 0 || ! isset( $item_ids[ $parent_ref ] ) ) {
				continue;
			}

			$linked = $wpdb->update(
				$items_table,
				array( 'parent_id' => $item_ids[ $parent_ref ] ),
				array( 'id' => $item_ids[ $i ], 'user_id' => $user_id ),
				array( '%d' ),
				array( '%d', '%d' )
			);
			if ( 1 !== $linked ) return $fail( '恢复父子关联时出错，已取消导入' );
		}

		$note_count = 0;
		foreach ( $raw_notes as $note ) {
			$note = (array) $note;
			$ref  = isset( $note['item_index'] ) ? (int) $note['item_index'] : -1;

			if ( ! isset( $item_ids[ $ref ] ) ) {
				continue;
			}

			$inserted = $wpdb->insert(
				$notes_table,
				array(
					'user_id'    => $user_id,
					'item_id'    => $item_ids[ $ref ],
					'title'      => Uptab_Nav_Store_Context::text( isset( $note['title'] ) ? $note['title'] : '', 160 ),
					'content'    => Uptab_Nav_Store_Context::long_text( isset( $note['content'] ) ? $note['content'] : '', 20000 ),
					'type'       => ( 'todo' === ( isset( $note['type'] ) ? $note['type'] : '' ) ) ? 'todo' : 'note',
					'category' => Uptab_Nav_Store_Context::text( $note['category'] ?? '', 80 ), 'due_date' => $note['due_date'] ?? '', 'archived' => empty( $note['archived'] ) ? 0 : 1,
                    'checked'    => empty( $note['checked'] ) ? 0 : 1,
					'sort_order' => max( 0, (int) ( isset( $note['sort_order'] ) ? $note['sort_order'] : 0 ) ),
					'created_at' => $now,
					'updated_at' => $now,
				),
				null
			);
			if ( 1 !== $inserted ) return $fail( '写笔记时出错，已取消导入' );
			$note_count++;
		}

		$items = Uptab_Nav_Items::items( $user_id );
		if ( $wpdb->last_error || count( $items ) !== count( $item_ids ) ) return $fail( '没能读取导入结果，已取消导入' );
		$grid  = array();
		$dock  = array();

		foreach ( $items as $item ) {
			if ( 'dock' === $item['zone'] ) {
				$dock[] = $item;
			} else {
				$grid[] = $item;
			}
		}

		$pages = Uptab_Nav_Pages::pages( $user_id );
		if ( $wpdb->last_error || count( $pages ) !== count( $page_ids ) ) return $fail( '没能读取导入页签，已取消导入' );
		try { Uptab_Nav_Operations::advance( $user_id ); } catch ( Throwable $error ) { return $fail( '无法记录数据版本，原数据未修改' ); }
		if ( false === $wpdb->query( 'COMMIT' ) ) return $fail( '导入结果未确认，请先刷新核对数据', true );
		return array(
			'pages'    => $pages,
			'items'    => $grid,
			'dock'     => $dock,
			'imported' => array(
				'pages' => count( $page_ids ),
				'items' => count( $item_ids ),
				'notes' => $note_count,
			),
		);
	}
}
