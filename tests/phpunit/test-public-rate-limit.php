<?php
/** Public reads use a fixed window whose end does not move on each request. */
class Uptab_Nav_Public_Rate_Limit_Test extends Uptab_Nav_Test_Case {
	private $previous_ip;
	private $key;

	public function set_up() {
		parent::set_up();
		$this->previous_ip = isset( $_SERVER['REMOTE_ADDR'] ) ? $_SERVER['REMOTE_ADDR'] : null;
		$_SERVER['REMOTE_ADDR'] = '192.0.2.71';
		$this->key = 'uptab_rl_public_' . md5( $_SERVER['REMOTE_ADDR'] );
		delete_transient( $this->key );
		wp_set_current_user( 0 );
	}

	public function tear_down() {
		delete_transient( $this->key );
		if ( null === $this->previous_ip ) unset( $_SERVER['REMOTE_ADDR'] );
		else $_SERVER['REMOTE_ADDR'] = $this->previous_ip;
		parent::tear_down();
	}

	public function test_requests_do_not_extend_existing_window() {
		$end = time() + 20;
		set_transient( $this->key, array( 'count' => 12, 'reset' => $end ), 20 );
		$this->assertTrue( Uptab_Nav_REST::allow_public() );
		$entry = get_transient( $this->key );
		$this->assertSame( 13, $entry['count'] );
		$this->assertSame( $end, $entry['reset'] );
	}

	public function test_expired_window_resets_count_even_if_entry_remains() {
		set_transient( $this->key, array( 'count' => 60, 'reset' => time() - 1 ), 60 );
		$this->assertTrue( Uptab_Nav_REST::allow_public() );
		$entry = get_transient( $this->key );
		$this->assertSame( 1, $entry['count'] );
		$this->assertGreaterThan( time(), $entry['reset'] );
	}

	public function test_exhausted_window_returns_429_and_does_not_extend() {
		$entry = array( 'count' => 60, 'reset' => time() + 15 );
		set_transient( $this->key, $entry, 15 );
		$error = Uptab_Nav_REST::allow_public();
		$this->assertWPError( $error );
		$this->assertSame( 429, $error->get_error_data()['status'] );
		$this->assertSame( $entry, get_transient( $this->key ) );
	}
}
