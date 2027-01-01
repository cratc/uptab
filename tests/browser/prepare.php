<?php
/** Run via wp eval-file against the isolated browser test site only. */
global $wpdb;
if ( 'cli' !== PHP_SAPI || ! preg_match( '/^uptab_nav_test_[a-z0-9_]+$/', DB_NAME ) ) {
	throw new RuntimeException( 'Browser fixtures require an isolated uptab_nav_test_ database.' );
}
$uptab_test_url = getenv( 'UPTAB_TEST_SITE_URL' );
$uptab_output = getenv( 'UPTAB_TEST_FIXTURE_PATH' );
if ( ! $uptab_test_url || ! $uptab_output || ! preg_match( '~^http://uptab\.test:[0-9]+$~', $uptab_test_url ) ) {
	throw new RuntimeException( 'Set UPTAB_TEST_SITE_URL and UPTAB_TEST_FIXTURE_PATH; credentials must be stored outside the web root.' );
}
update_option( 'home', $uptab_test_url );
update_option( 'siteurl', $uptab_test_url );
update_option( 'permalink_structure', '/%postname%/' );
$uptab_name = 'uptab-browser-' . wp_generate_password( 8, false );
$uptab_password = wp_generate_password( 28, true );
$uptab_user = wp_insert_user( array( 'user_login' => $uptab_name, 'user_pass' => $uptab_password, 'role' => 'subscriber' ) );
if ( is_wp_error( $uptab_user ) ) throw new RuntimeException( 'Could not create browser test user.' );
$uptab_board = json_decode( file_get_contents( dirname( __DIR__, 2 ) . '/frontend/tests/fixtures/board.json' ), true );
$uptab_result = Uptab_Nav_Store::import_data( $uptab_user, $uptab_board );
if ( is_wp_error( $uptab_result ) ) throw new RuntimeException( 'Could not seed test board.' );
$uptab_second_name = 'uptab-browser-' . wp_generate_password( 8, false );
$uptab_second_password = wp_generate_password( 28, true );
$uptab_second_user = wp_insert_user( array( 'user_login' => $uptab_second_name, 'user_pass' => $uptab_second_password, 'role' => 'subscriber' ) );
if ( is_wp_error( $uptab_second_user ) ) throw new RuntimeException( 'Could not create second browser test user.' );
$uptab_second_board = $uptab_board;
$uptab_second_board['pages'][0]['title'] = '账号 B 专用';
$uptab_second_board['notes'][0]['content'] = '账号 B 私有正文';
$uptab_result = Uptab_Nav_Store::import_data( $uptab_second_user, $uptab_second_board );
if ( is_wp_error( $uptab_result ) ) throw new RuntimeException( 'Could not seed second test board.' );
$uptab_page = wp_insert_post( array( 'post_type' => 'page', 'post_status' => 'publish', 'post_title' => 'Uptab browser tests' ) );
update_post_meta( $uptab_page, '_wp_page_template', 'uptab-nav-page' );
file_put_contents( $uptab_output, wp_json_encode( array(
	'login' => $uptab_name, 'password' => $uptab_password, 'userId' => $uptab_user,
	'pageUrl' => $uptab_test_url . '/?page_id=' . $uptab_page,
	'second' => array( 'login' => $uptab_second_name, 'password' => $uptab_second_password, 'userId' => $uptab_second_user ),
	'versions' => array( 'wordpress' => get_bloginfo( 'version' ), 'php' => PHP_VERSION, 'mysql' => $wpdb->db_version() ),
) ) );
echo "Browser fixtures ready; credentials were saved outside the web root.\n";
