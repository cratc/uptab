<?php
class Uptab_Nav_Sync_Conflict_Test extends Uptab_Nav_Test_Case {
	public function test_two_clients_cannot_overwrite_the_same_revision_and_receipts_reconcile() {
		$user = self::factory()->user->create(); wp_set_current_user( $user );
		Uptab_Nav_Store::ensure_default_page( $user );
		$r = Uptab_Nav_Operations::revision( $user );
		$headers = array( 'X-Uptab-Revision' => (string) $r, 'X-Uptab-Operation' => 'ordinary-client-a-001' );
		$one = $this->request( 'POST', '/settings', array( 'icon_size' => 72 ), $headers );
		$this->assertSame( 200, $one->get_status() );
		$this->assertSame( $r + 1, $one->get_data()['revision'] );
		$this->assertSame( $one->get_data(), $this->request( 'POST', '/settings', array( 'icon_size' => 72 ), $headers )->get_data() );
		$headers['X-Uptab-Operation'] = 'ordinary-client-b-001';
		$two = $this->request( 'POST', '/settings', array( 'icon_size' => 94 ), $headers );
		$this->assertSame( 409, $two->get_status() );
		$this->assertSame( 72, Uptab_Nav_Store::settings( $user )['icon_size'] );
		$this->assertSame( $r + 1, $two->get_data()['data']['revision'] );
	}
}
