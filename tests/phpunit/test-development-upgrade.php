<?php
class Uptab_Nav_Development_Upgrade_Test extends Uptab_Nav_Test_Case {
	public function test_upgrade_keeps_existing_desktop_and_adds_new_tables() {
		$user = self::factory()->user->create();
		Uptab_Nav_Store::ensure_default_page( $user );
		update_option( 'uptab_nav_db_version', '1.0.5' );
		Uptab_Nav_Install::maybe_upgrade();
		$this->assertSame( Uptab_Nav_Install::DB_VERSION, get_option( 'uptab_nav_db_version' ) );
		$this->assertCount( 1, Uptab_Nav_Store::pages( $user ) );
		global $wpdb;
		foreach ( array( 'userlib_categories', 'operations', 'user_state', 'snapshots' ) as $name ) {
			$table = Uptab_Nav_Store::table( $name );
			$this->assertSame( $table, $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $wpdb->esc_like( $table ) ) ) );
		}
	}
	public function test_failed_migration_does_not_mark_schema_complete() {
		global $wpdb;
		$table = Uptab_Nav_Store::table( 'operations' );
		update_option( 'uptab_nav_db_version', '1.0.5' );
		$inject = function ( $query ) { return preg_match( '/^(?:SHOW (?:FULL )?COLUMNS|DESCRIBE).*uptab_operations/i', $query ) ? 'SELECT * FROM uptab_missing_test_table' : $query; };
		$previous = $wpdb->suppress_errors();
		add_filter( 'query', $inject );
		try { Uptab_Nav_Install::maybe_upgrade(); } finally { remove_filter( 'query', $inject ); $wpdb->suppress_errors( $previous ); }
		$this->assertSame( '1.0.5', get_option( 'uptab_nav_db_version' ) );
		Uptab_Nav_Install::maybe_upgrade();
	}
}
