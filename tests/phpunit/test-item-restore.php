<?php

class Uptab_Nav_Item_Restore_Test extends Uptab_Nav_Test_Case {
	private function board() {
		$user_id = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $user_id );
		Uptab_Nav_Store::ensure_default_page( $user_id );
		$page = Uptab_Nav_Store::pages( $user_id )[0];
		$item = Uptab_Nav_Store::add_item( $user_id, array(
			'page_id' => $page['id'], 'kind' => 'widget', 'title' => '项目笔记',
			'payload' => array( 'widget_type' => 'note', 'config' => array( 'view' => 'note' ) ),
		) );
		$this->assertNotWPError( $item );
		$note = Uptab_Nav_Store::add_note( $user_id, array( 'item_id' => $item['id'], 'title' => '正文', 'content' => "保留中文\n\n- Markdown" ) );
		$todo = Uptab_Nav_Store::add_note( $user_id, array( 'item_id' => $item['id'], 'type' => 'todo', 'title' => '已完成', 'content' => '待办详情' ) );
		$this->assertNotWPError( $note );
		$this->assertNotWPError( $todo );
		Uptab_Nav_Store::update_note( $user_id, $todo['id'], array( 'checked' => true ) );
		return array( $user_id, $item, Uptab_Nav_Store::notes( $user_id, $item['id'] ) );
	}

	public function test_snapshot_contains_notes_and_is_private() {
		list( $user_id, $item, $notes ) = $this->board();
		$response = $this->request( 'GET', '/items/' . $item['id'] );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $notes, $response->get_data()['notes'] );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 404, $this->request( 'GET', '/items/' . $item['id'] )->get_status() );
		$this->assertCount( 2, Uptab_Nav_Store::notes( $user_id, $item['id'] ) );
	}

	public function test_restore_relinks_notes_and_preserves_checked_and_order() {
		list( $user_id, $item, $notes ) = $this->board();
		$this->assertNotWPError( Uptab_Nav_Store::delete_item( $user_id, $item['id'] ) );
		$response = $this->request( 'POST', '/items/restore', array( 'items' => array( $item ), 'notes' => $notes ) );
		$this->assertSame( 200, $response->get_status() );
		$new_item = $response->get_data()['items'][0];
		$this->assertNotSame( $item['id'], $new_item['id'] );
		$fresh = Uptab_Nav_Store::notes( $user_id, $new_item['id'] );
		$this->assertCount( 2, $fresh );
		foreach ( $notes as $index => $note ) {
			foreach ( array( 'title', 'content', 'checked', 'type', 'sort_order' ) as $key ) {
				$this->assertSame( $note[ $key ], $fresh[ $index ][ $key ] );
			}
			$this->assertSame( $new_item['id'], $fresh[ $index ]['item_id'] );
		}
	}

	public function test_invalid_page_does_not_partially_restore_a_batch() {
		list( $user_id, $item, $notes ) = $this->board();
		Uptab_Nav_Store::delete_item( $user_id, $item['id'] );
		$invalid = $item;
		$invalid['id'] += 1000;
		$invalid['page_id'] = 999999;
		$result = Uptab_Nav_Store::restore_items( $user_id, array( $item, $invalid ), $notes );
		$this->assertWPError( $result );
		$this->assertCount( 0, Uptab_Nav_Store::items( $user_id ) );
	}

	public function test_note_insert_failure_rolls_back_restored_tiles() {
		list( $user_id, $item, $notes ) = $this->board();
		Uptab_Nav_Store::delete_item( $user_id, $item['id'] );
		global $wpdb;
		$break_insert = function ( $query ) use ( $wpdb ) {
			return preg_match( '/^INSERT INTO `' . preg_quote( $wpdb->prefix, '/' ) . 'uptab_notes`/i', $query ) ? 'INSERT INTO uptab_missing_test_table VALUES (1)' : $query;
		};
		$previous = $wpdb->suppress_errors();
		add_filter( 'query', $break_insert );
		try {
			$result = Uptab_Nav_Store::restore_items( $user_id, array( $item ), $notes );
		} finally {
			remove_filter( 'query', $break_insert );
			$wpdb->suppress_errors( $previous );
		}
		$this->assertWPError( $result );
		$this->assertCount( 0, Uptab_Nav_Store::items( $user_id ) );
	}

	public function test_single_bookmark_keeps_existing_folder_parent() {
		list( $user_id ) = $this->board();
		$fixture = json_decode( file_get_contents( dirname( __DIR__, 2 ) . '/frontend/tests/fixtures/board.json' ), true );
		$this->assertNotWPError( Uptab_Nav_Store::import_data( $user_id, $fixture ) );
		$items = Uptab_Nav_Store::items( $user_id );
		$child = current( array_filter( $items, function ( $one ) { return '手册' === $one['title']; } ) );
		$this->assertGreaterThan( 0, $child['parent_id'] );
		Uptab_Nav_Store::delete_item( $user_id, $child['id'] );
		$result = Uptab_Nav_Store::restore_items( $user_id, array( $child ) );
		$this->assertNotWPError( $result );
		$restored = current( array_filter( $result['items'], function ( $one ) { return '手册' === $one['title']; } ) );
		$this->assertSame( $child['parent_id'], $restored['parent_id'] );
	}

	public function test_retrying_the_same_restore_does_not_create_duplicates() {
		list( $user_id, $item, $notes ) = $this->board();
		Uptab_Nav_Store::delete_item( $user_id, $item['id'] );
		$data = array( 'items' => array( $item ), 'notes' => $notes, 'request_id' => 'restore-test-response-lost' );
		$first = $this->request( 'POST', '/items/restore', $data );
		$second = $this->request( 'POST', '/items/restore', $data );
		$this->assertSame( 200, $first->get_status() );
		$this->assertSame( $first->get_data(), $second->get_data() );
		$this->assertCount( 1, Uptab_Nav_Store::items( $user_id ) );
	}
}
