<?php
/** Copy to the disposable test site's mu-plugins; never install on the main site. */
if ( ! defined( 'DB_NAME' ) || ! preg_match( '/^uptab_nav_test_[a-z0-9_]+$/', DB_NAME ) ) return;
if ( defined( 'UPTAB_RUNNING_INTEGRATION_TESTS' ) || ( defined( 'WP_INSTALLING' ) && WP_INSTALLING ) ) return;
add_action( 'init', function () {
	if ( ! post_type_exists( 'sites' ) ) register_post_type( 'sites', array( 'public' => true, 'label' => 'Test sites', 'rewrite' => array( 'slug' => 'sites' ) ) );
	if ( ! taxonomy_exists( 'favorites' ) ) register_taxonomy( 'favorites', 'sites', array( 'hierarchical' => true, 'public' => true ) );
}, 5 );
