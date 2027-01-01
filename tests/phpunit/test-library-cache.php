<?php

class Uptab_Nav_Library_Cache_Test extends Uptab_Nav_Test_Case {
	private $registered_post_type;
	private $registered_taxonomy;

	public function set_up() {
		parent::set_up();
		$this->registered_post_type = ! post_type_exists( 'sites' );
		$this->registered_taxonomy = ! taxonomy_exists( 'favorites' );
		if ( $this->registered_post_type ) register_post_type( 'sites', array( 'public' => true ) );
		if ( $this->registered_taxonomy ) register_taxonomy( 'favorites', 'sites', array( 'hierarchical' => true ) );
		Uptab_Nav_Library::init();
		Uptab_Nav_Library::invalidate();
	}

	public function tear_down() {
		delete_option( 'uptab_test_theme_options' );
		if ( $this->registered_taxonomy ) unregister_taxonomy( 'favorites' );
		if ( $this->registered_post_type ) unregister_post_type( 'sites' );
		parent::tear_down();
	}

	private function site( $title, $url = 'https://example.org/', $status = 'publish' ) {
		$id = self::factory()->post->create( array( 'post_type' => 'sites', 'post_status' => $status, 'post_title' => $title ) );
		update_post_meta( $id, '_sites_link', $url );
		return $id;
	}

	public function test_category_tree_counts_distinct_published_sites_in_one_bulk_query() {
		$root = self::factory()->term->create( array( 'taxonomy' => 'favorites', 'name' => 'Root' ) );
		$a = self::factory()->term->create( array( 'taxonomy' => 'favorites', 'parent' => $root, 'name' => 'A' ) );
		$b = self::factory()->term->create( array( 'taxonomy' => 'favorites', 'parent' => $root, 'name' => 'B' ) );
		$deep = self::factory()->term->create( array( 'taxonomy' => 'favorites', 'parent' => $a, 'name' => 'Deep' ) );
		self::factory()->term->create( array( 'taxonomy' => 'favorites', 'name' => 'Empty' ) );
		$one = $this->site( 'One' );
		$two = $this->site( 'Two' );
		$draft = $this->site( 'Draft', 'https://example.org/', 'draft' );
		wp_set_object_terms( $one, array( $root, $a, $b, $deep ), 'favorites' );
		wp_set_object_terms( $two, array( $b ), 'favorites' );
		wp_set_object_terms( $draft, array( $deep ), 'favorites' );
		$queries = 0;
		$watch = function ( $sql ) use ( &$queries ) {
			if ( false !== strpos( $sql, 'SELECT DISTINCT tt.term_id, r.object_id' ) ) ++$queries;
			return $sql;
		};
		add_filter( 'query', $watch );
		try {
			$categories = Uptab_Nav_Library::categories();
			$this->assertCount( 1, $categories );
			$this->assertSame( 2, $categories[0]['count'] );
			$this->assertSame( 1, $categories[0]['children'][0]['count'] );
			$this->assertSame( $deep, $categories[0]['children'][0]['children'][0]['id'] );
			$this->assertSame( 2, $categories[0]['children'][1]['count'] );
			$this->assertSame( $categories, Uptab_Nav_Library::categories() );
			$this->assertSame( 1, $queries );
		} finally {
			remove_filter( 'query', $watch );
		}
	}

	public function test_list_cache_is_reused_and_main_site_changes_invalidate_it() {
		$id = $this->site( 'Before' );
		$queries = 0;
		$watch = function ( $query ) use ( &$queries ) { if ( 'sites' === $query->get( 'post_type' ) ) ++$queries; };
		add_action( 'pre_get_posts', $watch );
		try {
			$before = Uptab_Nav_Library::sites();
			$this->assertSame( $before, Uptab_Nav_Library::sites() );
			$this->assertSame( 1, $queries );
			$this->assertSame( get_permalink( $id ), $before['items'][0]['detail_url'] );
			wp_update_post( array( 'ID' => $id, 'post_title' => 'After' ) );
			$after = Uptab_Nav_Library::sites();
			$this->assertNotSame( $before['version'], $after['version'] );
			$this->assertSame( 'After', $after['items'][0]['title'] );
			update_post_meta( $id, '_sites_link', 'https://changed.example/' );
			$this->assertSame( 'https://changed.example/', Uptab_Nav_Library::sites()['items'][0]['url'] );
			wp_update_post( array( 'ID' => $id, 'post_status' => 'draft' ) );
			$this->assertSame( 0, Uptab_Nav_Library::sites()['total'] );
			wp_update_post( array( 'ID' => $id, 'post_status' => 'publish' ) );
			$this->assertSame( 1, Uptab_Nav_Library::sites()['total'] );
			wp_delete_post( $id, true );
			$this->assertSame( 0, Uptab_Nav_Library::sites()['total'] );
		} finally {
			remove_action( 'pre_get_posts', $watch );
		}
	}

