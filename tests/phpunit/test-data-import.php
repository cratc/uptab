<?php

class Uptab_Nav_Data_Import_Test extends Uptab_Nav_Test_Case {

	private function fixture() {
		return json_decode( file_get_contents( dirname( __DIR__, 2 ) . '/frontend/tests/fixtures/board.json' ), true );
	}

	private function seed() {
		$user = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $user );
		$this->assertNotWPError( Uptab_Nav_Store::import_data( $user, $this->fixture() ) );
		return $user;
	}

	private function snapshot( $user ) {
		global $wpdb;
		$out = array();
		foreach ( array( 'pages', 'items', 'notes' ) as $kind ) {
			$table = Uptab_Nav_Store::table( $kind );
			$out[ $kind ] = $wpdb->get_results( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id = %d ORDER BY id", $user ), ARRAY_A );
		}
		return $out;
	}

	public static function invalid_files() {
		$cases = json_decode( file_get_contents( dirname( __DIR__ ) . '/fixtures/import-cases.json' ), true );
		$out = array();
		foreach ( $cases as $case ) $out[ $case['name'] ] = array( $case );
		return $out;
	}

	/** @dataProvider invalid_files */
	public function test_invalid_file_leaves_original_rows_untouched( $case ) {
		$user = $this->seed();
		$before = $this->snapshot( $user );
		$data = $this->fixture();
		$path = explode( '.', $case['path'] );
		$key = array_pop( $path );
		$parent = &$data;
		foreach ( $path as $part ) $parent = &$parent[ $part ];
		if ( ! empty( $case['remove'] ) ) unset( $parent[ $key ] );
		else $parent[ $key ] = $case['value'];
		unset( $parent );
		$result = Uptab_Nav_Store::import_data( $user, $data );
		$this->assertWPError( $result );
		$this->assertSame( $case['code'], $result->get_error_code() );
		$this->assertSame( $before, $this->snapshot( $user ) );
	}

	public static function failed_steps() {
		return array(
			'start' => array( '/^START TRANSACTION$/i' ),
			'delete notes' => array( '/^DELETE FROM `uptabtest_uptab_notes`/i' ),
			'delete items' => array( '/^DELETE FROM `uptabtest_uptab_items`/i' ),
			'delete pages' => array( '/^DELETE FROM `uptabtest_uptab_pages`/i' ),
			'insert page' => array( '/^INSERT INTO `uptabtest_uptab_pages`/i' ),
			'insert item' => array( '/^INSERT INTO `uptabtest_uptab_items`/i' ),
			'link parent' => array( '/^UPDATE `uptabtest_uptab_items` SET `parent_id`/i' ),
			'insert note' => array( '/^INSERT INTO `uptabtest_uptab_notes`/i' ),
			'commit' => array( '/^COMMIT$/i' ),
		);
	}

	/** @dataProvider failed_steps */
	public function test_every_failed_write_rolls_back_the_whole_import( $pattern ) {
		$user = $this->seed();
		$other = $this->seed();
		$before = $this->snapshot( $user );
		$other_before = $this->snapshot( $other );
		$data = $this->fixture();
		$data['pages'][0]['title'] = 'New title';
		global $wpdb;
		$hits = 0;
		$inject = function ( $query ) use ( $pattern, &$hits ) {
			if ( preg_match( $pattern, $query ) ) {
				$hits++;
				return 'INSERT INTO uptab_missing_test_table VALUES (1)';
			}
			return $query;
		};
		$previous = $wpdb->suppress_errors();
		add_filter( 'query', $inject );
		try {
			$result = Uptab_Nav_Store::import_data( $user, $data );
		} finally {
			remove_filter( 'query', $inject );
			$wpdb->suppress_errors( $previous );
		}
		$this->assertGreaterThan( 0, $hits, 'Fault injection must reach the intended statement.' );
		$this->assertWPError( $result );
		$this->assertSame( $before, $this->snapshot( $user ) );
		$this->assertSame( $other_before, $this->snapshot( $other ) );
	}

	public static function limits() {
		return array(
			array( 'pages', 1, 'uptab_import_pages' ), array( 'items', 5, 'uptab_items_full' ),
			array( 'import', 5, 'uptab_import_items' ), array( 'folders', 0, 'uptab_folders_full' ),
			array( 'widgets', 1, 'uptab_widgets_full' ), array( 'dock', 0, 'uptab_dock_full' ),
			array( 'notes', 2, 'uptab_notes_full' ),
		);
	}

	/** @dataProvider limits */
	public function test_import_obeys_all_quotas( $kind, $limit, $code ) {
		$user = $this->seed();
		$before = $this->snapshot( $user );
		$filter = function () use ( $kind, $limit ) { return array( $kind => $limit ); };
		add_filter( 'pre_option_uptab_nav_limits', $filter );
		try { $result = Uptab_Nav_Store::import_data( $user, $this->fixture() ); }
		finally { remove_filter( 'pre_option_uptab_nav_limits', $filter ); }
		$this->assertWPError( $result );
		$this->assertSame( $code, $result->get_error_code() );
		$this->assertSame( $before, $this->snapshot( $user ) );
	}

	public function test_non_transactional_table_is_rejected_before_any_replacement() {
		$user = $this->seed();
		$before = $this->snapshot( $user );
		global $wpdb;
		$table = Uptab_Nav_Store::table( 'notes' );
		$this->assertNotFalse( $wpdb->query( "ALTER TABLE {$table} ENGINE=MyISAM" ) );
		try {
			$result = Uptab_Nav_Store::import_data( $user, $this->fixture() );
			$this->assertWPError( $result );
			$this->assertSame( 'uptab_transactions_required', $result->get_error_code() );
			$this->assertSame( $before, $this->snapshot( $user ) );
		} finally {
			$wpdb->query( "ALTER TABLE {$table} ENGINE=InnoDB" );
		}
	}

	public function test_success_counts_match_persisted_rows_and_notes() {
		$user = $this->seed();
		$response = $this->request( 'POST', '/data/import', array( 'data' => $this->fixture() ) );
		$this->assertSame( 200, $response->get_status() );
		$rows = $this->snapshot( $user );
		$this->assertSame( array_map( 'count', $rows ), $response->get_data()['imported'] );
		$this->assertCount( 5, $response->get_data()['items'] );
		$this->assertCount( 1, $response->get_data()['dock'] );
	}

	public function test_restore_cannot_attach_inaccessible_notes_to_a_bookmark() {
		$user = $this->seed();
		$bookmark = current( array_filter( Uptab_Nav_Store::items( $user ), function ( $item ) { return '阅读' === $item['title']; } ) );
		Uptab_Nav_Store::delete_item( $user, $bookmark['id'] );
		$before = $this->snapshot( $user );
		$result = Uptab_Nav_Store::restore_items( $user, array( $bookmark ), array( array( 'item_id' => $bookmark['id'], 'content' => '不可访问的正文' ) ) );
		$this->assertWPError( $result );
		$this->assertSame( 'uptab_bad_note', $result->get_error_code() );
		$this->assertSame( $before, $this->snapshot( $user ) );
	}

	/** @dataProvider restore_limits */
	public function test_restore_obeys_specialized_quotas( $kind ) {
		$user = $this->seed();
		$rows = Uptab_Nav_Store::items( $user );
		$notes = $this->snapshot( $user )['notes'];
		foreach ( $rows as $row ) if ( ! $row['parent_id'] ) Uptab_Nav_Store::delete_item( $user, $row['id'] );
		$before = $this->snapshot( $user );
		$filter = function () use ( $kind ) { return array( $kind => 0 ); };
		add_filter( 'pre_option_uptab_nav_limits', $filter );
		try { $result = Uptab_Nav_Store::restore_items( $user, $rows, $notes ); }
		finally { remove_filter( 'pre_option_uptab_nav_limits', $filter ); }
		$this->assertWPError( $result );
		$this->assertSame( 'uptab_' . $kind . '_full', $result->get_error_code() );
		$this->assertSame( $before, $this->snapshot( $user ) );
	}

	public static function restore_limits() {
		return array( array( 'folders' ), array( 'widgets' ), array( 'dock' ), array( 'notes' ) );
	}

	/** @dataProvider malformed_restore_cases */
	public function test_malformed_restore_preserves_original_data( $mode ) {
		$user = $this->seed();
		$item = current( array_filter( Uptab_Nav_Store::items( $user ), function ( $one ) { return '项目笔记' === $one['title']; } ) );
		$notes = Uptab_Nav_Store::notes( $user, $item['id'] );
		$this->assertNotWPError( Uptab_Nav_Store::delete_item( $user, $item['id'] ) );
		if ( 'missing_type' === $mode ) { $item['payload'] = array(); $notes = array(); }
		if ( 'duplicate_note' === $mode ) $notes[] = $notes[0];
		if ( 'missing_note_id' === $mode ) unset( $notes[0]['id'] );
		$before = $this->snapshot( $user );
		$result = Uptab_Nav_Store::restore_items( $user, array( $item ), $notes );
		$this->assertWPError( $result );
		$this->assertSame( 'missing_type' === $mode ? 'uptab_bad_restore' : 'uptab_bad_note', $result->get_error_code() );
		$this->assertSame( $before, $this->snapshot( $user ) );
	}

	public static function malformed_restore_cases() {
		return array( array( 'missing_type' ), array( 'duplicate_note' ), array( 'missing_note_id' ) );
	}
}
