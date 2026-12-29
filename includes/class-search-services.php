<?php
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Search_Services {
	public static function config() {
		return array( 'suggest' => defined( 'UPTAB_NAV_SUGGEST_PROVIDER' ) && 'bing' === UPTAB_NAV_SUGGEST_PROVIDER, 'translate' => defined( 'UPTAB_NAV_TRANSLATE_PROVIDER' ) && 'bing' === UPTAB_NAV_TRANSLATE_PROVIDER, 'source' => 'Bing' );
	}
	public static function suggestions( $request ) {
		if ( ! self::config()['suggest'] ) return array( 'suggestions' => array(), 'configured' => false );
		$query = sanitize_text_field( $request['q'] );
		if ( mb_strlen( $query ) < 2 || mb_strlen( $query ) > 120 ) return array( 'suggestions' => array() );
		$key = 'uptab_suggest_' . md5( $query ); $hit = get_transient( $key ); if ( false !== $hit ) return $hit;
		$response = wp_safe_remote_get( add_query_arg( 'query', $query, 'https://api.bing.com/osjson.aspx' ), array( 'timeout' => 3, 'redirection' => 0, 'limit_response_size' => 32768 ) );
		$data = ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) ? json_decode( wp_remote_retrieve_body( $response ), true ) : null;
		$rows = is_array( $data[1] ?? null ) ? array_values( array_filter( array_slice( $data[1], 0, 8 ), 'is_string' ) ) : array();
		$result = array( 'suggestions' => $rows, 'source' => 'Bing', 'status' => $data ? 'fresh' : 'failed' ); set_transient( $key, $result, $data ? 300 : 60 ); return $result;
	}
	public static function register() { register_rest_route( 'uptab/v1', '/search/suggestions', array( 'methods' => 'GET', 'permission_callback' => '__return_true', 'callback' => array( __CLASS__, 'suggestions' ) ) ); }
}
add_action( 'rest_api_init', array( 'Uptab_Nav_Search_Services', 'register' ) );
