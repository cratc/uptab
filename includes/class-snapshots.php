<?php
/** @internal 恢复范围为桌面/私有库，明确不包含设置或图片。 */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Snapshots {
	public static function capture( $user, $scope = 'desktop,userlib' ) {
		if ( 'full' === $scope ) return array( 'full' => Uptab_Nav_Full_Backup::export( $user ) );
		if ( ! in_array( $scope, array( 'desktop', 'userlib', 'desktop,userlib' ), true ) ) return new WP_Error( 'uptab_snapshot_scope', '恢复范围无效', array( 'status' => 400 ) );
		global $wpdb;
		$data = array();
		if ( strpos( $scope, 'desktop' ) !== false ) $data['desktop'] = Uptab_Nav_Store::export_data( $user );
		if ( strpos( $scope, 'userlib' ) !== false ) {
			$cats = Uptab_Nav_Userlib::categories( $user ); $map = array();
			foreach ( $cats as $i => $cat ) $map[ $cat['id'] ] = $i;
			foreach ( $cats as &$cat ) { $cat['parent_index'] = $cat['parent_id'] ? $map[ $cat['parent_id'] ] : -1; unset( $cat['id'], $cat['parent_id'] ); } unset( $cat );
			$table = Uptab_Nav_Store::table( 'userlib' );
			$items = Uptab_Nav_Store_Context::checked_read( $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id=%d ORDER BY sort_order,id", $user ), ARRAY_A ) );
			foreach ( $items as &$item ) { $item['category_index'] = $item['category_id'] ? $map[ $item['category_id'] ] : -1; unset( $item['id'], $item['user_id'], $item['category_id'], $item['item_id'], $item['url_key'] ); } unset( $item );
			$data['userlib'] = array( 'categories' => $cats, 'items' => $items );
		}
		return $data;
	}
	public static function create_locked( $user, $scope = 'desktop,userlib' ) {
		global $wpdb;
		$data = self::capture( $user, $scope ); if ( is_wp_error( $data ) ) return $data;
		$table = Uptab_Nav_Store::table( 'snapshots' );
		Uptab_Nav_Store_Context::checked_write( $wpdb->insert( $table, array( 'user_id' => $user, 'scope' => $scope, 'revision' => Uptab_Nav_Operations::revision( $user ), 'data' => wp_json_encode( $data ), 'created_at' => current_time( 'mysql' ) ) ) );
		$id = (int) $wpdb->insert_id;
		$older = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col( $wpdb->prepare( "SELECT id FROM {$table} WHERE user_id=%d ORDER BY id DESC LIMIT 100000 OFFSET 5", $user ) ) );
		foreach ( $older as $old ) Uptab_Nav_Store_Context::checked_write( $wpdb->delete( $table, array( 'user_id' => $user, 'id' => $old ) ) );
		return array( 'id' => $id, 'scope' => $scope );
	}
	public static function create( $user, $scope ) { return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $scope ) { return self::create_locked( $user, $scope ); } ); }
	public static function listing( $user ) {
		global $wpdb; $table = Uptab_Nav_Store::table( 'snapshots' );
		return Uptab_Nav_Store_Context::checked_read( $wpdb->get_results( $wpdb->prepare( "SELECT id,scope,revision,created_at FROM {$table} WHERE user_id=%d ORDER BY id DESC", $user ), ARRAY_A ) );
	}
	public static function read( $user, $id ) {
		global $wpdb; $table = Uptab_Nav_Store::table( 'snapshots' );
		$row = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id=%d AND id=%d", $user, $id ), ARRAY_A ) );
		if ( ! $row ) return new WP_Error( 'uptab_snapshot_missing', '恢复点不在当前账号中', array( 'status' => 404 ) );
		unset( $row['user_id'] ); $row['data'] = json_decode( $row['data'], true ); return $row;
	}
}
