<?php
/** Run exclusively in the disposable browser test site before prepare.php. */
if ( 'cli' !== PHP_SAPI || ! defined( 'ABSPATH' ) || ! preg_match( '/^uptab_nav_test_[a-z0-9_]+$/', DB_NAME ) || ! getenv( 'UPTAB_TEST_SITE_URL' ) || ! preg_match( '~^http://uptab\.test:\d+$~', getenv( 'UPTAB_TEST_SITE_URL' ) ) ) throw new RuntimeException( 'Disposable test site required.' );
global $wpdb;
$tables = array( 'pages', 'items', 'notes', 'submissions', 'wallpapers', 'hot_sources', 'userlib', 'userlib_categories', 'user_state', 'operations', 'snapshots', 'media' );
$exists = function ( $name ) use ( $wpdb ) { $table = $wpdb->prefix . 'uptab_' . $name; return $table === $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) ); };
$theme_count = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts}" );
define( 'WP_UNINSTALL_PLUGIN', 'uptab-nav/uptab-nav.php' );
require dirname( __DIR__, 2 ) . '/uninstall.php';
foreach ( $tables as $name ) if ( ! $exists( $name ) ) throw new RuntimeException( 'Default uninstall deleted data.' );
define( 'UPTAB_NAV_UNINSTALL_DROP_TABLES', true );
require dirname( __DIR__, 2 ) . '/uninstall.php';
foreach ( $tables as $name ) if ( $exists( $name ) ) throw new RuntimeException( 'Explicit cleanup left plugin table.' );
if ( $theme_count !== (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts}" ) ) throw new RuntimeException( 'Uninstall changed WordPress posts.' );
Uptab_Nav_Install::activate();
echo "PASS uninstall: default retains 12 tables; explicit cleanup drops owned tables and preserves WordPress posts.\n";
