<?php
class Uptab_Nav_Snapshots_Test extends Uptab_Nav_Test_Case {
	public function test_userlib_only_and_large_legacy_snapshot_restore() {
		$user = self::factory()->user->create(); wp_set_current_user( $user ); $page = Uptab_Nav_Store::ensure_default_page( $user );
		Uptab_Nav_Userlib::save( $user, 0, array( 'title' => '旧库', 'url' => 'https://old.example' ) );
		$lib = Uptab_Nav_Snapshots::create( $user, 'userlib' );
		Uptab_Nav_Userlib::save( $user, 0, array( 'title' => '新库', 'url' => 'https://new.example' ) );
		$item = Uptab_Nav_Store::add_item( $user, array( 'page_id' => $page, 'title' => '邮件', 'url' => 'mailto:test@example.com' ) );
		$before = Uptab_Nav_Store::export_data( $user );
		$r = $this->request( 'POST', '/snapshots/' . $lib['id'] . '/restore', array( 'operation_id' => 'library-restore-0001', 'expected_revision' => Uptab_Nav_Operations::revision( $user ) ) );
		$this->assertSame( 200, $r->get_status() ); $this->assertSame( $before['items'], Uptab_Nav_Store::export_data( $user )['items'] );
		$this->assertSame( 1, Uptab_Nav_Userlib::listing( $user )['total'] );
		global $wpdb; $table = Uptab_Nav_Store::table( 'items' ); $row = $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE id=%d", $item['id'] ), ARRAY_A ); unset( $row['id'] );
		for ( $i = 1; $i < 600; $i++ ) { $row['sort_order'] = $i; $wpdb->insert( $table, $row ); }
		$snapshot = Uptab_Nav_Snapshots::create( $user, 'desktop' );
		$r = $this->request( 'POST', '/snapshots/' . $snapshot['id'] . '/restore', array( 'operation_id' => 'large-restore-0001', 'expected_revision' => Uptab_Nav_Operations::revision( $user ) ) );
		$this->assertSame( 200, $r->get_status() ); $this->assertCount( 600, Uptab_Nav_Store::items( $user ) );
		$this->assertSame( 'mailto:test@example.com', Uptab_Nav_Store::items( $user )[0]['url'] );
	}
	public function test_restore_keeps_settings_and_creates_its_own_recovery_point() {
		$user = self::factory()->user->create(); $other = self::factory()->user->create(); wp_set_current_user( $user );
		$page = Uptab_Nav_Store::ensure_default_page( $user );
		Uptab_Nav_Store::add_item( $user, array( 'page_id' => $page, 'title' => '旧内容', 'url' => 'https://example.com' ) );
		$r = Uptab_Nav_Operations::revision( $user );
		$snapshot = Uptab_Nav_Snapshots::create( $user, 'desktop' );
		$this->assertSame( $r, Uptab_Nav_Operations::revision( $user ) );
		$this->assertTrue( is_wp_error( Uptab_Nav_Snapshots::read( $other, $snapshot['id'] ) ) );
		Uptab_Nav_Store::add_item( $user, array( 'page_id' => $page, 'title' => '新内容', 'url' => 'https://new.example' ) );
		Uptab_Nav_Store::save_settings( $user, array( 'icon_size' => 72 ) );
		$response = $this->request( 'POST', '/snapshots/' . $snapshot['id'] . '/restore', array( 'operation_id' => 'restore-snapshot-0001', 'expected_revision' => Uptab_Nav_Operations::revision( $user ) ) );
		$this->assertSame( 200, $response->get_status() ); $this->assertCount( 1, Uptab_Nav_Store::items( $user ) );
		$this->assertSame( 72, Uptab_Nav_Store::settings( $user )['icon_size'] ); $this->assertCount( 2, Uptab_Nav_Snapshots::listing( $user ) );
		for ( $i = 0; $i < 6; $i++ ) Uptab_Nav_Snapshots::create( $user, 'desktop' );
		$this->assertCount( 5, Uptab_Nav_Snapshots::listing( $user ) );
	}
	public function test_failed_snapshot_read_prevents_legacy_overwrite() {
		$user = self::factory()->user->create(); Uptab_Nav_Store::ensure_default_page( $user ); $before = Uptab_Nav_Store::export_data( $user ); global $wpdb;
		$inject = function ( $query ) { return preg_match( '/^SELECT id, title, icon, sort_order FROM .*uptab_pages/i', $query ) ? 'SELECT * FROM uptab_missing_test_table' : $query; };
		$previous = $wpdb->suppress_errors(); add_filter( 'query', $inject );
		try { $result = Uptab_Nav_Store::import_data( $user, $before ); } finally { remove_filter( 'query', $inject ); $wpdb->suppress_errors( $previous ); }
		$this->assertTrue( is_wp_error( $result ) ); $this->assertSame( $before, Uptab_Nav_Store::export_data( $user ) );
	}
}
