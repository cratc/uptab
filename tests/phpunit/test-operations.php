<?php
class Uptab_Nav_Operations_Test extends Uptab_Nav_Test_Case {
	public function test_receipts_are_atomic_and_scoped_and_detect_changed_input() {
		$user = self::factory()->user->create();
		$other = self::factory()->user->create();
		$page = Uptab_Nav_Store::ensure_default_page( $user );
		$revision = Uptab_Nav_Operations::revision( $user );
		$request = array( 'operation_id' => 'test-operation-0001', 'expected_revision' => $revision, 'data' => array( 'title' => '新增' ) );
		$write = function () use ( $user, $page ) { return Uptab_Nav_Store::add_item( $user, array( 'page_id' => $page, 'title' => '新增', 'url' => 'https://example.com' ) ); };
		$one = Uptab_Nav_Operations::execute( $user, $request, $write );
		$this->assertFalse( is_wp_error( $one ) );
		$two = Uptab_Nav_Operations::execute( $user, $request, $write );
		$this->assertSame( $one, $two );
		$this->assertCount( 1, Uptab_Nav_Store::items( $user ) );
		$this->assertSame( $revision + 1, $one['revision'] );
		$this->assertTrue( is_wp_error( Uptab_Nav_Operations::receipt( $other, $request['operation_id'] ) ) );
		$request['data']['title'] = '不同';
		$this->assertSame( 'uptab_operation_conflict', Uptab_Nav_Operations::execute( $user, $request, $write )->get_error_code() );
		$request['operation_id'] = 'test-operation-0002';
		$this->assertSame( 'uptab_revision_conflict', Uptab_Nav_Operations::execute( $user, $request, $write )->get_error_code() );
	}
	public function test_failed_operation_does_not_store_receipt_or_advance_revision() {
		$user = self::factory()->user->create();
		Uptab_Nav_Store::ensure_default_page( $user );
		$r = Uptab_Nav_Operations::revision( $user );
		$result = Uptab_Nav_Operations::execute( $user, array( 'operation_id' => 'failed-operation-0001', 'expected_revision' => $r ), function () use ( $user ) {
			Uptab_Nav_Store::create_page( $user, '回滚' );
			return new WP_Error( 'test_failed', '失败' );
		} );
		$this->assertTrue( is_wp_error( $result ) );
		$this->assertCount( 1, Uptab_Nav_Store::pages( $user ) );
		$this->assertSame( $r, Uptab_Nav_Operations::revision( $user ) );
		$this->assertTrue( is_wp_error( Uptab_Nav_Operations::receipt( $user, 'failed-operation-0001' ) ) );
	}
}
