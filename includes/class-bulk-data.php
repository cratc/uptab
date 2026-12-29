<?php
/** @internal 预览和原子合并，保留既有实体 ID；覆盖前必须先保存恢复点。 */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Bulk_Data {
	private static function error( $message, $code = 'uptab_import_invalid', $status = 400 ) { return new WP_Error( $code, $message, array( 'status' => $status, 'outcome' => 'failed' ) ); }
	public static function plan( $user, $request, $restoring = false ) {
		$data = $request['data'] ?? null;
		$valid = Uptab_Nav_Data_Transfer::validate_import( $data, $restoring ); if ( is_wp_error( $valid ) ) return $valid;
		$mode = $request['mode'] ?? 'merge'; $policy = $request['duplicate_policy'] ?? 'skip';
		if ( ! in_array( $mode, array( 'merge', 'replace' ), true ) || ! in_array( $policy, array( 'skip', 'keep' ), true ) ) return self::error( '导入方式或重复策略无效' );
		$target = $request['target'] ?? array();
		if ( ! is_array( $target ) ) return self::error( '导入目标无效' );
		$page_target = (int) ( $target['page_id'] ?? 0 ); $category_target = (int) ( $target['category_id'] ?? 0 );
		if ( $page_target && ! Uptab_Nav_Store::page_belongs( $user, $page_target ) ) return self::error( '目标页签不在当前账号中', 'uptab_page_missing', 404 );
		if ( $category_target && is_wp_error( Uptab_Nav_Userlib::row( $user, $category_target, true ) ) ) return self::error( '目标分类不在当前账号中', 'uptab_userlib_missing', 404 );
		if ( 'replace' === $mode && ( $page_target || $category_target ) ) return self::error( '覆盖模式请使用原目录目标' );
		$limits = Uptab_Nav_Store::limits(); $replace = 'replace' === $mode;
		$library_only = $restoring && ( $request['restore_scope'] ?? '' ) === 'userlib';
		$old_pages = $replace && ! $library_only ? array() : Uptab_Nav_Store::pages( $user );
		$old_items = $replace && ! $library_only ? array() : Uptab_Nav_Store::items( $user );
		$page_map = array(); $item_map = array(); $new_pages = array(); $new_items = array(); $skipped = 0;
		foreach ( $valid['pages'] as $i => $page ) {
			$id = $page_target;
			foreach ( $old_pages as $old ) if ( ! $id && $old['title'] === ( $page['title'] ?? '' ) ) $id = $old['id'];
			$page_map[$i] = $id ? (string) $id : 'page:' . $i;
			if ( ! $id ) $new_pages[$i] = $page;
		}
		$ordered = array_keys( $valid['items'] );
		usort( $ordered, function ( $a, $b ) use ( $valid ) { return ( 'folder' === $valid['items'][$a]['kind'] ? 0 : 1 ) <=> ( 'folder' === $valid['items'][$b]['kind'] ? 0 : 1 ); } );
		$locations = array();
		foreach ( $old_items as $old ) {
			$key = $old['zone'] . ':' . $old['page_id'] . ':' . $old['parent_id'] . ':' . $old['kind'] . ':' . ( 'bookmark' === $old['kind'] ? Uptab_Nav_Userlib::normalize_url( $old['url'] ) : $old['title'] );
			$locations[$key] = (string) $old['id'];
		}
		foreach ( $ordered as $i ) {
			$item = $valid['items'][$i];
			if ( 'bookmark' === $item['kind'] && ! $restoring && ! Uptab_Nav_Userlib::normalize_url( $item['url'] ?? '' ) ) return self::error( '书签网址必须是有效 HTTP/HTTPS 链接' );
			$parent = $item['parent_index'] >= 0 ? $item_map[$item['parent_index']] : '0';
			$page = 'dock' === $item['zone'] ? '0' : $page_map[$item['page_index']];
			$key = $item['zone'] . ':' . $page . ':' . $parent . ':' . $item['kind'] . ':' . ( 'bookmark' === $item['kind'] ? Uptab_Nav_Userlib::normalize_url( $item['url'] ) : ( $item['title'] ?? '' ) );
			if ( ( 'folder' === $item['kind'] || ( 'bookmark' === $item['kind'] && 'skip' === $policy ) ) && isset( $locations[$key] ) ) { $item_map[$i] = $locations[$key]; $skipped++; continue; }
			$item_map[$i] = 'item:' . $i; $locations[$key] = $item_map[$i]; $new_items[$i] = $item;
		}
		$new_notes = array_filter( $valid['notes'], function ( $note ) use ( $new_items ) { return isset( $new_items[$note['item_index']] ); } );
		if ( $library_only ) { $new_pages = array(); $new_items = array(); $new_notes = array(); }
		$counts = array( 'pages' => count( $old_pages ) + count( $new_pages ), 'items' => count( $old_items ) + count( $new_items ), 'notes' => count( $new_notes ), 'folders' => 0, 'widgets' => 0, 'dock' => 0 );
		global $wpdb; $notes_table = Uptab_Nav_Store::table( 'notes' );
		if ( ! $replace ) $counts['notes'] += (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$notes_table} WHERE user_id=%d", $user ) ) );
		foreach ( array_merge( $old_items, array_values( $new_items ) ) as $item ) { $counts['folders'] += 'folder' === $item['kind']; $counts['widgets'] += 'widget' === $item['kind']; $counts['dock'] += 'dock' === $item['zone']; }
		foreach ( $counts as $key => $count ) if ( $count > (int) $limits[$key] ) return self::error( '合并后' . $key . '数量超过上限', 'uptab_' . $key . '_full' );
		$lib = $data['userlib'] ?? null; $category_map = array(); $lib_map = array(); $new_categories = array(); $new_lib = array();
		if ( null !== $lib ) {
			if ( ! is_array( $lib ) || ! isset( $lib['categories'], $lib['items'] ) || ! is_array( $lib['categories'] ) || ! is_array( $lib['items'] ) || array_values( $lib['categories'] ) !== $lib['categories'] || array_values( $lib['items'] ) !== $lib['items'] ) return self::error( '私有库结构无效' );
			if ( count( $lib['categories'] ) > 500 || count( $lib['items'] ) > (int) $limits[ $restoring ? 'userlib' : 'import' ] ) return self::error( '私有库或目录超过导入上限' );
			$old_cats = $replace ? array() : Uptab_Nav_Userlib::categories( $user );
			$target_depth = 0; $ancestor = $category_target;
			while ( $ancestor ) { $target_depth++; if ( $target_depth > 20 ) return self::error( '目标目录超过 20 层' ); $row = Uptab_Nav_Userlib::row( $user, $ancestor, true ); if ( is_wp_error( $row ) ) return $row; $ancestor = (int) $row['parent_id']; }
			foreach ( $lib['categories'] as $i => $category ) {
				$depth = $target_depth; $seen = array(); $cursor = $i;
				while ( $cursor !== -1 ) { if ( ! is_int( $cursor ) || ! isset( $lib['categories'][$cursor] ) || isset( $seen[$cursor] ) || ++$depth > 20 ) return self::error( '目录存在无效引用、循环或连同目标超过 20 层' ); $seen[$cursor] = true; $cursor = $lib['categories'][$cursor]['parent_index'] ?? null; }
			}
			$resolve = function ( $i, $seen = array() ) use ( &$resolve, &$category_map, &$new_categories, $old_cats, $lib, $category_target ) {
				if ( isset( $category_map[$i] ) ) return $category_map[$i];
				if ( ! is_int( $i ) || ! isset( $lib['categories'][$i] ) || isset( $seen[$i] ) || count( $seen ) >= 20 ) throw new InvalidArgumentException( '目录存在无效引用、循环或超过 20 层' );
				$cat = $lib['categories'][$i];
				if ( ! is_array( $cat ) || ! is_string( $cat['title'] ?? null ) || '' === trim( $cat['title'] ) || ! is_int( $cat['parent_index'] ?? null ) || $cat['parent_index'] < -1 ) throw new InvalidArgumentException( '目录字段无效' );
				$seen[$i] = true; $parent = -1 === $cat['parent_index'] ? (string) $category_target : $resolve( $cat['parent_index'], $seen );
				foreach ( $old_cats as $old ) if ( (string) $old['parent_id'] === $parent && $old['title'] === $cat['title'] ) return $category_map[$i] = (string) $old['id'];
				foreach ( $new_categories as $k => $old ) if ( $old['parent_key'] === $parent && $old['title'] === $cat['title'] ) return $category_map[$i] = 'category:' . $k;
				$new_categories[$i] = array( 'title' => $cat['title'], 'parent_key' => $parent, 'sort_order' => $cat['sort_order'] ?? $i );
				return $category_map[$i] = 'category:' . $i;
			};
			try { foreach ( array_keys( $lib['categories'] ) as $i ) $resolve( $i ); } catch ( InvalidArgumentException $error ) { return self::error( $error->getMessage() ); }
			$lib_table = Uptab_Nav_Store::table( 'userlib' );
			$old_lib = $replace ? array() : Uptab_Nav_Store_Context::checked_read( $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$lib_table} WHERE user_id=%d", $user ), ARRAY_A ) );
			$dupes = array(); foreach ( $old_lib as $old ) $dupes[$old['category_id'] . ':' . Uptab_Nav_Userlib::normalize_url( $old['url'] )] = (string) $old['id'];
			foreach ( $lib['items'] as $i => $item ) {
				if ( ! is_array( $item ) || ! is_string( $item['title'] ?? null ) || ! trim( $item['title'] ) || ! is_string( $item['url'] ?? null ) || ! Uptab_Nav_Userlib::normalize_url( $item['url'] ) || ! is_int( $item['category_index'] ?? null ) || $item['category_index'] < -1 || ( $item['category_index'] >= 0 && ! isset( $category_map[$item['category_index']] ) ) ) return self::error( '私有书签字段或分类引用无效' );
				$cat = $item['category_index'] >= 0 ? $category_map[$item['category_index']] : (string) $category_target;
				$key = $cat . ':' . Uptab_Nav_Userlib::normalize_url( $item['url'] );
				if ( 'skip' === $policy && isset( $dupes[$key] ) ) { $skipped++; $lib_map[$i] = $dupes[$key]; continue; }
				$item['category_key'] = $cat; $new_lib[$i] = $item; $lib_map[$i] = 'library:' . $i; $dupes[$key] = $lib_map[$i];
			}
			if ( count( $old_cats ) + count( $new_categories ) > 500 || count( $old_lib ) + count( $new_lib ) > (int) $limits['userlib'] ) return self::error( '合并后私有库数量超过上限', 'uptab_userlib_full' );
		}
		return array( 'restoring' => $restoring, 'scope' => $library_only ? 'userlib' : ( null !== $lib ? 'desktop,userlib' : 'desktop' ), 'mode' => $mode, 'pages' => $new_pages, 'items' => $new_items, 'notes' => $new_notes, 'categories' => $new_categories, 'userlib' => $new_lib, 'page_map' => $page_map, 'item_map' => $item_map, 'category_map' => $category_map, 'lib_map' => $lib_map, 'counts' => array( 'pages' => count( $new_pages ), 'items' => count( $new_items ), 'notes' => count( $new_notes ), 'categories' => count( $new_categories ), 'userlib' => count( $new_lib ), 'skipped' => $skipped ) );
	}
	public static function preview( $user, $request ) {
		return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $request ) {
			$plan = self::plan( $user, $request ); if ( is_wp_error( $plan ) ) return $plan;
			return array( 'revision' => Uptab_Nav_Operations::revision( $user ), 'counts' => $plan['counts'], 'scope' => $plan['scope'] );
		} );
	}
	public static function commit( $user, $request, $restoring = false ) {
		return Uptab_Nav_Operations::execute( $user, $request, function () use ( $user, $request, $restoring ) {
			$plan = self::plan( $user, $request, $restoring ); if ( is_wp_error( $plan ) ) return $plan;
			$snapshot = Uptab_Nav_Snapshots::create_locked( $user, $plan['scope'] ); if ( is_wp_error( $snapshot ) ) return $snapshot;
			return self::apply( $user, $plan );
		} );
	}
	public static function apply( $user, $plan ) {
		global $wpdb; $now = current_time( 'mysql' );
		if ( 'replace' === $plan['mode'] ) {
			foreach ( 'userlib' === $plan['scope'] ? array() : array( 'notes', 'items', 'pages' ) as $name ) Uptab_Nav_Store_Context::checked_write( $wpdb->delete( Uptab_Nav_Store::table( $name ), array( 'user_id' => $user ) ) );
			if ( strpos( $plan['scope'], 'userlib' ) !== false ) foreach ( array( 'userlib', 'userlib_categories' ) as $name ) Uptab_Nav_Store_Context::checked_write( $wpdb->delete( Uptab_Nav_Store::table( $name ), array( 'user_id' => $user ) ) );
		}
		$ids = array();
		$insert = function ( $name, $key, $fields ) use ( $user, $wpdb, &$ids ) { $fields['user_id'] = $user; Uptab_Nav_Store_Context::checked_write( $wpdb->insert( Uptab_Nav_Store::table( $name ), $fields ) ); return $ids[$key] = (int) $wpdb->insert_id; };
		$resolve = function ( $key ) use ( &$ids ) { return isset( $ids[$key] ) ? $ids[$key] : (int) $key; };
		$page_order = count( Uptab_Nav_Store::pages( $user ) );
		foreach ( $plan['pages'] as $i => $page ) $insert( 'pages', 'page:' . $i, array( 'title' => Uptab_Nav_Store_Context::text( $page['title'] ?? '新页', 40 ), 'icon' => Uptab_Nav_Store_Context::clean_page_icon( $page['icon'] ?? '' ), 'sort_order' => $page_order++, 'created_at' => $now, 'updated_at' => $now ) );
		foreach ( $plan['items'] as $i => $item ) {
			$parent = $item['parent_index'] >= 0 ? $resolve( $plan['item_map'][$item['parent_index']] ) : 0;
			$page = 'dock' === $item['zone'] ? 0 : $resolve( $plan['page_map'][$item['page_index']] );
			$table = Uptab_Nav_Store::table( 'items' );
			$order = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT COALESCE(MAX(sort_order),-1)+1 FROM {$table} WHERE user_id=%d AND page_id=%d AND parent_id=%d AND zone=%s", $user, $page, $parent, $item['zone'] ) ) );
			$insert( 'items', 'item:' . $i, array( 'page_id' => $page, 'parent_id' => $parent, 'zone' => $item['zone'], 'kind' => $item['kind'], 'source' => 'private', 'title' => Uptab_Nav_Store_Context::text( $item['title'] ?? '', 160 ), 'url' => 'bookmark' === $item['kind'] ? ( $plan['restoring'] ? esc_url_raw( $item['url'] ?? '' ) : Uptab_Nav_Userlib::normalize_url( $item['url'] ) ) : '', 'icon' => esc_url_raw( $item['icon'] ?? '', array( 'http', 'https' ) ), 'w' => Uptab_Nav_Store_Context::pick_dimention( $item['w'] ?? 1, array( 1, 2, 4 ), 1 ), 'h' => Uptab_Nav_Store_Context::pick_dimention( $item['h'] ?? 1, array( 1, 2 ), 1 ), 'pos_x' => (int) ( $item['pos_x'] ?? -1 ), 'pos_y' => (int) ( $item['pos_y'] ?? -1 ), 'payload' => wp_json_encode( Uptab_Nav_Store_Context::clean_payload( $item['payload'] ?? array(), 'private', $item['kind'] ) ), 'sort_order' => $order, 'created_at' => $now, 'updated_at' => $now ) );
		}
		foreach ( $plan['notes'] as $note ) $insert( 'notes', 'note:' . count( $ids ), array( 'item_id' => $resolve( $plan['item_map'][$note['item_index']] ), 'title' => Uptab_Nav_Store_Context::text( $note['title'] ?? '', 160 ), 'content' => Uptab_Nav_Store_Context::long_text( $note['content'] ?? '', 20000 ), 'type' => 'todo' === ( $note['type'] ?? '' ) ? 'todo' : 'note', 'category' => Uptab_Nav_Store_Context::text( $note['category'] ?? '', 80 ), 'due_date' => $note['due_date'] ?? '', 'archived' => empty( $note['archived'] ) ? 0 : 1, 'checked' => empty( $note['checked'] ) ? 0 : 1, 'sort_order' => (int) ( $note['sort_order'] ?? 0 ), 'created_at' => $now, 'updated_at' => $now ) );
		foreach ( $plan['categories'] as $i => $cat ) $insert( 'userlib_categories', 'category:' . $i, array( 'title' => Uptab_Nav_Store_Context::text( $cat['title'], 160 ), 'parent_id' => $resolve( $cat['parent_key'] ), 'sort_order' => (int) $cat['sort_order'] ) );
		foreach ( $plan['userlib'] as $i => $item ) $insert( 'userlib', 'library:' . $i, array( 'title' => Uptab_Nav_Store_Context::text( $item['title'], 160 ), 'url' => Uptab_Nav_Userlib::normalize_url( $item['url'] ), 'url_key' => Uptab_Nav_Userlib::url_key( $item['url'] ), 'icon' => esc_url_raw( $item['icon'] ?? '', array( 'http', 'https' ) ), 'description' => Uptab_Nav_Store_Context::text( $item['description'] ?? '', 200 ), 'category_id' => $resolve( $item['category_key'] ), 'sort_order' => (int) ( $item['sort_order'] ?? $i ), 'created_at' => $now, 'updated_at' => $now ) );
		foreach ( array( 'page_map', 'item_map', 'category_map', 'lib_map' ) as $map ) foreach ( $plan[$map] as $i => $key ) $plan[$map][$i] = $resolve( $key );
		$items = Uptab_Nav_Store::items( $user );
		return array( 'counts' => $plan['counts'], 'mapping' => array_intersect_key( $plan, array_flip( array( 'page_map', 'item_map', 'category_map', 'lib_map' ) ) ), 'pages' => Uptab_Nav_Store::pages( $user ), 'items' => array_values( array_filter( $items, function ( $item ) { return 'dock' !== $item['zone']; } ) ), 'dock' => array_values( array_filter( $items, function ( $item ) { return 'dock' === $item['zone']; } ) ) );
	}
}
