<?php

class Uptab_Nav_Data_Source_Contract_Test extends Uptab_Nav_Test_Case {
	private $contract;
	private $user;
	private $pages;

	public function set_up() {
		parent::set_up();
		$this->contract = json_decode( file_get_contents( dirname( __DIR__ ) . '/fixtures/data-source-contract.json' ), true );
		$this->user = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $this->user );
		$data = $this->ok( 'POST', '/data/import', array( 'data' => $this->contract['empty'] ) );
		$this->pages = $data['pages'];
	}

	private function ok( $method, $route, $data = array() ) {
		$response = $this->request( $method, $route, $data );
		$this->assertSame( 200, $response->get_status(), wp_json_encode( $response->get_data() ) );
		return $response->get_data();
	}

	private function add( $title ) {
		return $this->ok( 'POST', '/items', array( 'page_id' => $this->pages[0]['id'], 'title' => $title, 'url' => 'https://example.org/' . $title ) )['item'];
	}

	public function test_empty_lists_remain_empty_on_bootstrap() {
		$data = $this->ok( 'GET', '/bootstrap' );
		$this->assertSame( array(), $data['items'] );
		$this->assertSame( array(), $data['dock'] );
		$this->assertSame( array(), $this->ok( 'GET', '/data/export' )['notes'] );
		$this->assertSame( $data['pages'], $this->ok( 'GET', '/pages' ) );
	}

	public function test_complete_shapes_and_normalization_match_shared_fixture() {
		$item = $this->ok( 'POST', '/items', array_merge( $this->contract['bookmark_input'], array( 'page_id' => $this->pages[0]['id'] ) ) )['item'];
		$this->assertGreaterThan( 0, $item['id'] );
		$this->assertSame( $this->pages[0]['id'], $item['page_id'] );
		$this->assertSame( 0, $item['parent_id'] );
		unset( $item['id'], $item['page_id'], $item['parent_id'] );
		$this->assertEquals( $this->contract['bookmark_expected'], $item );
		$widget = $this->ok( 'POST', '/items', array_merge( $this->contract['widget_input'], array( 'page_id' => $this->pages[0]['id'] ) ) )['item'];
		$this->assertEquals( $this->contract['widget_payload'], $widget['payload'] );
		$note = $this->ok( 'POST', '/notes', array_merge( $this->contract['note_input'], array( 'item_id' => $widget['id'] ) ) )['note'];
		$this->assertSame( $widget['id'], $note['item_id'] );
		$id = $note['id'];
		unset( $note['id'], $note['item_id'] );
		$this->assertEquals( $this->contract['note_expected'], $note );
		$this->assertFalse( $note['checked'] );
		$this->ok( 'POST', '/notes/' . $id, array( 'checked' => true ) );
		$snapshot = $this->ok( 'GET', '/items/' . $widget['id'] );
		$this->ok( 'DELETE', '/items/' . $widget['id'] );
		$restored = $this->ok( 'POST', '/items/restore', $snapshot );
		$notes = $this->ok( 'GET', '/notes', array( 'item_id' => $restored['restored'][ $widget['id'] ] ) )['notes'];
		$this->assertTrue( $notes[0]['checked'] );
		$this->assertSame( $this->contract['note_expected']['content'], $notes[0]['content'] );
		$exported = $this->ok( 'GET', '/data/export' );
		$bookmark = current( array_filter( $exported['items'], function ( $one ) { return '书签 A' === $one['title']; } ) );
		$this->assertEquals( $this->contract['bookmark_expected']['payload'], $bookmark['payload'] );
	}

	public function test_settings_scalar_types_and_unknown_keys() {
		$data = $this->ok( 'POST', '/settings', $this->contract['settings_input'] )['settings'];
		foreach ( $this->contract['settings_expected'] as $key => $expected ) $this->assertSame( $expected, $data[ $key ] );
		$this->assertArrayNotHasKey( 'unknown', $data );
	}

	public function test_folder_and_empty_widget_payloads_survive_export_roundtrip() {
		$a = $this->add( 'A' );
		$b = $this->add( 'B' );
		$this->ok( 'POST', '/folders', array( 'a_id' => $a['id'], 'b_id' => $b['id'] ) );
		$this->ok( 'POST', '/items', array( 'page_id' => $this->pages[0]['id'], 'title' => '笔记本', 'kind' => 'widget', 'payload' => array( 'widget_type' => 'note' ) ) );
		$exported = $this->ok( 'GET', '/data/export' );
		$folder = current( array_filter( $exported['items'], function ( $one ) { return 'folder' === $one['kind']; } ) );
		$widget = current( array_filter( $exported['items'], function ( $one ) { return 'widget' === $one['kind']; } ) );
		$this->assertEquals( $this->contract['folder_payload'], $folder['payload'] );
		$this->assertSame( '{}', wp_json_encode( $widget['payload']['config'] ) );
		$this->ok( 'POST', '/data/import', array( 'data' => json_decode( wp_json_encode( $exported ), true ) ) );
		$again = $this->ok( 'GET', '/data/export' );
		unset( $exported['exported_at'], $again['exported_at'] );
		$this->assertEquals( $exported, $again );
	}

	public function test_folder_move_and_automatic_dissolve_keep_order_and_children() {
		$a = $this->add( 'A' );
		$b = $this->add( 'B' );
		$c = $this->add( 'C' );
		$created = $this->ok( 'POST', '/folders', array( 'a_id' => $a['id'], 'b_id' => $b['id'] ) );
		$folder = $created['folder'];
		$this->assertSame( array( 0, 1 ), array_column( $created['items'], 'sort_order' ) );
		$moved = $this->ok( 'POST', '/items/' . $folder['id'] . '/move', array( 'page_id' => $this->pages[1]['id'], 'zone' => 'grid' ) );
		$this->assertCount( 2, array_filter( $moved['items'], function ( $one ) use ( $folder ) { return $one['parent_id'] === $folder['id']; } ) );
		$this->ok( 'POST', '/items/' . $a['id'] . '/move', array( 'page_id' => $this->pages[0]['id'], 'zone' => 'grid', 'parent_id' => 0, 'before_id' => $c['id'] ) );
		$last = $this->ok( 'POST', '/items/' . $b['id'] . '/move', array( 'page_id' => $this->pages[0]['id'], 'zone' => 'grid', 'parent_id' => 0 ) );
		$this->assertSame( array( $folder['id'] ), $last['removed'] );
		$exported = $this->ok( 'GET', '/data/export' )['items'];
		$this->assertSame( array( 'A', 'C', 'B' ), array_column( $exported, 'title' ) );
		$this->assertSame( array( 0, 1, 2 ), array_column( $exported, 'sort_order' ) );
	}

	public function test_dissolve_preserves_folder_position_and_contiguous_order() {
		$a = $this->add( 'A' );
		$b = $this->add( 'B' );
		$this->add( 'C' );
		$folder = $this->ok( 'POST', '/folders', array( 'a_id' => $a['id'], 'b_id' => $b['id'] ) )['folder'];
		$data = $this->ok( 'POST', '/folders/' . $folder['id'] . '/dissolve' );
		$this->assertSame( array( 'A', 'B', 'C' ), array_column( $data['items'], 'title' ) );
		$this->assertSame( array( 0, 1, 2 ), array_column( $data['items'], 'sort_order' ) );
	}

	/** @dataProvider dock_paths */
	public function test_dock_create_and_move_obey_the_same_limit( $move ) {
		$this->ok( 'POST', '/items', array( 'zone' => 'dock', 'title' => 'D', 'url' => 'https://example.org/d' ) );
		$item = $this->add( 'A' );
		$filter = function () { return array( 'dock' => 1 ); };
		add_filter( 'pre_option_uptab_nav_limits', $filter );
		try {
			$response = $move ? $this->request( 'POST', '/items/' . $item['id'] . '/move', array( 'zone' => 'dock' ) ) :
				$this->request( 'POST', '/items', array( 'zone' => 'dock', 'title' => 'B', 'url' => 'https://example.org/b' ) );
		} finally { remove_filter( 'pre_option_uptab_nav_limits', $filter ); }
		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'uptab_dock_full', $response->get_data()['code'] );
		$this->assertCount( 1, $this->ok( 'GET', '/bootstrap' )['dock'] );
	}

	public static function dock_paths() { return array( array( false ), array( true ) ); }

	/** @dataProvider creation_limits */
	public function test_all_creation_paths_obey_quotas( $kind ) {
		$a = $this->add( 'A' );
		$b = $this->add( 'B' );
		$widget = $this->ok( 'POST', '/items', array_merge( $this->contract['widget_input'], array( 'page_id' => $this->pages[0]['id'] ) ) )['item'];
		$filter = function () use ( $kind ) { return array( $kind => 0 ); };
		add_filter( 'pre_option_uptab_nav_limits', $filter );
		try {
			if ( 'folders' === $kind ) $response = $this->request( 'POST', '/folders', array( 'a_id' => $a['id'], 'b_id' => $b['id'] ) );
			elseif ( 'notes' === $kind ) $response = $this->request( 'POST', '/notes', array( 'item_id' => $widget['id'] ) );
			else $response = $this->request( 'POST', '/items', array_merge( $this->contract['widget_input'], array( 'page_id' => $this->pages[0]['id'] ) ) );
		} finally { remove_filter( 'pre_option_uptab_nav_limits', $filter ); }
		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'uptab_' . $kind . '_full', $response->get_data()['code'] );
	}

	public static function creation_limits() { return array( array( 'items' ), array( 'widgets' ), array( 'folders' ), array( 'notes' ) ); }

	public function test_invalid_destinations_and_note_owners_are_rejected() {
		$this->assertSame( 'uptab_bad_page', $this->request( 'POST', '/items', array( 'title' => 'A', 'url' => 'https://example.org' ) )->get_data()['code'] );
		$this->assertSame( 'uptab_dock_bookmark_only', $this->request( 'POST', '/items', array_merge( $this->contract['widget_input'], array( 'zone' => 'dock' ) ) )->get_data()['code'] );
		$a = $this->add( 'A' );
		$b = $this->add( 'B' );
		$this->assertSame( 'uptab_bad_note', $this->request( 'POST', '/notes', array( 'item_id' => $a['id'] ) )->get_data()['code'] );
		$folder = $this->ok( 'POST', '/folders', array( 'a_id' => $a['id'], 'b_id' => $b['id'] ) )['folder'];
		$this->assertSame( 'uptab_no_nest', $this->request( 'POST', '/items/' . $folder['id'] . '/move', array( 'page_id' => $this->pages[0]['id'], 'parent_id' => $folder['id'] ) )->get_data()['code'] );
	}

	public function test_ordinary_users_cannot_read_or_update_another_users_data() {
		$item = $this->ok( 'POST', '/items', array_merge( $this->contract['widget_input'], array( 'page_id' => $this->pages[0]['id'] ) ) )['item'];
		$note = $this->ok( 'POST', '/notes', array( 'item_id' => $item['id'], 'content' => '仅本人可读' ) )['note'];
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 404, $this->request( 'POST', '/items/' . $item['id'], array( 'title' => '改名' ) )->get_status() );
		$this->assertSame( 404, $this->request( 'POST', '/pages/' . $this->pages[0]['id'], array( 'title' => '改名' ) )->get_status() );
		$this->assertSame( 404, $this->request( 'POST', '/notes/' . $note['id'], array( 'content' => '改写' ) )->get_status() );
		$this->assertSame( array(), $this->ok( 'GET', '/notes', array( 'item_id' => $item['id'] ) )['notes'] );
		$this->assertSame( '仅本人可读', Uptab_Nav_Store::notes( $this->user, $item['id'] )[0]['content'] );
	}
}
