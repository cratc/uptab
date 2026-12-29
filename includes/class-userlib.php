<?php
/** @internal 私有目录及独立书签副本。所有查询均限定用户。 */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Userlib {
	public static function normalize_url( $raw ) {
		$url = trim( (string) $raw );
		if ( ! preg_match( '~^(https?)://([^/?#]+)(.*)$~iD', $url, $m ) || preg_match( '/[\x00-\x20<>"\x7f]/', $url ) || strpos( $m[2], '@' ) !== false ) return '';
		$scheme = strtolower( $m[1] ); $host = strtolower( $m[2] );
		$host = preg_replace( 'https' === $scheme ? '/:443$/' : '/:80$/', '', $host );
		if ( ! wp_parse_url( $scheme . '://' . $host, PHP_URL_HOST ) ) return '';
		return $scheme . '://' . $host . $m[3];
	}
	public static function url_key( $url ) { return hash( 'sha256', self::normalize_url( $url ) ); }
	public static function row( $user, $id, $categories = false ) {
		global $wpdb;
		$table = Uptab_Nav_Store::table( $categories ? 'userlib_categories' : 'userlib' );
		$row = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id=%d AND id=%d", $user, $id ), ARRAY_A ) );
		if ( ! $row ) return new WP_Error( 'uptab_userlib_missing', '书签或分类不在当前账号中', array( 'status' => 404 ) );
		unset( $row['user_id'], $row['url_key'] );
		foreach ( array( 'id', 'category_id', 'parent_id', 'item_id', 'sort_order' ) as $key ) if ( isset( $row[ $key ] ) ) $row[ $key ] = (int) $row[ $key ];
		return $row;
	}
	public static function categories( $user ) {
		global $wpdb;
		$table = Uptab_Nav_Store::table( 'userlib_categories' );
		$ids = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$table} WHERE user_id=%d ORDER BY sort_order,id", $user ) ) );
		return array_map( function ( $id ) use ( $user ) { return self::row( $user, $id, true ); }, $ids );
	}
	public static function listing( $user, $args = array() ) {
		global $wpdb;
		$table = Uptab_Nav_Store::table( 'userlib' );
		$where = $wpdb->prepare( 'user_id=%d', $user );
		if ( isset( $args['category_id'] ) && (int) $args['category_id'] !== -1 ) $where .= $wpdb->prepare( ' AND category_id=%d', $args['category_id'] );
		$search = substr( (string) ( $args['search'] ?? '' ), 0, 200 );
		if ( '' !== $search ) { $q = '%' . $wpdb->esc_like( $search ) . '%'; $where .= $wpdb->prepare( ' AND (title LIKE %s OR url LIKE %s OR description LIKE %s)', $q, $q, $q ); }
		$total = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( "SELECT COUNT(*) FROM {$table} WHERE {$where}" ) );
		$per = max( 1, min( 100, (int) ( $args['per_page'] ?? 30 ) ) ); $page = max( 1, (int) ( $args['page'] ?? 1 ) );
		$ids = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$table} WHERE {$where} ORDER BY sort_order,id LIMIT %d OFFSET %d", $per, ( $page - 1 ) * $per ) ) );
		return array( 'items' => array_map( function ( $id ) use ( $user ) { return self::row( $user, $id ); }, $ids ), 'categories' => self::categories( $user ), 'total' => $total, 'page' => $page, 'pages' => max( 1, (int) ceil( $total / $per ) ) );
	}
	public static function save( $user, $id, $data, $keep = false ) {
		return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $id, $data, $keep ) {
			global $wpdb;
			$table = Uptab_Nav_Store::table( 'userlib' );
			$old = $id ? self::row( $user, $id ) : array();
			if ( is_wp_error( $old ) ) return $old;
			if ( ! is_array( $data ) ) return new WP_Error( 'uptab_userlib_bad', '书签字段无效', array( 'status' => 400 ) );
			if ( ! $id && ! empty( $data['item_id'] ) ) {
				$item = Uptab_Nav_Store_Context::fresh_item( $user, $data['item_id'] );
				if ( ! $item || 'bookmark' !== $item['kind'] ) return new WP_Error( 'uptab_item_missing', '这枚书签不在了', array( 'status' => 404 ) );
				$data = array_merge( $data, array( 'title' => $item['title'], 'url' => $item['url'], 'icon' => $item['icon'], 'description' => $item['payload']['desc'] ?? '' ) );
			}
			$data = array_merge( $old, $data );
			foreach ( array( 'title', 'url', 'icon', 'description' ) as $field ) if ( isset( $data[ $field ] ) && ! is_string( $data[ $field ] ) ) return new WP_Error( 'uptab_userlib_bad', '书签字段类型无效', array( 'status' => 400 ) );
			$title = Uptab_Nav_Store_Context::text( $data['title'] ?? '', 160 ); $url = self::normalize_url( $data['url'] ?? '' ); $category = (int) ( $data['category_id'] ?? 0 );
			if ( ! $title || ! $url ) return new WP_Error( 'uptab_userlib_bad', '名称与 HTTP/HTTPS 网址都要有', array( 'status' => 400 ) );
			if ( $category && is_wp_error( self::row( $user, $category, true ) ) ) return new WP_Error( 'uptab_userlib_missing', '分类不在当前账号中', array( 'status' => 404 ) );
			$key = self::url_key( $url );
			$duplicate = Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$table} WHERE user_id=%d AND url_key=%s AND id<>%d LIMIT 1", $user, $key, $id ) ) );
			if ( ! $id && ! $keep && $duplicate ) return new WP_Error( 'uptab_userlib_added', '这条已经在你的书签库里了', array( 'status' => 400 ) );
			$total = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id=%d", $user ) ) );
			if ( ! $id && $total >= Uptab_Nav_Store::limits()['userlib'] ) return new WP_Error( 'uptab_userlib_full', '书签库已满', array( 'status' => 400 ) );
			$fields = array( 'user_id' => $user, 'category_id' => $category, 'title' => $title, 'url' => $url, 'url_key' => $key, 'icon' => esc_url_raw( $data['icon'] ?? '', array( 'http', 'https' ) ), 'description' => Uptab_Nav_Store_Context::text( $data['description'] ?? '', 200 ), 'sort_order' => (int) ( $data['sort_order'] ?? $total ), 'updated_at' => current_time( 'mysql' ) );
			if ( $id ) Uptab_Nav_Store_Context::checked_write( $wpdb->update( $table, $fields, array( 'id' => $id, 'user_id' => $user ) ) );
			else { $fields['created_at'] = current_time( 'mysql' ); Uptab_Nav_Store_Context::checked_write( $wpdb->insert( $table, $fields ) ); $id = (int) $wpdb->insert_id; }
			return self::row( $user, $id );
		} );
	}
	public static function save_category( $user, $id, $data ) {
		return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $id, $data ) {
			global $wpdb;
			$table = Uptab_Nav_Store::table( 'userlib_categories' );
			$old = $id ? self::row( $user, $id, true ) : array(); if ( is_wp_error( $old ) ) return $old;
			$data = array_merge( $old, (array) $data );
			if ( ! is_string( $data['title'] ?? null ) ) return new WP_Error( 'uptab_category_bad', '分类名称无效', array( 'status' => 400 ) );
			$title = Uptab_Nav_Store_Context::text( $data['title'], 160 ); $parent = (int) ( $data['parent_id'] ?? 0 );
			if ( ! $title ) return new WP_Error( 'uptab_category_bad', '分类名称不能为空', array( 'status' => 400 ) );
			$cursor = $parent; $depth = 0;
			while ( $cursor ) {
				if ( $cursor === (int) $id || ++$depth >= 20 ) return new WP_Error( 'uptab_category_cycle', '分类存在循环或超过 20 层', array( 'status' => 400 ) );
				$row = self::row( $user, $cursor, true ); if ( is_wp_error( $row ) ) return $row; $cursor = $row['parent_id'];
			}
			$count = (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$table} WHERE user_id=%d", $user ) ) );
			if ( ! $id && $count >= 500 ) return new WP_Error( 'uptab_categories_full', '分类最多 500 个', array( 'status' => 400 ) );
			// 移动整个分支时也检查后代深度。
			$all = self::categories( $user );
			foreach ( $all as $child ) { $seen = array(); $c = $child['id']; $d = 0; while ( $c ) { if ( isset( $seen[$c] ) || ++$d > 20 ) return new WP_Error( 'uptab_category_cycle', '分类超过 20 层', array( 'status' => 400 ) ); $seen[$c] = true; if ( $c === (int) $id ) $c = $parent; else { $r = self::row( $user, $c, true ); $c = $r['parent_id']; } } }
			$fields = array( 'user_id' => $user, 'parent_id' => $parent, 'title' => $title, 'sort_order' => (int) ( $data['sort_order'] ?? $count ) );
			if ( $id ) Uptab_Nav_Store_Context::checked_write( $wpdb->update( $table, $fields, array( 'id' => $id, 'user_id' => $user ) ) );
			else { Uptab_Nav_Store_Context::checked_write( $wpdb->insert( $table, $fields ) ); $id = (int) $wpdb->insert_id; }
			return self::row( $user, $id, true );
		} );
	}
	public static function remove( $user, $id, $categories = false ) {
		return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $id, $categories ) {
			global $wpdb;
			$row = self::row( $user, $id, $categories ); if ( is_wp_error( $row ) ) return $row;
			if ( $categories ) {
				$lib = Uptab_Nav_Store::table( 'userlib' ); $cats = Uptab_Nav_Store::table( 'userlib_categories' );
				if ( Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$lib} WHERE user_id=%d AND category_id=%d LIMIT 1", $user, $id ) ) ) || Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$cats} WHERE user_id=%d AND parent_id=%d LIMIT 1", $user, $id ) ) ) ) return new WP_Error( 'uptab_category_not_empty', '请先移动书签和子分类', array( 'status' => 409 ) );
			}
			Uptab_Nav_Store_Context::checked_write( $wpdb->delete( Uptab_Nav_Store::table( $categories ? 'userlib_categories' : 'userlib' ), array( 'id' => $id, 'user_id' => $user ) ) );
			return array( 'id' => (int) $id );
		} );
	}
}
