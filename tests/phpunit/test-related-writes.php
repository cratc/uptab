<?php

class Uptab_Nav_Related_Writes_Test extends Uptab_Nav_Test_Case {
	/** @dataProvider failures */
	public function test_related_changes_are_atomic( $operation, $pattern, $nth ) {
		$user = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $user );
		$data = json_decode( file_get_contents( dirname( __DIR__, 2 ) . '/frontend/tests/fixtures/board.json' ), true );
		foreach ( $data['items'] as &$one ) { $one['pos_x'] = -1; $one['pos_y'] = -1; }
		unset( $one );
		$this->assertNotWPError( Uptab_Nav_Store::import_data( $user, $data ) );
		$pages = Uptab_Nav_Store::pages( $user );
		$items = Uptab_Nav_Store::items( $user );
		$folder = current( array_filter( $items, function ( $one ) { return 'folder' === $one['kind']; } ) );
		$widget = current( array_filter( $items, function ( $one ) { return '项目笔记' === $one['title']; } ) );
		$note = Uptab_Nav_Store::notes( $user, $widget['id'] )[0];
		$a = Uptab_Nav_Store::add_item( $user, array( 'page_id' => $pages[0]['id'], 'title' => 'A', 'url' => 'https://example.org/a' ) );
		$b = Uptab_Nav_Store::add_item( $user, array( 'page_id' => $pages[0]['id'], 'title' => 'B', 'url' => 'https://example.org/b' ) );
		global $wpdb;
		$snapshot = function () use ( $user, $wpdb ) {
			$out = array();
			foreach ( array( 'pages', 'items', 'notes' ) as $kind ) {
				$table = Uptab_Nav_Store::table( $kind );
				$out[ $kind ] = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id = %d ORDER BY id", $user ), ARRAY_A );
			}
			return $out;
		};
		$before = $snapshot();
		$hits = 0;
		$inject = function ( $query ) use ( $pattern, $nth, &$hits ) {
			if ( preg_match( $pattern, $query ) && ++$hits === $nth ) return 'INSERT INTO uptab_missing_test_table VALUES (1)';
			return $query;
		};
		$previous = $wpdb->suppress_errors();
		add_filter( 'query', $inject );
		try {
			if ( 'create_folder' === $operation ) $result = Uptab_Nav_Store::create_folder( $user, $a['id'], $b['id'] );
			if ( 'move_folder' === $operation ) $result = Uptab_Nav_Store::move_item( $user, $folder['id'], array( 'page_id' => $pages[1]['id'] ) );
			if ( 'dissolve_folder' === $operation ) $result = Uptab_Nav_Store::dissolve_folder( $user, $folder['id'] );
			if ( 'delete_page' === $operation ) $result = Uptab_Nav_Store::delete_page( $user, $pages[0]['id'] );
			if ( 'move_page' === $operation ) $result = Uptab_Nav_Store::move_page( $user, $pages[0]['id'], 'down' );
			if ( 'note_commit' === $operation ) $result = Uptab_Nav_Store::update_note( $user, $note['id'], array( 'content' => 'New body' ) );
			if ( 'layout' === $operation ) $result = Uptab_Nav_Store::layout_page( $user, $pages[0]['id'], 5 );
			if ( 'count_read' === $operation ) $result = Uptab_Nav_Store::add_item( $user, array( 'page_id' => $pages[0]['id'], 'title' => 'C', 'url' => 'https://example.org/c' ) );
		} finally {
			remove_filter( 'query', $inject );
			$wpdb->suppress_errors( $previous );
		}
		$this->assertGreaterThanOrEqual( $nth, $hits );
		$this->assertWPError( $result );
		$this->assertSame( $before, $snapshot() );
		if ( 'note_commit' === $operation ) $this->assertSame( 'unknown', $result->get_error_data()['outcome'] );
	}

	public static function failures() {
		return array(
			array( 'create_folder', '/^UPDATE `uptabtest_uptab_items` SET `parent_id`/i', 2 ),
			array( 'move_folder', '/^UPDATE `uptabtest_uptab_items` SET `page_id`/i', 2 ),
			array( 'dissolve_folder', '/^UPDATE `uptabtest_uptab_items` SET `parent_id`/i', 1 ),
			array( 'delete_page', '/^DELETE FROM uptabtest_uptab_notes/i', 1 ),
			array( 'move_page', '/^UPDATE `uptabtest_uptab_pages`/i', 2 ),
			array( 'note_commit', '/^COMMIT$/i', 1 ),
			array( 'layout', '/^UPDATE `uptabtest_uptab_items`/i', 2 ),
			array( 'count_read', '/^SELECT COUNT\(\*\) FROM uptabtest_uptab_items/i', 1 ),
		);
	}
}
