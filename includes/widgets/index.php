<?php
/**
 * 组件的数据适配层。
 *
 * 一个需要外部数据的组件放一个 PHP，文件名即组件名，
 * 解析该家网站的代码只写在这个文件里，不往公共类里堆。
 *
 * 这里只做两件事：
 *   1. 提供一个登记处（register），组件文件自己把「类型 + 取数回调」挂上来；
 *   2. 按类型把请求转给它。
 * 页面上一个组件长什么样、能用哪几种尺寸、有哪些设置项，全在前端各自的目录里，
 * 后端不认识界面，也不写死任何一家的 HTML。
 *
 * 不需要外部数据的组件（笔记、倒计时）在这里没有文件，也不会被登记。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Widgets {

	/**
	 * 已登记的组件。type => array( label, data 回调 )
	 */
	private static $providers = array();

	/**
	 * 组件文件自登记。type 只认小写字母、数字、下划线。
	 */
	public static function register( $type, $args ) {
		$type = strtolower( (string) $type );

		if ( ! preg_match( '/^[a-z0-9_]{1,32}$/', $type ) ) {
			return;
		}

		$args         = is_array( $args ) ? $args : array();
		$args['type'] = $type;

		self::$providers[ $type ] = $args;
	}

	public static function providers() {
		return self::$providers;
	}

	public static function has( $type ) {
		return isset( self::$providers[ strtolower( (string) $type ) ] );
	}

	/**
	 * 取某个组件的数据。
	 *
	 * 没登记这个类型（比如纯前端组件）返回 null，接口据此回一句「这个组件不需要外部数据」，
	 * 不当成错误。
	 *
	 * @return array|WP_Error|null
	 */
	public static function data( $type, $args = array() ) {
		$type = strtolower( (string) $type );

		if ( ! isset( self::$providers[ $type ]['data'] ) ) {
			return null;
		}

		$callback = self::$providers[ $type ]['data'];

		if ( ! is_callable( $callback ) ) {
			return null;
		}

		return call_user_func( $callback, is_array( $args ) ? $args : array() );
	}

	/**
	 * 已添加人数，按组件类型数一遍。
	 *
	 * 组件的类型存在 items.payload 里（不另开列，避免为统计动表结构），
	 * 这里把 widget 那几行读出来解一遍。上限 40/人，量不大。
	 */
	public static function counts() {
		global $wpdb;

		$table = Uptab_Nav_Store::table( 'items' );
		$out   = array();

		if ( '' === $table ) {
			return $out;
		}

		$rows = $wpdb->get_col(
			$wpdb->prepare( "SELECT payload FROM {$table} WHERE kind = %s", 'widget' )
		);

		foreach ( (array) $rows as $raw ) {
			$decoded = json_decode( (string) $raw, true );

			if ( ! is_array( $decoded ) ) {
				continue;
			}

			$type = isset( $decoded['widget_type'] ) ? strtolower( (string) $decoded['widget_type'] ) : '';

			if ( '' === $type ) {
				continue;
			}

			$out[ $type ] = isset( $out[ $type ] ) ? ( (int) $out[ $type ] + 1 ) : 1;
		}

		return $out;
	}
}

/*
 * 把组件自己的数据文件挂上。文件名即组件名，一家一个文件。
 * 新增一个带数据的组件 = 往这个目录丢一个 php，不改这里。
 */
foreach ( (array) glob( UPTAB_NAV_DIR . 'includes/widgets/*.php' ) as $uptab_widget_file ) {
	if ( 'index.php' === basename( $uptab_widget_file ) ) {
		continue;
	}

	require_once $uptab_widget_file;
}
