<?php
class Uptab_Nav_Merge_Import_Test extends Uptab_Nav_Test_Case {
 public function test_shared_round1_contract() {
  $fixture = json_decode( file_get_contents( dirname( __DIR__ ) . '/fixtures/round1-contract.json' ), true );
  $user = self::factory()->user->create(); wp_set_current_user( $user ); Uptab_Nav_Store::ensure_default_page( $user );
  $request = $fixture['bulk_request']; $preview = $this->request( 'POST', '/data/preview', $request )->get_data();
  $this->assertSame( $fixture['expected_counts'], $preview['counts'] ); $request['expected_revision'] = $preview['revision'];
  $result = $this->request( 'POST', '/data/commit', $request )->get_data();
  $this->assertSame( $fixture['receipt_status'], $result['status'] ); $this->assertSame( $fixture['mapping_keys'], array_keys( $result['result']['mapping'] ) );
  $this->assertSame( $fixture['normalized_url'], Uptab_Nav_Userlib::listing( $user )['items'][0]['url'] );
 }

	public function test_import_counts_target_category_depth() {
		$user = self::factory()->user->create(); wp_set_current_user( $user ); Uptab_Nav_Store::ensure_default_page( $user ); $parent = 0;
		for ( $i = 0; $i < 20; $i++ ) { $cat = Uptab_Nav_Userlib::save_category( $user, 0, array( 'title' => '层' . $i, 'parent_id' => $parent ) ); $this->assertFalse( is_wp_error( $cat ) ); $parent = $cat['id']; }
		$r = $this->request( 'POST', '/data/preview', array( 'data' => $this->payload(), 'target' => array( 'category_id' => $parent ) ) );
		$this->assertSame( 400, $r->get_status() );
	}
	private function payload() { return array( 'format' => 'uptab-nav', 'schema' => 1, 'pages' => array( array( 'title' => '主页' ) ), 'items' => array( array( 'kind' => 'bookmark', 'title' => '导入', 'url' => 'https://example.com/a?x=1', 'page_index' => 0, 'parent_index' => -1 ) ), 'notes' => array(), 'userlib' => array( 'categories' => array( array( 'title' => '目录', 'parent_index' => -1 ) ), 'items' => array( array( 'title' => '导入', 'url' => 'https://example.com/a?x=1', 'category_index' => 0 ) ) ) ); }
	public function test_merge_preview_atomic_receipt_and_duplicate_policies() {
		$user = self::factory()->user->create(); wp_set_current_user( $user ); $page = Uptab_Nav_Store::ensure_default_page( $user );
		$old = Uptab_Nav_Store::add_item( $user, array( 'page_id' => $page, 'title' => '原数据', 'url' => 'https://old.example' ) );
		$request = array( 'data' => $this->payload(), 'mode' => 'merge', 'duplicate_policy' => 'skip', 'operation_id' => 'merge-operation-0001' );
		$preview = $this->request( 'POST', '/data/preview', $request ); $request['expected_revision'] = $preview->get_data()['revision'];
		$one = $this->request( 'POST', '/data/commit', $request ); $this->assertSame( 200, $one->get_status() );
		$this->assertSame( $one->get_data(), $this->request( 'POST', '/data/commit', $request )->get_data() );
		$this->assertCount( 2, Uptab_Nav_Store::items( $user ) ); $this->assertNotNull( Uptab_Nav_Store_Context::fresh_item( $user, $old['id'] ) );
		$request['operation_id'] = 'merge-operation-0002'; $request['expected_revision'] = Uptab_Nav_Operations::revision( $user );
		$two = $this->request( 'POST', '/data/commit', $request ); $this->assertSame( 2, $two->get_data()['result']['counts']['skipped'] );
		$this->assertCount( 2, Uptab_Nav_Store::items( $user ) );
		$request['operation_id'] = 'merge-operation-0003'; $request['duplicate_policy'] = 'keep'; $request['expected_revision'] = Uptab_Nav_Operations::revision( $user );
		$this->assertSame( 200, $this->request( 'POST', '/data/commit', $request )->get_status() );
		$this->assertCount( 3, Uptab_Nav_Store::items( $user ) ); $this->assertSame( 2, Uptab_Nav_Userlib::listing( $user )['total'] );
	}
	public function test_failure_rolls_back_entire_batch_and_snapshot() {
		$user = self::factory()->user->create(); wp_set_current_user( $user ); Uptab_Nav_Store::ensure_default_page( $user );
		$request = array( 'data' => $this->payload(), 'mode' => 'replace', 'operation_id' => 'merge-failure-0001', 'expected_revision' => Uptab_Nav_Operations::revision( $user ) );
		$before = Uptab_Nav_Store::export_data( $user ); global $wpdb;
		$inject = function ( $query ) { return preg_match( '/^INSERT INTO `uptabtest_uptab_userlib`/', $query ) ? 'INSERT INTO uptab_missing_test_table VALUES (1)' : $query; };
		$previous = $wpdb->suppress_errors(); add_filter( 'query', $inject );
		try { $result = $this->request( 'POST', '/data/commit', $request ); } finally { remove_filter( 'query', $inject ); $wpdb->suppress_errors( $previous ); }
		$this->assertSame( 500, $result->get_status() ); $after = Uptab_Nav_Store::export_data( $user ); unset( $before['exported_at'], $after['exported_at'] ); $this->assertSame( $before, $after );
		$this->assertSame( array(), Uptab_Nav_Snapshots::listing( $user ) );
	}
}
