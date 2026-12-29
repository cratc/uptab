<?php
class Uptab_Nav_Weather_Widget_Test extends Uptab_Nav_Test_Case {
	public function test_weather_cache_preserves_success_during_failure_and_uses_fixed_host() {
		update_option( 'uptab_nav_weather_mode', 'noncommercial' );
		$args = array( 'latitude' => 39.9, 'longitude' => 116.4 ); $calls = 0;
		$mock = function ( $pre, $args, $url ) use ( &$calls ) { $calls++; $this->assertStringStartsWith( 'https://api.open-meteo.com/', $url ); return array( 'response'=>array('code'=>200), 'body'=>wp_json_encode(array('current'=>array('temperature_2m'=>20,'time'=>'2026-10-30'),'daily'=>array('time'=>array('2026-10-30')))), 'headers'=>array() ); };
		add_filter( 'pre_http_request', $mock, 10, 3 ); try { $one = Uptab_Nav_Widget_Weather::data( $args ); $two = Uptab_Nav_Widget_Weather::data( $args ); } finally { remove_filter( 'pre_http_request', $mock, 10 ); }
		$this->assertSame( 1, $calls ); $this->assertSame( $one, $two );
		global $wpdb; $wpdb->query( "DELETE FROM {$wpdb->options} WHERE option_name LIKE '_transient_uptab_weather_%' AND option_name NOT LIKE '%_last'" ); wp_cache_flush();
		$fail = function () { return new WP_Error( 'offline', 'offline' ); }; add_filter( 'pre_http_request', $fail ); try { $old = Uptab_Nav_Widget_Weather::data( $args ); } finally { remove_filter( 'pre_http_request', $fail ); }
		$this->assertTrue( $old['stale'] ); $this->assertSame( 20, $old['current']['temperature_2m'] );
		delete_option( 'uptab_nav_weather_mode' ); $this->assertSame( 'unconfigured', Uptab_Nav_Widget_Weather::data( $args )['status'] );
	}
}