	public function test_relationship_category_and_favicon_changes_change_version() {
		$id = $this->site( 'Site' );
		$term = self::factory()->term->create( array( 'taxonomy' => 'favorites', 'name' => 'First' ) );
		$this->assertSame( array(), Uptab_Nav_Library::categories() );
		$before = Uptab_Nav_Library::version();
		wp_set_object_terms( $id, array( $term ), 'favorites' );
		$this->assertNotSame( $before, Uptab_Nav_Library::version() );
		$this->assertSame( 'First', Uptab_Nav_Library::categories()[0]['name'] );
		wp_update_term( $term, 'favorites', array( 'name' => 'Renamed' ) );
		$this->assertSame( 'Renamed', Uptab_Nav_Library::categories()[0]['name'] );
		$before = Uptab_Nav_Library::version();
		update_option( 'uptab_test_theme_options', array( 'nested' => array( 'favicon_api' => 'https://icons.example/%host%' ) ) );
		$this->assertNotSame( $before, Uptab_Nav_Library::version() );
		$before = Uptab_Nav_Library::version();
		update_option( 'uptab_test_theme_options', array( 'nested' => array( 'favicon_api' => 'https://other.example/%host%' ) ) );
		$this->assertNotSame( $before, Uptab_Nav_Library::version() );
		$before = Uptab_Nav_Library::version();
		delete_option( 'uptab_test_theme_options' );
		$this->assertNotSame( $before, Uptab_Nav_Library::version() );
		wp_remove_object_terms( $id, array( $term ), 'favorites' );
		$this->assertSame( array(), Uptab_Nav_Library::categories() );
	}

	public function test_title_and_domain_search_are_literal_and_do_not_leak_to_other_queries() {
		$title = $this->site( 'Unique title', 'https://alpha.example/' );
		$domain = $this->site( 'Second', 'https://domain.example/path' );
		$other = $this->site( 'Other', 'https://other.example/' );
		wp_update_post( array( 'ID' => $other, 'post_content' => 'Unique title domain.example' ) );
		$this->site( 'Private domain.example', 'https://domain.example/', 'draft' );
		$this->assertSame( array( $title ), array_column( Uptab_Nav_Library::sites( array( 'search' => 'Unique title' ) )['items'], 'site_id' ) );
		$this->assertSame( array( $domain ), array_column( Uptab_Nav_Library::sites( array( 'search' => 'domain.example' ) )['items'], 'site_id' ) );
		$this->assertSame( 0, Uptab_Nav_Library::sites( array( 'search' => "%' OR 1=1 --" ) )['total'] );
		$this->assertSame( 0, Uptab_Nav_Library::sites( array( 'search' => '_' ) )['total'] );
		$plain = new WP_Query( array( 'post_type' => 'sites', 'post_status' => 'publish', 'fields' => 'ids', 'posts_per_page' => -1 ) );
		$this->assertCount( 3, $plain->posts );
	}

	public function test_search_filter_is_removed_when_a_query_throws() {
		$this->site( 'Search' );
		$failure = function ( $query ) { if ( 'sites' === $query->get( 'post_type' ) ) throw new RuntimeException( 'injected query failure' ); };
		$before = isset( $GLOBALS['wp_filter']['posts_where'] ) ? count( $GLOBALS['wp_filter']['posts_where']->callbacks, COUNT_RECURSIVE ) : 0;
		add_action( 'pre_get_posts', $failure );
		try {
			Uptab_Nav_Library::sites( array( 'search' => 'trigger exception' ) );
			$this->fail( 'Expected injected query failure.' );
		} catch ( RuntimeException $error ) {
			$this->assertSame( 'injected query failure', $error->getMessage() );
		} finally {
			remove_action( 'pre_get_posts', $failure );
		}
		$after = isset( $GLOBALS['wp_filter']['posts_where'] ) ? count( $GLOBALS['wp_filter']['posts_where']->callbacks, COUNT_RECURSIVE ) : 0;
		$this->assertSame( $before, $after );
	}

