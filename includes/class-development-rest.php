<?php
/** @internal 第一轮私有数据路由，共用原 REST 登录和 nonce 校验。 */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Development_REST {
	public static function register() {
		$routes = array(
			'/data/backup' => array( 'GET' ), '/data/restore' => array( 'POST' ),
			'/sync/status' => array( 'GET' ),
			'/data/preview' => array( 'POST' ), '/data/commit' => array( 'POST' ), '/data/migrate' => array( 'POST' ),
			'/snapshots' => array( 'GET', 'POST' ), '/snapshots/(?P<id>\d+)' => array( 'GET' ), '/snapshots/(?P<id>\d+)/restore' => array( 'POST' ),
			'/userlib/categories' => array( 'GET', 'POST' ), '/userlib/categories/(?P<id>\d+)' => array( 'GET', 'POST', 'DELETE' ),
			'/userlib' => array( 'GET', 'POST' ), '/userlib/(?P<id>\d+)' => array( 'GET', 'POST', 'DELETE' ),
			'/operations/(?P<operation_id>[a-zA-Z0-9_-]{12,80})' => array( 'GET' ),
		);
		foreach ( $routes as $path => $methods ) {
			$endpoints = array();
			foreach ( $methods as $method ) $endpoints[] = array( 'methods' => $method, 'permission_callback' => array( 'Uptab_Nav_REST', 'require_login' ), 'callback' => array( __CLASS__, 'dispatch' ) );
			register_rest_route( Uptab_Nav_REST::NS, $path, $endpoints, true );
		}
	}
	public static function dispatch( $request ) {
		try {
			$user = get_current_user_id(); $path = $request->get_route(); $method = $request->get_method(); $id = (int) $request['id'];
			$data = $request->get_json_params(); if ( ! is_array( $data ) ) $data = $request->get_params();
			if ( strpos( $path, '/data/backup' ) !== false ) return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user ) { return Uptab_Nav_Full_Backup::export( $user, true ); } );
			if ( strpos( $path, '/data/restore' ) !== false ) return Uptab_Nav_Full_Backup::restore( $user, $data );
			if ( strpos( $path, '/sync/status' ) !== false ) return array( 'revision' => Uptab_Nav_Operations::revision( $user ), 'user_id' => $user );
			if ( strpos( $path, '/operations/' ) !== false ) return Uptab_Nav_Operations::receipt( $user, $request['operation_id'] );
			if ( strpos( $path, '/data/preview' ) !== false ) return Uptab_Nav_Bulk_Data::preview( $user, $data );
			if ( strpos( $path, '/data/commit' ) !== false || strpos( $path, '/data/migrate' ) !== false ) return Uptab_Nav_Bulk_Data::commit( $user, $data );
			if ( strpos( $path, '/snapshots' ) !== false ) {
				if ( 'GET' === $method ) return $id ? Uptab_Nav_Snapshots::read( $user, $id ) : array( 'snapshots' => Uptab_Nav_Snapshots::listing( $user ), 'revision' => Uptab_Nav_Operations::revision( $user ) );
				if ( ! $id ) return Uptab_Nav_Snapshots::create( $user, $data['scope'] ?? 'desktop,userlib' );
				$data['snapshot_id'] = $id;
				return Uptab_Nav_Operations::execute( $user, $data, function () use ( $user, $id ) {
					$snapshot = Uptab_Nav_Snapshots::read( $user, $id ); if ( is_wp_error( $snapshot ) ) return $snapshot;
					if ( $snapshot['scope'] === 'full' ) return Uptab_Nav_Full_Backup::apply_locked( $user, $snapshot['data']['full'] );
					$payload = $snapshot['data']['desktop'] ?? Uptab_Nav_Store::export_data( $user );
					if ( isset( $snapshot['data']['userlib'] ) ) $payload['userlib'] = $snapshot['data']['userlib'];
					$plan = Uptab_Nav_Bulk_Data::plan( $user, array( 'data' => $payload, 'mode' => 'replace', 'duplicate_policy' => 'keep', 'restore_scope' => $snapshot['scope'] ), true );
					if ( is_wp_error( $plan ) ) return $plan;
					$before = Uptab_Nav_Snapshots::create_locked( $user, $snapshot['scope'] ); if ( is_wp_error( $before ) ) return $before;
					return Uptab_Nav_Bulk_Data::apply( $user, $plan );
				} );
			}
			$category = strpos( $path, '/userlib/categories' ) !== false;
			if ( 'GET' === $method ) {
				if ( $id ) { $row = Uptab_Nav_Userlib::row( $user, $id, $category ); return is_wp_error( $row ) ? $row : array( 'item' => $row ); }
				return $category ? array( 'categories' => Uptab_Nav_Userlib::categories( $user ) ) : Uptab_Nav_Userlib::listing( $user, $data );
			}
			$result = 'DELETE' === $method ? Uptab_Nav_Userlib::remove( $user, $id, $category ) : ( $category ? Uptab_Nav_Userlib::save_category( $user, $id, $data ) : Uptab_Nav_Userlib::save( $user, $id, $data ) );
			if ( is_wp_error( $result ) ) return $result;
			return array( 'item' => $result, 'revision' => Uptab_Nav_Operations::revision( $user ) );
		} catch ( Throwable $error ) { return new WP_Error( 'uptab_read_failed', '无法读取私有数据，请重试', array( 'status' => 500, 'outcome' => 'failed' ) ); }
	}
}
