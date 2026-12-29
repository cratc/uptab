<?php
class Uptab_Nav_Full_Backup_Test extends Uptab_Nav_Test_Case {
	public function test_cross_user_restore_remaps_assets_categories_and_settings() {
		$a = self::factory()->user->create(); $b = self::factory()->user->create(); Uptab_Nav_Store::ensure_default_page( $a ); Uptab_Nav_Store::ensure_default_page( $b );
		$media = Uptab_Nav_Media::upload( $a, Uptab_Nav_Personal_Media_Test::image(), 'private' );
		Uptab_Nav_Store::save_settings( $a, array( 'icon_size' => 94, 'wallpaper' => $media['ref'], 'wall_favorites' => wp_json_encode( array( $media['ref'] ) ), 'wall_categories' => wp_json_encode( array( $media['ref'] => 'nature' ) ) ) );
		$cat = Uptab_Nav_Userlib::save_category( $a, 0, array( 'title' => '目录' ) );
		Uptab_Nav_Userlib::save( $a, 0, array( 'title' => '私人', 'url' => 'https://example.com', 'category_id' => $cat['id'] ) );
		$data = Uptab_Nav_Full_Backup::export( $a, true );
		$this->assertSame( 'asset:image-0', $data['settings']['wallpaper'] );
		$this->assertArrayNotHasKey( 'id', $data['assets'][0] );
		$result = Uptab_Nav_Full_Backup::restore( $b, array( 'data' => $data, 'operation_id' => 'full-restore-operation-001', 'expected_revision' => Uptab_Nav_Operations::revision( $b ) ) );
		$this->assertFalse( is_wp_error( $result ) );
		$this->assertSame( 94, Uptab_Nav_Store::settings( $b )['icon_size'] );
		$this->assertNotSame( $media['ref'], Uptab_Nav_Store::settings( $b )['wallpaper'] );
		$this->assertSame( array( Uptab_Nav_Store::settings( $b )['wallpaper'] ), json_decode( Uptab_Nav_Store::settings( $b )['wall_favorites'], true ) );
		$this->assertSame( 'nature', json_decode( Uptab_Nav_Store::settings( $b )['wall_categories'], true )[Uptab_Nav_Store::settings( $b )['wallpaper']] );
		$this->assertSame( 1, Uptab_Nav_Userlib::listing( $b )['total'] );
		$this->assertSame( 'full', Uptab_Nav_Snapshots::listing( $b )[0]['scope'] );
	}
	public function test_full_restore_uses_entity_quota_and_rejects_digest_without_changing_data() {
		$user = self::factory()->user->create(); Uptab_Nav_Store::ensure_default_page( $user );
		$data = Uptab_Nav_Full_Backup::export( $user, true );
		for ( $i = 0; $i < 600; $i++ ) $data['items'][] = array( 'kind' => 'bookmark', 'zone' => 'grid', 'page_index' => 0, 'parent_index' => -1, 'title' => 'b' . $i, 'url' => 'https://example.com/' . $i );
		$result = Uptab_Nav_Full_Backup::restore( $user, array( 'data' => $data, 'operation_id' => 'full-restore-600-001', 'expected_revision' => Uptab_Nav_Operations::revision( $user ) ) );
		$this->assertFalse( is_wp_error( $result ) ); $this->assertCount( 600, Uptab_Nav_Store::items( $user ) );
		$before = Uptab_Nav_Operations::revision( $user );
		$data['assets'][] = array( 'key' => 'evil', 'path' => '../evil', 'content' => 'bad' );
		$this->assertTrue( is_wp_error( Uptab_Nav_Full_Backup::restore( $user, array( 'data' => $data, 'operation_id' => 'full-restore-bad-001', 'expected_revision' => $before ) ) ) );
		$this->assertSame( $before, Uptab_Nav_Operations::revision( $user ) ); $this->assertCount( 600, Uptab_Nav_Store::items( $user ) );
	}
	public function test_800_item_restore_and_801_quota_failure_preserve_confirmed_data() {
		$user = self::factory()->user->create(); Uptab_Nav_Store::ensure_default_page( $user );
		$data = Uptab_Nav_Full_Backup::export( $user, true );
		$data['items'] = array(); $data['notes'] = array();
		for ( $i = 0; $i < 800; $i++ ) $data['items'][] = array( 'kind' => 'bookmark', 'zone' => 'grid', 'page_index' => 0, 'parent_index' => -1, 'title' => 'b' . $i, 'url' => 'https://example.com/' . $i );
		$result = Uptab_Nav_Full_Backup::restore( $user, array( 'data' => $data, 'operation_id' => 'full-restore-800-001', 'expected_revision' => Uptab_Nav_Operations::revision( $user ) ) );
		$this->assertFalse( is_wp_error( $result ) ); $this->assertCount( 800, Uptab_Nav_Store::items( $user ) );
		$data['items'][] = $data['items'][0]; $before = Uptab_Nav_Operations::revision( $user );
		$this->assertTrue( is_wp_error( Uptab_Nav_Full_Backup::restore( $user, array( 'data' => $data, 'operation_id' => 'full-restore-801-001', 'expected_revision' => $before ) ) ) );
		$this->assertSame( $before, Uptab_Nav_Operations::revision( $user ) ); $this->assertCount( 800, Uptab_Nav_Store::items( $user ) );
	}
}