	public function test_invalid_terms_stay_empty_and_same_title_pagination_has_stable_id_order() {
		$first = $this->site( 'Same' );
		$second = $this->site( 'Same' );
		$this->assertSame( 0, Uptab_Nav_Library::sites( array( 'term' => 2147483647 ) )['total'] );
		$this->assertSame( 0, Uptab_Nav_Library::sites( array( 'term' => -1 ) )['total'] );
		$this->assertSame( $first, Uptab_Nav_Library::sites( array( 'per_page' => 1, 'page' => 1 ) )['items'][0]['site_id'] );
		$this->assertSame( $second, Uptab_Nav_Library::sites( array( 'per_page' => 1, 'page' => 2 ) )['items'][0]['site_id'] );
	}

	public function test_high_cardinality_search_has_a_fixed_transient_bound() {
		global $wpdb;
		$this->site( 'Search' );
		for ( $i = 0; $i < 80; ++$i ) Uptab_Nav_Library::sites( array( 'search' => 'unique-search-' . $i ) );
		$pattern = $wpdb->esc_like( '_transient_uptab_nav_library_page_' ) . '%';
		$count = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->options} WHERE option_name LIKE %s", $pattern ) );
		$this->assertLessThanOrEqual( Uptab_Nav_Library::LIST_CACHE_SLOTS, $count );
		$this->assertSame( 0, Uptab_Nav_Library::sites( array( 'search' => 'unique-search-0' ) )['total'] );
	}

	public function test_failed_category_statistics_are_not_cached_as_an_empty_library() {
		global $wpdb;
		$term = self::factory()->term->create( array( 'taxonomy' => 'favorites', 'name' => 'Available' ) );
		$id = $this->site( 'Available' );
		wp_set_object_terms( $id, array( $term ), 'favorites' );
		$fail = function ( $sql ) {
			return false !== strpos( $sql, 'SELECT DISTINCT tt.term_id, r.object_id' ) ? 'SELECT * FROM uptab_test_missing_library_table' : $sql;
		};
		$previous = $wpdb->suppress_errors();
		add_filter( 'query', $fail );
		try {
			$this->assertSame( array(), Uptab_Nav_Library::categories() );
			$this->assertFalse( get_transient( Uptab_Nav_Library::CACHE_KEY ) );
		} finally {
			remove_filter( 'query', $fail );
			$wpdb->suppress_errors( $previous );
		}
		$this->assertSame( 1, Uptab_Nav_Library::categories()[0]['count'] );
	}

	public function test_referenced_attachment_updates_and_deletion_invalidate_icon_cache() {
		$id = $this->site( 'Icon' );
		$attachment = self::factory()->post->create( array( 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image/png' ) );
		update_post_meta( $id, '_thumbnail', $attachment );
		$before = Uptab_Nav_Library::version();
		update_post_meta( $attachment, '_wp_attached_file', '2027/01/first-icon.png' );
		$this->assertNotSame( $before, Uptab_Nav_Library::version() );
		$before = Uptab_Nav_Library::version();
		update_post_meta( $attachment, '_wp_attachment_metadata', array( 'width' => 128, 'height' => 128, 'file' => '2027/01/first-icon.png' ) );
		$this->assertNotSame( $before, Uptab_Nav_Library::version() );
		$before = Uptab_Nav_Library::version();
		wp_delete_attachment( $attachment, true );
		$this->assertNotSame( $before, Uptab_Nav_Library::version() );
		$unrelated = self::factory()->post->create( array( 'post_type' => 'attachment', 'post_status' => 'inherit' ) );
		$before = Uptab_Nav_Library::version();
		update_post_meta( $unrelated, '_wp_attached_file', '2027/01/unrelated.png' );
		$this->assertSame( $before, Uptab_Nav_Library::version() );
	}
}
