<?php
/** Isolated production-method fixtures: no WordPress database or account is accessed. */
define( 'ABSPATH', __DIR__ . '/' );

function get_user_meta( $user_id, $key, $single ) {
	return $GLOBALS['uptab_test_settings'];
}
function home_url( $path ) {
	return 'http://uptab.dock.test' . $path;
}
function get_pages( $args ) {
	return array();
}
function wp_json_encode( $value, $flags = 0 ) {
	return json_encode( $value, $flags );
}
class Uptab_Nav_Plugin {
	const TEMPLATE_SLUG = 'uptab-nav-page.php';
}
class Uptab_Nav_Library {
	public static function icon_template() {
		return '';
	}
}

require dirname( __DIR__, 2 ) . '/includes/class-store.php';
require dirname( __DIR__, 2 ) . '/includes/class-dock.php';

$checks = array();
$check = function ( $condition, $name ) use ( &$checks ) {
	if ( ! $condition ) {
		throw new RuntimeException( $name );
	}
	$checks[] = $name;
};
$capture = function ( $method, $args = array() ) {
	$reflection = new ReflectionMethod( 'Uptab_Nav_Dock', $method );
	$reflection->setAccessible( true );
	ob_start();
	$reflection->invokeArgs( null, $args );
	return ob_get_clean();
};

$defaults = Uptab_Nav_Store::default_settings();
$check( false === $defaults['dock_reserve'], 'Backend default does not reserve footer height' );
$styles = array();
foreach ( array( 'missing' => array(), 'off' => array( 'dock_reserve' => false ), 'on' => array( 'dock_reserve' => true ) ) as $name => $saved ) {
	$GLOBALS['uptab_test_settings'] = $saved;
	$settings = Uptab_Nav_Store::settings( 1 );
	$check( $settings['dock_reserve'] === ( 'on' === $name ), 'Account saved choice preserved: ' . $name );
	$styles[ $name ] = $capture( 'head_style', array( $settings ) );
	$check( ( false !== strpos( $styles[ $name ], 'padding-bottom:' ) ) === ( 'on' === $name ), 'Account CSS only reserves when enabled: ' . $name );
}
$check( '' === $capture( 'head_style', array( array() ) ), 'Missing PHP settings do not reserve height' );
$reflection = new ReflectionMethod( 'Uptab_Nav_Dock', 'guest_defaults' );
$reflection->setAccessible( true );
$check( false === $reflection->invoke( null )['dock_reserve'], 'Guest-rendered default is off' );

echo json_encode( array(
	'php' => PHP_VERSION,
	'checks' => $checks,
	'defaults' => $defaults,
	'account_styles' => $styles,
	'guest_html' => $capture( 'render_guest' ),
), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES );
