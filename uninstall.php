<?php
/**
 * 卸载清理。
 *
 * 选项与每个用户的 uptab_settings 一律删除。
 * 插件数据表默认保留：误卸载不该把书签弄丢。
 * 要在卸载时一并删表，在 wp-config.php 里加一行：
 *   define( 'UPTAB_NAV_UNINSTALL_DROP_TABLES', true );
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

global $wpdb;

delete_option( 'uptab_nav_db_version' );
delete_option( 'uptab_nav_limits' );
delete_option( 'uptab_nav_version' );
delete_option( 'uptab_nav_weather_mode' );
delete_option( 'uptab_nav_library_version' );
delete_transient( 'uptab_nav_library_cats' );
delete_transient( 'uptab_nav_desktop_page' );
for ( $uptab_cache_slot = 0; $uptab_cache_slot < 64; $uptab_cache_slot++ ) {
	delete_transient( 'uptab_nav_library_page_' . $uptab_cache_slot );
}

$wpdb->query( "DELETE FROM {$wpdb->usermeta} WHERE meta_key = 'uptab_settings'" );
$wpdb->query( "DELETE FROM {$wpdb->usermeta} WHERE meta_key = '_uptab_restore_receipts'" );

if ( defined( 'UPTAB_NAV_UNINSTALL_DROP_TABLES' ) && UPTAB_NAV_UNINSTALL_DROP_TABLES ) {
	// Delete only owned opaque filenames, never the configured directory or unrelated files.
	if ( defined( 'UPTAB_NAV_PRIVATE_MEDIA_DIR' ) ) {
		$uptab_root = realpath( UPTAB_NAV_PRIVATE_MEDIA_DIR );
		if ( $uptab_root && is_dir( $uptab_root ) ) {
			$uptab_files = $wpdb->get_col( "SELECT filename FROM {$wpdb->prefix}uptab_media" );
			foreach ( (array) $uptab_files as $uptab_file ) {
				if ( preg_match( '/^[a-f0-9-]{36}\.bin$/D', $uptab_file ) ) {
					$uptab_path = $uptab_root . DIRECTORY_SEPARATOR . $uptab_file;
					if ( ! is_link( $uptab_path ) ) @unlink( $uptab_path );
				}
			}
		}
	}
	foreach ( array( 'pages', 'items', 'notes', 'submissions', 'wallpapers', 'hot_sources', 'userlib', 'userlib_categories', 'user_state', 'operations', 'snapshots', 'media' ) as $uptab_table ) {
		$wpdb->query( "DROP TABLE IF EXISTS {$wpdb->prefix}uptab_{$uptab_table}" );
	}
}
