<?php
class Uptab_Nav_Library_Bridge_Test extends Uptab_Nav_Test_Case {
	private $registered_sites = false;
	private $registered_taxonomy = false;

	public function set_up() {
		parent::set_up();
		if ( ! post_type_exists( 'sites' ) ) { register_post_type( 'sites', array( 'public' => true ) ); $this->registered_sites = true; }
		if ( ! taxonomy_exists( 'favorites' ) ) { register_taxonomy( 'favorites', 'sites', array( 'hierarchical' => true ) ); $this->registered_taxonomy = true; }
		Uptab_Nav_Library_Bridge::clear_page_cache();
	}

	public function tear_down() {
		if ( $this->registered_taxonomy ) unregister_taxonomy( 'favorites' );
		if ( $this->registered_sites ) unregister_post_type( 'sites' );
		Uptab_Nav_Library_Bridge::clear_page_cache();
		parent::tear_down();
	}

	public function test_public_lookup_returns_source_but_never_unpublished_content() {
		$id = self::factory()->post->create( array( 'post_type' => 'sites', 'post_status' => 'publish', 'post_title' => '来源网站' ) );
		update_post_meta( $id, '_sites_link', 'https://example.test' );
		$response = $this->request( 'GET', '/library/sites/' . $id );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $id, $response->get_data()['site']['site_id'] );
		$this->assertSame( get_permalink( $id ), $response->get_data()['site']['detail_url'] );
		$this->assertSame( 'no-store', $response->get_headers()['Cache-Control'] );
		wp_update_post( array( 'ID' => $id, 'post_status' => 'draft' ) );
		$this->assertSame( 404, $this->request( 'GET', '/library/sites/' . $id )->get_status() );
	}

	public function test_desktop_link_requires_a_published_desktop_page_and_only_carries_the_source_id() {
		$id = self::factory()->post->create( array( 'post_type' => 'sites', 'post_status' => 'publish' ) );
		$this->assertSame( '', Uptab_Nav_Library_Bridge::shortcode( array( 'site_id' => $id ) ) );
		$page = self::factory()->post->create( array( 'post_type' => 'page', 'post_status' => 'publish' ) );
		update_post_meta( $page, '_wp_page_template', Uptab_Nav_Plugin::TEMPLATE_SLUG );
		$link = Uptab_Nav_Library_Bridge::shortcode( array( 'site_id' => $id ) );
		$this->assertStringContainsString( 'uptab_site=' . $id, $link );
		$this->assertStringContainsString( '添加到我的桌面', $link );
		global $wpdb;
		$this->assertSame( 0, (int) $wpdb->get_var( 'SELECT COUNT(*) FROM ' . Uptab_Nav_Store_Context::table( 'items' ) ) );
		update_post_meta( $page, '_wp_page_template', 'default' );
		$this->assertSame( '', Uptab_Nav_Library_Bridge::shortcode( array( 'site_id' => $id ) ) );
	}

	public function test_unavailable_library_returns_not_found() {
		$id = self::factory()->post->create( array( 'post_type' => 'sites', 'post_status' => 'publish' ) );
		unregister_taxonomy( 'favorites' );
		try {
			$this->assertSame( 404, $this->request( 'GET', '/library/sites/' . $id )->get_status() );
		} finally {
			register_taxonomy( 'favorites', 'sites', array( 'hierarchical' => true ) );
		}
	}

	public function test_onenav_empty_content_hook_emits_a_single_entry() {
		$id = self::factory()->post->create( array( 'post_type' => 'sites', 'post_status' => 'publish', 'post_content' => '' ) );
		$page = self::factory()->post->create( array( 'post_type' => 'page', 'post_status' => 'publish' ) );
		update_post_meta( $page, '_wp_page_template', Uptab_Nav_Plugin::TEMPLATE_SLUG );
		$this->go_to( '/?post_type=sites&p=' . $id );
		the_post();
		ob_start();
		Uptab_Nav_Library_Bridge::render_theme_entry( 'sites' );
		Uptab_Nav_Library_Bridge::render_theme_entry( 'sites' );
		$output = ob_get_clean();
		$this->assertSame( 1, substr_count( $output, 'class="uptab-add-to-desktop ' ) );
	}

	public function test_content_filter_and_onenav_hook_do_not_duplicate_entry() {
		$id = self::factory()->post->create( array( 'post_type' => 'sites', 'post_status' => 'publish', 'post_content' => '网站说明' ) );
		$page = self::factory()->post->create( array( 'post_type' => 'page', 'post_status' => 'publish' ) );
		update_post_meta( $page, '_wp_page_template', Uptab_Nav_Plugin::TEMPLATE_SLUG );
		$this->go_to( '/?post_type=sites&p=' . $id );
		the_post();
		$content = Uptab_Nav_Library_Bridge::append_desktop_link( '网站说明' );
		ob_start();
		Uptab_Nav_Library_Bridge::render_theme_entry( 'sites' );
		$output = ob_get_clean();
		$this->assertSame( 1, substr_count( $content . $output, 'class="uptab-add-to-desktop ' ) );
	}

	public function test_selective_source_update_keeps_personal_values_and_appearance() {
		$id = self::factory()->post->create( array( 'post_type' => 'sites', 'post_status' => 'publish', 'post_title' => '来源名字' ) );
		update_post_meta( $id, '_sites_link', 'https://old.test' );
		update_post_meta( $id, '_sites_sescribe', '旧描述' );
		$user = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		wp_set_current_user( $user );
		$page = Uptab_Nav_Store::ensure_default_page( $user );
		$item = Uptab_Nav_Store::add_item( $user, array( 'source' => 'library', 'site_id' => $id, 'page_id' => $page ) );
		$this->assertNotWPError( $item );
		$payload = array( 'mode' => 'text', 'glyph' => '私', 'color' => '#336699', 'margin' => 17, 'desc' => '我的描述' );
		$edited = Uptab_Nav_Store::update_item( $user, $item['id'], array( 'title' => '我的名字', 'icon' => 'https://mine.test/icon.png', 'payload' => $payload ) );
		$this->assertNotWPError( $edited );
		wp_update_post( array( 'ID' => $id, 'post_title' => '主站新名字' ) );
		update_post_meta( $id, '_sites_link', 'https://new.test' );
		update_post_meta( $id, '_sites_sescribe', '主站新描述' );
		$personal = Uptab_Nav_Store::items( $user )[0];
		$this->assertSame( '我的名字', $personal['title'] );
		$this->assertSame( 'https://old.test', $personal['url'] );
		$this->assertSame( $payload, $personal['payload'] );
		$source = $this->request( 'GET', '/library/sites/' . $id )->get_data()['site'];
		$payload['desc'] = $source['desc'];
		$response = $this->request( 'POST', '/items/' . $item['id'], array( 'url' => $source['url'], 'payload' => $payload ) );
		$this->assertSame( 200, $response->get_status() );
		$saved = $response->get_data()['item'];
		$this->assertSame( 'https://new.test', $saved['url'] );
		$this->assertSame( '我的名字', $saved['title'] );
		$this->assertSame( 'https://mine.test/icon.png', $saved['icon'] );
		$this->assertSame( $payload, $saved['payload'] );
		$this->assertSame( '主站新名字', get_the_title( $id ) );
		wp_update_post( array( 'ID' => $id, 'post_status' => 'draft' ) );
		$this->assertSame( 'https://new.test', Uptab_Nav_Store::items( $user )[0]['url'] );
	}
}
