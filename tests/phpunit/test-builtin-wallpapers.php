<?php
class Uptab_Nav_Builtin_Wallpapers_Test extends Uptab_Nav_Test_Case {
	public function test_anonymous_catalog_contains_complete_shipped_images_without_database_seeding() {
		wp_set_current_user( 0 );
		$response = $this->request( 'GET', '/wallpapers' );
		$this->assertSame( 200, $response->get_status() );
		$items = array_values( array_filter( $response->get_data()['wallpapers'], function ( $w ) { return 'builtin' === $w['source']; } ) );
		$this->assertCount( 12, $items );
		foreach ( $items as $row ) {
			$this->assertSame( 'builtin:' . $row['id'], $row['ref'] );
			$this->assertSame( 'CC0-1.0', $row['license'] );
			$this->assertSame( 2560, $row['width'] );
			$this->assertStringStartsWith( UPTAB_NAV_URL, $row['url'] );
		}
	}
	public function test_builtin_reference_survives_settings_and_backup_roundtrip() {
		$user = self::factory()->user->create(); wp_set_current_user( $user ); Uptab_Nav_Store::ensure_default_page( $user );
		$ref = 'builtin:uptab-nature-001';
		$this->request( 'POST', '/settings', array( 'wallpaper' => $ref ) );
		$this->assertSame( $ref, Uptab_Nav_Store::settings( $user )['wallpaper'] );
		$backup = $this->request( 'GET', '/data/backup' )->get_data();
		$this->assertSame( $ref, $backup['settings']['wallpaper'] );
		$this->assertSame( $ref, Uptab_Nav_Settings::merge_settings( $backup['settings'] )['wallpaper'] );
	}
}
