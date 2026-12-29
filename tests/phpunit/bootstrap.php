<?php
/** Integration tests must use an explicitly configured, disposable database. */
$uptab_tests_dir = getenv( 'WP_TESTS_DIR' );
$uptab_config    = getenv( 'UPTAB_WP_TESTS_CONFIG' );

if ( ! $uptab_tests_dir || ! is_file( $uptab_tests_dir . '/includes/bootstrap.php' ) || ! $uptab_config || ! is_file( $uptab_config ) ) {
	throw new RuntimeException( 'Set WP_TESTS_DIR and UPTAB_WP_TESTS_CONFIG to an isolated WordPress test framework and configuration. See docs/testing.md.' );
}

require_once $uptab_config;
if ( ! defined( 'DB_NAME' ) || ! preg_match( '/^uptab_nav_test_[a-z0-9_]+$/', DB_NAME ) || ! isset( $table_prefix ) || 'uptabtest_' !== $table_prefix ) {
	throw new RuntimeException( 'Refusing to run: DB_NAME must start with uptab_nav_test_ and table_prefix must be uptabtest_.' );
}

define( 'WP_TESTS_CONFIG_FILE_PATH', $uptab_config );
define( 'UPTAB_RUNNING_INTEGRATION_TESTS', true );
if ( ! defined( 'UPTAB_NAV_PRIVATE_MEDIA_DIR' ) ) define( 'UPTAB_NAV_PRIVATE_MEDIA_DIR', sys_get_temp_dir() . '/uptab-nav-private-test-media' );
if ( ! is_dir( UPTAB_NAV_PRIVATE_MEDIA_DIR ) ) mkdir( UPTAB_NAV_PRIVATE_MEDIA_DIR, 0700, true );
define( 'WP_TESTS_PHPUNIT_POLYFILLS_PATH', dirname( __DIR__, 2 ) . '/vendor/yoast/phpunit-polyfills' );
require_once $uptab_tests_dir . '/includes/functions.php';
tests_add_filter( 'muplugins_loaded', function () {
	require dirname( __DIR__, 2 ) . '/uptab-nav.php';
} );
require $uptab_tests_dir . '/includes/bootstrap.php';

Uptab_Nav_Install::install_tables();

abstract class Uptab_Nav_Test_Case extends WP_UnitTestCase {
	public function set_up() {
		$this->clear_plugin_tables();
		parent::set_up();
		global $wp_rest_server;
		$wp_rest_server = new WP_REST_Server();
		do_action( 'rest_api_init', $wp_rest_server );
	}

	public function tear_down() {
		unset( $_COOKIE[ LOGGED_IN_COOKIE ], $_SERVER['HTTP_ORIGIN'], $_SERVER['HTTP_REFERER'], $_SERVER['HTTP_SEC_FETCH_SITE'], $_SERVER['HTTP_X_WP_NONCE'] );
		wp_set_current_user( 0 );
		try {
			parent::tear_down();
		} finally {
			$this->clear_plugin_tables();
		}
	}

	private function clear_plugin_tables() {
		global $wpdb;
		// Plugin transactions commit independently. WP leaves autocommit disabled,
		// so cleanup must run after its rollback and be explicitly committed.
		foreach ( array( 'notes', 'items', 'pages', 'userlib', 'userlib_categories', 'operations', 'user_state', 'snapshots', 'media' ) as $table ) {
			if ( false === $wpdb->query( 'DELETE FROM ' . Uptab_Nav_Store::table( $table ) ) ) {
				throw new RuntimeException( 'Could not clear isolated plugin test data.' );
			}
		}
		if ( false === $wpdb->query( 'COMMIT' ) ) {
			throw new RuntimeException( 'Could not commit isolated test cleanup.' );
		}
	}

	protected function request( $method, $route, $data = array(), $headers = array() ) {
		$request = new WP_REST_Request( $method, '/uptab/v1' . $route );
		if ( in_array( $method, array( 'GET', 'HEAD' ), true ) ) $request->set_query_params( $data );
		else $request->set_body_params( $data );
		foreach ( $headers as $name => $value ) {
			$request->set_header( $name, $value );
		}
		$response = rest_get_server()->dispatch( $request );
		return apply_filters( 'rest_post_dispatch', $response, rest_get_server(), $request );
	}
}
