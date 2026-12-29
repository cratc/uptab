<?php

class Uptab_Nav_Session_Test extends Uptab_Nav_Test_Case {
	private function login_cookie() {
		$id = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		$_COOKIE[ LOGGED_IN_COOKIE ] = wp_generate_auth_cookie( $id, time() + HOUR_IN_SECONDS, 'logged_in' );
		wp_set_current_user( 0 );
		return $id;
	}

	public function routes() {
		return array( array( '/session' ), array( '/session/1793318400000' ) );
	}

	/** @dataProvider routes */
	public function test_guest_never_receives_user_nonce( $route ) {
		wp_set_current_user( 0 );
		$response = $this->request( 'GET', $route );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 0, $response->get_data()['user_id'] );
		$this->assertSame( '', $response->get_data()['nonce'] );
	}

	/** @dataProvider routes */
	public function test_valid_cookie_without_origin_or_nonce_recovers_session( $route ) {
		$id = $this->login_cookie();
		$this->assertTrue( rest_cookie_check_errors( null ) );
		$response = $this->request( 'GET', $route );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $id, $response->get_data()['user_id'] );
		$this->assertNotFalse( wp_verify_nonce( $response->get_data()['nonce'], 'wp_rest' ) );
		$this->assertStringContainsString( 'no-store', $response->get_headers()['Cache-Control'] );
		$this->assertSame( '0', $response->get_headers()['X-Accel-Expires'] );
	}

	/** @dataProvider routes */
	public function test_explicit_same_origin_can_recover_session( $route ) {
		$id = $this->login_cookie();
		$response = $this->request( 'GET', $route, array(), array( 'Origin' => home_url() ) );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $id, $response->get_data()['user_id'] );
	}

	public function untrusted_origins() {
		$cases = array();
		foreach ( array( '/session', '/session/1793318400000' ) as $route ) {
			foreach ( array( 'http://evil.uptab.test', 'http://uptab.test:8109', 'https://uptab.test', 'null', 'http://uptab.test.evil.test', 'http://uptab.test@evil.test' ) as $origin ) {
				$cases[] = array( $route, $origin );
			}
		}
		return $cases;
	}

	/** @dataProvider untrusted_origins */
	public function test_untrusted_origin_cannot_get_a_user_nonce( $route, $origin ) {
		$this->login_cookie();
		$response = $this->request( 'GET', $route, array(), array( 'Origin' => $origin ) );
		$this->assertSame( 403, $response->get_status() );
		$this->assertArrayNotHasKey( 'nonce', $response->get_data() );
	}

	/** @dataProvider routes */
	public function test_same_site_without_origin_is_not_same_origin( $route ) {
		$this->login_cookie();
		$response = $this->request( 'GET', $route, array(), array( 'Sec-Fetch-Site' => 'same-site', 'Referer' => 'http://evil.uptab.test/' ) );
		$this->assertSame( 403, $response->get_status() );
	}

	/** @dataProvider routes */
	public function test_invalid_cookie_stays_guest( $route ) {
		$this->login_cookie();
		$_COOKIE[ LOGGED_IN_COOKIE ] .= 'tampered';
		$response = $this->request( 'GET', $route );
		$this->assertSame( 0, $response->get_data()['user_id'] );
	}
}
