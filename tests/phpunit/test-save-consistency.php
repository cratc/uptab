<?php

class Uptab_Nav_Save_Consistency_Test extends Uptab_Nav_Test_Case {
	/** @dataProvider writes */
	public function test_failed_write_is_reported_and_persisted_value_is_unchanged( $kind, $pattern ) {
		$user = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $user );
		$page = Uptab_Nav_Store::ensure_default_page( $user );
		$item = Uptab_Nav_Store::add_item( $user, array( 'page_id' => $page, 'kind' => 'widget', 'title' => '笔记', 'payload' => array( 'widget_type' => 'note' ) ) );
		$note = Uptab_Nav_Store::add_note( $user, array( 'item_id' => $item['id'], 'content' => '原正文' ) );
		Uptab_Nav_Store::save_settings( $user, array( 'icon_size' => 72 ) );
		global $wpdb;
		$hits = 0;
		$inject = function ( $query ) use ( $pattern, &$hits ) {
			if ( preg_match( $pattern, $query ) ) { $hits++; return 'INSERT INTO uptab_missing_test_table VALUES (1)'; }
			return $query;
		};
		$previous = $wpdb->suppress_errors();
		add_filter( 'query', $inject );
		try {
			if ( 'settings' === $kind ) $response = $this->request( 'POST', '/settings', array( 'icon_size' => 96 ) );
			if ( 'note' === $kind ) $response = $this->request( 'POST', '/notes/' . $note['id'], array( 'content' => '新正文' ) );
			if ( 'item' === $kind ) $response = $this->request( 'POST', '/items/' . $item['id'], array( 'title' => '改名' ) );
			if ( 'page' === $kind ) $response = $this->request( 'POST', '/pages/' . $page, array( 'title' => '改名' ) );
			if ( 'delete_note' === $kind ) $response = $this->request( 'DELETE', '/notes/' . $note['id'] );
		} finally {
			remove_filter( 'query', $inject );
			$wpdb->suppress_errors( $previous );
		}
		$this->assertGreaterThan( 0, $hits );
		$this->assertSame( 500, $response->get_status() );
		$this->assertSame( '原正文', Uptab_Nav_Store::notes( $user, $item['id'] )[0]['content'] );
		$this->assertSame( '笔记', Uptab_Nav_Store::items( $user )[0]['title'] );
		$this->assertSame( '主页', Uptab_Nav_Store::pages( $user )[0]['title'] );
		$this->assertSame( 72, Uptab_Nav_Store::settings( $user )['icon_size'] );
	}

	public static function writes() {
		return array(
			array( 'settings', '/^UPDATE `uptabtest_usermeta`/i' ),
			array( 'note', '/^UPDATE `uptabtest_uptab_notes`/i' ),
			array( 'item', '/^UPDATE `uptabtest_uptab_items`/i' ),
			array( 'page', '/^UPDATE `uptabtest_uptab_pages`/i' ),
			array( 'delete_note', '/^DELETE FROM `uptabtest_uptab_notes`/i' ),
		);
	}

	public function test_saving_identical_settings_is_successful() {
		$user = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $user );
		$this->request( 'POST', '/settings', array( 'icon_size' => 80 ) );
		$result = $this->request( 'POST', '/settings', array( 'icon_size' => 80 ) );
		$this->assertSame( 200, $result->get_status() );
		$this->assertSame( 80, $result->get_data()['settings']['icon_size'] );
	}
}
