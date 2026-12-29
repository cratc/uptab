<?php
class Uptab_Nav_Personal_Media_Test extends Uptab_Nav_Test_Case {
	public function test_outer_rollback_cleans_staged_upload_and_committed_delete_removes_bytes() {
		$user = self::factory()->user->create();
		$before = glob( Uptab_Nav_Media::root() . '/*.bin' );
		$result = Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user ) {
			Uptab_Nav_Media::upload( $user, self::image() );
			throw new RuntimeException( 'Failure after nested upload' );
		} );
		$this->assertTrue( is_wp_error( $result ) );
		$this->assertSame( $before, glob( Uptab_Nav_Media::root() . '/*.bin' ) );
		$this->assertCount( 0, Uptab_Nav_Media::listing( $user ) );
		$image = Uptab_Nav_Media::upload( $user, self::image() );
		$row = Uptab_Nav_Media::row( $user, $image['id'] ); $path = Uptab_Nav_Media::root() . '/' . $row['filename'];
		$this->assertFalse( is_wp_error( Uptab_Nav_Media::remove( $user, $image['id'] ) ) );
		$this->assertFileDoesNotExist( $path );
	}
	public function test_lost_commit_response_retains_uploaded_bytes_and_receipt() {
		global $wpdb;
		$user = self::factory()->user->create(); $triggered = false;
		$inject = function ( $sql ) use ( &$triggered, $wpdb ) {
			if ( ! $triggered && 'COMMIT' === $sql ) {
				$triggered = true; $wpdb->query( 'COMMIT' ); return 'UPTAB_SIMULATED_LOST_COMMIT_RESPONSE';
			} return $sql;
		};
		$previous = $wpdb->suppress_errors(); add_filter( 'query', $inject );
		try {
			$result = Uptab_Nav_Operations::execute( $user, array( 'operation_id' => 'media-lost-response-001', 'expected_revision' => 0 ), function () use ( $user ) { return Uptab_Nav_Media::upload( $user, self::image() ); } );
		} finally { remove_filter( 'query', $inject ); $wpdb->suppress_errors( $previous ); }
		$this->assertSame( 'unknown', $result->get_error_data()['outcome'] );
		$rows = Uptab_Nav_Media::listing( $user ); $this->assertCount( 1, $rows );
		$this->assertSame( self::image(), Uptab_Nav_Media::bytes( $user, $rows[0]['id'] ) );
	}
	public static function image() { return base64_decode( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf9kAAAAASUVORK5CYII=' ); }
	public function test_subscriber_can_upload_and_other_users_cannot_read_or_delete() {
		$user = self::factory()->user->create( array( 'role' => 'subscriber' ) ); wp_set_current_user( $user );
		$this->assertFalse( current_user_can( 'upload_files' ) );
		$upload = Uptab_Nav_Media::upload( $user, self::image(), 'test' );
		$this->assertFalse( is_wp_error( $upload ) );
		$this->assertSame( self::image(), Uptab_Nav_Media::bytes( $user, $upload['id'] ) );
		$other = self::factory()->user->create(); wp_set_current_user( $other );
		$this->assertSame( 404, $this->request( 'GET', '/media/' . $upload['id'] . '/content' )->get_status() );
		$this->assertTrue( is_wp_error( Uptab_Nav_Media::remove( $other, $upload['id'] ) ) );
		wp_set_current_user( 0 );
		$this->assertSame( 401, $this->request( 'GET', '/media/' . $upload['id'] . '/content' )->get_status() );
	}
	public function test_fake_images_and_oversize_are_rejected_and_snapshot_references_are_retained() {
		$this->assertTrue( is_wp_error( Uptab_Nav_Media::validate( '<svg/>' ) ) );
		$this->assertTrue( is_wp_error( Uptab_Nav_Media::validate( str_repeat( 'x', Uptab_Nav_Media::MAX_FILE + 1 ) ) ) );
		$user = self::factory()->user->create(); Uptab_Nav_Store::ensure_default_page( $user );
		$image = Uptab_Nav_Media::upload( $user, self::image() );
		Uptab_Nav_Store::save_settings( $user, array( 'wallpaper' => $image['ref'] ) );
		Uptab_Nav_Snapshots::create( $user, 'full' );
		Uptab_Nav_Store::save_settings( $user, array( 'wallpaper' => '' ) );
		$this->assertSame( 'uptab_media_in_use', Uptab_Nav_Media::remove( $user, $image['id'] )->get_error_code() );
	}
}
