<?php
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Widget_Weather {
	public static function data( $args ) {
		$mode = get_option( 'uptab_nav_weather_mode', 'disabled' );
		if ( ! in_array( $mode, array( 'noncommercial', 'commercial' ), true ) ) return array( 'ok' => false, 'status' => 'unconfigured', 'message' => '天气服务未启用。管理员需按使用性质配置 Open-Meteo。', 'items' => array() );
		$query = sanitize_text_field( $args['query'] ?? '' );
		if ( $query ) {
			if ( mb_strlen( $query ) < 2 || mb_strlen( $query ) > 80 ) return new WP_Error( 'uptab_weather_city', '城市查询应为 2–80 个字', array( 'status' => 400 ) );
			$url = add_query_arg( array( 'name' => $query, 'count' => 8, 'language' => 'zh', 'format' => 'json' ), 'https://geocoding-api.open-meteo.com/v1/search' );
		} else {
			$lat = $args['latitude'] ?? null; $lon = $args['longitude'] ?? null;
			if ( ! is_numeric( $lat ) || ! is_numeric( $lon ) || abs( (float) $lat ) > 90 || abs( (float) $lon ) > 180 ) return new WP_Error( 'uptab_weather_city', '请先选择城市', array( 'status' => 400 ) );
			$url = add_query_arg( array( 'latitude' => round( (float) $lat, 3 ), 'longitude' => round( (float) $lon, 3 ), 'current' => 'temperature_2m,weather_code', 'daily' => 'temperature_2m_max,temperature_2m_min', 'forecast_days' => 3, 'timezone' => 'auto' ), 'https://' . ( 'commercial' === $mode ? 'customer-api' : 'api' ) . '.open-meteo.com/v1/forecast' );
			if ( 'commercial' === $mode ) { if ( ! defined( 'UPTAB_NAV_WEATHER_API_KEY' ) || ! UPTAB_NAV_WEATHER_API_KEY ) return array( 'ok' => false, 'status' => 'unconfigured', 'message' => '商业天气服务缺少 API Key', 'items' => array() ); $url = add_query_arg( 'apikey', UPTAB_NAV_WEATHER_API_KEY, $url ); }
		}
		$key = 'uptab_weather_' . md5( $mode . '|' . $url ); $cached = get_transient( $key ); if ( false !== $cached ) return $cached;
		$last = get_transient( $key . '_last' );
		$response = wp_safe_remote_get( $url, array( 'timeout' => 6, 'redirection' => 0, 'limit_response_size' => 131072 ) );
		$data = ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) ? json_decode( wp_remote_retrieve_body( $response ), true ) : null;
		if ( ! is_array( $data ) || ( $query ? ! array_key_exists( 'results', $data ) && ! isset( $data['generationtime_ms'] ) : ! isset( $data['current']['temperature_2m'], $data['current']['time'], $data['daily']['time'] ) ) ) {
			$result = $last ?: array( 'ok' => false, 'items' => array(), 'updated' => '', 'message' => '天气服务暂时不可用' ); $result['stale'] = true; $result['status'] = 'failed'; $result['message'] = '天气刷新失败，保留上次结果'; set_transient( $key, $result, 60 ); return $result;
		}
		$result = array( 'ok' => true, 'status' => 'fresh', 'stale' => false, 'updated' => gmdate( 'c' ), 'label' => 'Open-Meteo', 'source' => 'https://open-meteo.com/', 'items' => array() );
		if ( $query ) $result['cities'] = array_map( function ( $city ) { return array_intersect_key( $city, array_flip( array( 'name','latitude','longitude','country','admin1','timezone' ) ) ); }, $data['results'] ?? array() );
		else { $result['current'] = $data['current']; $result['forecast'] = $data['daily']; $result['timezone'] = $data['timezone'] ?? 'UTC'; }
		set_transient( $key, $result, 600 ); set_transient( $key . '_last', $result, DAY_IN_SECONDS ); return $result;
	}
}
Uptab_Nav_Widgets::register( 'weather', array( 'label' => '天气', 'data' => array( 'Uptab_Nav_Widget_Weather', 'data' ) ) );
