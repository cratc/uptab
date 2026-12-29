<?php
class Uptab_Nav_Guest_Migration_Test extends Uptab_Nav_Test_Case {
	public function test_migration_requires_login_keeps_account_data_and_ignores_client_owner() {
		$user = self::factory()->user->create(); $other = self::factory()->user->create();
		$data = array( 'format' => 'uptab-nav', 'schema' => 1, 'pages' => array( array( 'title' => '游客页' ) ), 'items' => array( array( 'title' => '游客书签', 'url' => 'https://guest.example', 'kind' => 'bookmark', 'zone' => 'grid', 'page_index' => 0, 'parent_index' => -1 ) ), 'notes' => array(), 'userlib' => array( 'categories' => array(), 'items' => array( array( 'title' => '游客库', 'url' => 'https://guest.example', 'category_index' => -1 ) ) ) );
		$this->assertSame( 401, $this->request( 'POST', '/data/migrate', array( 'data' => $data ) )->get_status() );
		wp_set_current_user( $user ); Uptab_Nav_Store::ensure_default_page( $user );
		Uptab_Nav_Store::save_settings( $user, array( 'wallpaper' => 'https://account.example/wall.jpg' ) );
		$request = array( 'user_id' => $other, 'operation_id' => 'guest-migration-0001', 'expected_revision' => Uptab_Nav_Operations::revision( $user ), 'mode' => 'merge', 'data' => $data );
		$res = $this->request( 'POST', '/data/migrate', $request ); $this->assertSame( 200, $res->get_status() );
		$this->assertCount( 2, Uptab_Nav_Store::pages( $user ) ); $this->assertCount( 0, Uptab_Nav_Store::items( $other ) );
		$this->assertSame( 1, Uptab_Nav_Userlib::listing( $user )['total'] );
		$this->assertSame( 'https://account.example/wall.jpg', Uptab_Nav_Store::settings( $user )['wallpaper'] );
		$this->assertSame( $res->get_data(), $this->request( 'POST', '/data/migrate', $request )->get_data() );
	}
}
