<?php
/** Real HTTP adapter check, isolated database only. Does not enable production weather. */
if ( 'cli' !== PHP_SAPI ) exit;
require 'D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/src/wp-load.php';
if ( ! preg_match( '/^uptab_nav_test_[a-z0-9_]+$/', DB_NAME ) ) throw new RuntimeException( 'Disposable database required' );
$previous = get_option( 'uptab_nav_weather_mode', 'disabled' );
$report = array( 'checked_at' => gmdate( 'c' ), 'adapter' => 'WordPress REST -> Open-Meteo real HTTP', 'commercial' => 'Not tested: paid API key not configured' );
try {
	update_option( 'uptab_nav_weather_mode', 'noncommercial' );
	$server = rest_get_server();
	$city = new WP_REST_Request( 'GET', '/uptab/v1/widgets/weather' ); $city->set_param( 'query', 'Beijing' );
	$response = $server->dispatch( $city ); $data = $response->get_data();
	$report['city'] = array( 'http' => $response->get_status(), 'ok' => $data['ok'] ?? false, 'cities' => count( $data['cities'] ?? array() ), 'message' => $data['message'] ?? '' );
	$weather = new WP_REST_Request( 'GET', '/uptab/v1/widgets/weather' ); $weather->set_param( 'latitude', 39.904 ); $weather->set_param( 'longitude', 116.407 );
	$response = $server->dispatch( $weather ); $data = $response->get_data();
	$report['forecast'] = array( 'http' => $response->get_status(), 'ok' => $data['ok'] ?? false, 'status' => $data['status'] ?? '', 'source' => $data['source'] ?? '', 'updated' => $data['updated'] ?? '', 'message' => $data['message'] ?? '' );
	$report['passed'] = $report['city']['ok'] && $report['city']['cities'] > 0 && $report['forecast']['ok'];
} finally { update_option( 'uptab_nav_weather_mode', $previous ); }
file_put_contents( dirname( __DIR__ ) . '/docs/round2-weather-live.json', wp_json_encode( $report, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE ) );
echo wp_json_encode( $report, JSON_UNESCAPED_UNICODE ) . "\n";
