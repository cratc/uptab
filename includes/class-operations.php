<?php
/** @internal 用户版本、原子批量回执。回执只保存当前账号结果。 */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Operations {
	public static function revision( $user ) {
		global $wpdb;
		$table = Uptab_Nav_Store::table( 'user_state' );
		return (int) Uptab_Nav_Store_Context::checked_read( $wpdb->get_var( $wpdb->prepare( "SELECT revision FROM {$table} WHERE user_id=%d", $user ) ) );
	}
	public static function advance( $user ) {
		global $wpdb;
		$table = Uptab_Nav_Store::table( 'user_state' );
		Uptab_Nav_Store_Context::checked_write( $wpdb->query( $wpdb->prepare( "INSERT INTO {$table} (user_id,revision) VALUES (%d,1) ON DUPLICATE KEY UPDATE revision=revision+1", $user ) ) );
		return self::revision( $user );
	}
	/** 比较业务字段，时间戳变化和回执/快照不算业务修改。 */
	public static function fingerprint( $user ) {
		global $wpdb;
		$data = array();
		foreach ( array( 'pages', 'items', 'notes', 'userlib', 'userlib_categories', 'media' ) as $name ) {
			$table = Uptab_Nav_Store::table( $name );
			$rows = Uptab_Nav_Store_Context::checked_read( $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id=%d ORDER BY id", $user ), ARRAY_A ) );
			foreach ( $rows as &$row ) unset( $row['created_at'], $row['updated_at'] );
			unset( $row );
			$data[ $name ] = $rows;
		}
		$data['settings'] = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col( $wpdb->prepare( "SELECT meta_value FROM {$wpdb->usermeta} WHERE user_id=%d AND meta_key='uptab_settings' ORDER BY umeta_id", $user ) ) );
		return hash( 'sha256', wp_json_encode( $data ) );
	}
	public static function receipt( $user, $id ) {
		global $wpdb;
		$table = Uptab_Nav_Store::table( 'operations' );
		$row = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id=%d AND operation_id=%s", $user, $id ), ARRAY_A ) );
		return $row ? json_decode( $row['result'], true ) : new WP_Error( 'uptab_operation_missing', '没有已确认回执，请核对数据后再决定', array( 'status' => 404, 'outcome' => 'unknown' ) );
	}
	private static function canonical( $value ) {
		if ( ! is_array( $value ) ) return $value;
		if ( $value && array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) ksort( $value );
		return array_map( array( __CLASS__, 'canonical' ), $value );
	}
	public static function execute( $user, $request, $write ) {
		if ( ! is_array( $request ) || ! is_string( $request['operation_id'] ?? null ) || ! preg_match( '/^[a-zA-Z0-9_-]{12,80}$/D', $request['operation_id'] ) || ! is_int( $request['expected_revision'] ?? null ) || $request['expected_revision'] < 0 ) return new WP_Error( 'uptab_operation_invalid', '缺少有效操作编号或预览版本', array( 'status' => 400 ) );
		$digest = hash( 'sha256', wp_json_encode( self::canonical( $request ) ) );
		return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $request, $write, $digest ) {
			global $wpdb;
			$table = Uptab_Nav_Store::table( 'operations' );
			$row = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id=%d AND operation_id=%s", $user, $request['operation_id'] ), ARRAY_A ) );
			if ( $row ) return hash_equals( $row['digest'], $digest ) ? json_decode( $row['result'], true ) : new WP_Error( 'uptab_operation_conflict', '同一操作编号的内容发生变化', array( 'status' => 409 ) );
			if ( self::revision( $user ) !== $request['expected_revision'] ) return new WP_Error( 'uptab_revision_conflict', '预览后数据已变化，请重新预览', array( 'status' => 409 ) );
			$before = self::fingerprint( $user );
			$result = call_user_func( $write );
			if ( is_wp_error( $result ) ) return $result;
			$revision = $before !== self::fingerprint( $user ) ? self::advance( $user ) : self::revision( $user );
			$result = array( 'operation_id' => $request['operation_id'], 'revision' => $revision, 'status' => 'confirmed', 'result' => $result );
			Uptab_Nav_Store_Context::checked_write( $wpdb->insert( $table, array( 'user_id' => $user, 'operation_id' => $request['operation_id'], 'digest' => $digest, 'result' => wp_json_encode( $result ), 'created_at' => current_time( 'mysql' ) ) ) );
			return $result;
		}, true );
	}
}
