<?php
/** Run after prepare.php, only against the disposable WordPress browser site. */
if ( 'cli' !== PHP_SAPI || ! preg_match( '/^uptab_nav_test_[a-z0-9_]+$/', DB_NAME ) ) throw new RuntimeException( 'Requires an isolated test database.' );
$uptab_library_fixture_path = getenv( 'UPTAB_TEST_FIXTURE_PATH' );
if ( ! $uptab_library_fixture_path || ! is_file( $uptab_library_fixture_path ) ) throw new RuntimeException( 'Run the browser fixture preparation first.' );
$uptab_library_fixture = json_decode( file_get_contents( $uptab_library_fixture_path ), true );
if ( ! post_type_exists( 'sites' ) || ! taxonomy_exists( 'favorites' ) ) throw new RuntimeException( 'Install library-test-types.php in the disposable site mu-plugins first.' );
if ( ! wp_get_theme()->exists() ) {
	if ( ! wp_get_theme( 'twentytwentyfive' )->exists() ) throw new RuntimeException( 'Install a real test theme before running the browser checks.' );
	switch_theme( 'twentytwentyfive' );
}
$uptab_library_root = wp_insert_term( '仓库回归', 'favorites' );
if ( is_wp_error( $uptab_library_root ) ) throw new RuntimeException( 'Use a fresh test database for the library fixture.' );
$uptab_library_child = wp_insert_term( '工具子分类', 'favorites', array( 'parent' => $uptab_library_root['term_id'] ) );
if ( is_wp_error( $uptab_library_child ) ) throw new RuntimeException( 'Could not create library child category.' );
for ( $uptab_library_index = 1; $uptab_library_index <= 40; $uptab_library_index++ ) {
	$uptab_library_title = sprintf( '仓库验证网站 %02d', $uptab_library_index );
	$uptab_library_id = wp_insert_post( array( 'post_type' => 'sites', 'post_status' => 'publish', 'post_title' => $uptab_library_title, 'post_content' => '用于验证主站与个人桌面的联系。' ), true );
	if ( is_wp_error( $uptab_library_id ) ) throw new RuntimeException( 'Could not create library site.' );
	update_post_meta( $uptab_library_id, '_sites_link', sprintf( 'https://catalog-%02d.example.test/path', $uptab_library_index ) );
	update_post_meta( $uptab_library_id, '_sites_sescribe', '主站收录的网站，可复制到个人桌面。' );
	update_post_meta( $uptab_library_id, '_thumbnail', site_url( '/wp-includes/images/w-logo-blue.png' ) );
	wp_set_object_terms( $uptab_library_id, array( (int) $uptab_library_child['term_id'] ), 'favorites' );
	if ( 1 === $uptab_library_index ) $uptab_library_fixture['library'] = array( 'siteId' => $uptab_library_id, 'detailUrl' => get_permalink( $uptab_library_id ), 'siteTitle' => $uptab_library_title, 'rootName' => '仓库回归', 'childName' => '工具子分类' );
}
flush_rewrite_rules( false );
file_put_contents( $uptab_library_fixture_path, wp_json_encode( $uptab_library_fixture ) );
echo 'Library browser fixtures ready.' . PHP_EOL;
