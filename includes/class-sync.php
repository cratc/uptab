<?php
/** Version checks and receipts for ordinary REST writes, under the existing user lock. */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Sync {
	public static function init() {
		add_filter( 'rest_dispatch_request', array( __CLASS__, 'dispatch' ), 10, 4 );
	}
	public static function dispatch( $result, $request, $route, $handler ) {
		if ( null !== $result || 0 !== strpos( $request->get_route(), '/uptab/v1/' ) || ! in_array( $request->get_method(), array( 'POST', 'DELETE', 'PUT', 'PATCH' ), true ) ) return $result;
		$revision = (string) $request->get_header( 'x-uptab-revision' );
		if ( '' === $revision ) return $result; // Legacy requests retain their original behavior.
		if ( ! preg_match( '/^\d+$/D', $revision ) ) return new WP_Error( 'uptab_operation_invalid', '保存版本无效', array( 'status' => 400 ) );
		$user = get_current_user_id();
		if ( ! $user ) return new WP_Error( 'uptab_need_login', '请登录后保存', array( 'status' => 401 ) );
		// Permissions have already run in WP_REST_Server before this filter.
		$operation = array( 'operation_id' => $request->get_header( 'x-uptab-operation' ), 'expected_revision' => (int) $revision, 'route' => $request->get_route(), 'method' => $request->get_method(), 'data' => $request->get_params() );
		$envelope = Uptab_Nav_Operations::execute( $user, $operation, function () use ( $handler, $request ) {
			$response = call_user_func( $handler['callback'], $request );
			if ( $response instanceof WP_REST_Response ) return $response->get_data();
			return $response;
		} );
		if ( is_wp_error( $envelope ) ) {
			if ( 'uptab_revision_conflict' === $envelope->get_error_code() ) $envelope->add_data( array( 'status' => 409, 'outcome' => 'failed', 'revision' => Uptab_Nav_Operations::revision( $user ) ) );
			return $envelope;
		}
		return array_merge( (array) $envelope['result'], array( 'revision' => $envelope['revision'], 'operation_id' => $envelope['operation_id'] ) );
	}
}
Uptab_Nav_Sync::init();
