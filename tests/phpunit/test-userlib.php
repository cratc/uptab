<?php
class Uptab_Nav_Userlib_Test extends Uptab_Nav_Test_Case {
 public function test_failed_category_occupancy_read_cannot_delete_owned_directory() {
  $user = self::factory()->user->create(); wp_set_current_user( $user ); $category = Uptab_Nav_Userlib::save_category( $user, 0, array( 'title' => '保留目录' ) );
  Uptab_Nav_Userlib::save( $user, 0, array( 'title' => '书签', 'url' => 'https://example.com', 'category_id' => $category['id'] ) );
  global $wpdb; $inject = function ( $query ) { return preg_match( '/^SELECT id FROM .*uptab_userlib WHERE user_id=.*AND category_id=.*LIMIT 1$/i', $query ) ? 'SELECT * FROM uptab_missing_test_table' : $query; };
  $previous = $wpdb->suppress_errors(); add_filter( 'query', $inject );
  try { $result = $this->request( 'DELETE', '/userlib/categories/' . $category['id'] ); } finally { remove_filter( 'query', $inject ); $wpdb->suppress_errors( $previous ); }
  $this->assertSame( 500, $result->get_status() ); $this->assertFalse( is_wp_error( Uptab_Nav_Userlib::row( $user, $category['id'], true ) ) );
  $this->assertSame( 1, Uptab_Nav_Userlib::listing( $user )['total'] );
 }

	public function test_library_is_private_and_desktop_copies_are_independent() {
		$user = self::factory()->user->create(); $other = self::factory()->user->create(); wp_set_current_user( $user );
		$page = Uptab_Nav_Store::ensure_default_page( $user );
		$tile = Uptab_Nav_Store::add_item( $user, array( 'page_id' => $page, 'title' => '副本', 'url' => 'https://example.com/a?x=1' ) );
		$saved = $this->request( 'POST', '/userlib', array( 'item_id' => $tile['id'] ) );
		$this->assertSame( 200, $saved->get_status() ); $id = $saved->get_data()['item']['id'];
		$this->assertSame( 400, $this->request( 'POST', '/userlib', array( 'title' => '重复', 'url' => 'HTTPS://EXAMPLE.COM:443/a?x=1' ) )->get_status() );
		$this->assertSame( 200, $this->request( 'POST', '/userlib', array( 'title' => '参数不同', 'url' => 'https://example.com/a?x=2' ) )->get_status() );
		Uptab_Nav_Store::delete_item( $user, $tile['id'] );
		$this->assertSame( 2, $this->request( 'GET', '/userlib' )->get_data()['total'] );
		wp_set_current_user( $other );
		$this->assertSame( 0, $this->request( 'GET', '/userlib' )->get_data()['total'] );
		$this->assertSame( 404, $this->request( 'POST', '/userlib/' . $id, array( 'title' => '越权' ) )->get_status() );
		$this->assertSame( 404, $this->request( 'DELETE', '/userlib/' . $id )->get_status() );
	}
	public function test_category_cycles_ownership_and_pagination() {
		$user = self::factory()->user->create(); $other = self::factory()->user->create(); wp_set_current_user( $user );
		$a = Uptab_Nav_Userlib::save_category( $user, 0, array( 'title' => '父目录' ) );
		$b = Uptab_Nav_Userlib::save_category( $user, 0, array( 'title' => '子目录', 'parent_id' => $a['id'] ) );
		$this->assertTrue( is_wp_error( Uptab_Nav_Userlib::save_category( $user, $a['id'], array( 'parent_id' => $b['id'] ) ) ) );
		$this->assertTrue( is_wp_error( Uptab_Nav_Userlib::save( $other, 0, array( 'title' => '跨账号', 'url' => 'https://example.com', 'category_id' => $a['id'] ) ) ) );
		for ( $i = 0; $i < 35; $i++ ) Uptab_Nav_Userlib::save( $user, 0, array( 'title' => '书签' . $i, 'url' => 'https://example.com/' . $i, 'category_id' => $b['id'] ) );
		$this->assertCount( 5, $this->request( 'GET', '/userlib', array( 'page' => 2 ) )->get_data()['items'] );
		$this->assertSame( 1, $this->request( 'GET', '/userlib', array( 'search' => '/34' ) )->get_data()['total'] );
		$this->assertSame( 409, $this->request( 'DELETE', '/userlib/categories/' . $a['id'] )->get_status() );
	}
}
