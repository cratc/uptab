<?php
/** Personal static images in explicitly configured storage outside the document root. */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Media {
	const MAX_FILE = 10485760;
	const MAX_TOTAL = 104857600;
	public static function root() {
		$dir = defined( 'UPTAB_NAV_PRIVATE_MEDIA_DIR' ) ? UPTAB_NAV_PRIVATE_MEDIA_DIR : '';
		if ( ! is_string( $dir ) || ! $dir || ! is_dir( $dir ) || ! is_writable( $dir ) ) return new WP_Error( 'uptab_media_configuration', '账号图片存储尚未配置，请使用仅本机上传或联系管理员', array( 'status' => 503 ) );
		$resolved = wp_normalize_path( realpath( $dir ) );
		foreach ( array( ABSPATH, $_SERVER['DOCUMENT_ROOT'] ?? ABSPATH ) as $public ) {
			$public = wp_normalize_path( realpath( $public ) ?: $public );
			if ( $public && ( strtolower( $resolved ) === strtolower( rtrim( $public, '/' ) ) || 0 === strpos( strtolower( $resolved ) . '/', strtolower( rtrim( $public, '/' ) ) . '/' ) ) ) return new WP_Error( 'uptab_media_configuration', '账号图片目录必须位于网站目录之外', array( 'status' => 503 ) );
		}
		return $resolved;
	}
	public static function validate( $bytes ) {
		if ( ! is_string( $bytes ) || ! strlen( $bytes ) || strlen( $bytes ) > self::MAX_FILE ) return new WP_Error( 'uptab_media_size', '图片最大 10 MiB', array( 'status' => 400 ) );
		$info = @getimagesizefromstring( $bytes );
		$mime = $info['mime'] ?? '';
		if ( ! in_array( $mime, array( 'image/jpeg', 'image/png', 'image/webp' ), true ) || $info[0] * $info[1] > 40000000 || $info[0] > 12000 || $info[1] > 12000 || ( 'image/png' === $mime && false !== strpos( $bytes, 'acTL' ) ) || ( 'image/webp' === $mime && false !== strpos( substr( $bytes, 0, 100 ), 'ANIM' ) ) ) return new WP_Error( 'uptab_media_type', '只支持静态 JPG、PNG、WebP，最多 4000 万像素', array( 'status' => 400 ) );
		return array( 'mime' => $mime, 'width' => $info[0], 'height' => $info[1], 'size' => strlen( $bytes ), 'sha256' => hash( 'sha256', $bytes ) );
	}
	public static function listing( $user ) {
		global $wpdb; $table = Uptab_Nav_Store::table( 'media' );
		$rows = Uptab_Nav_Store_Context::checked_read( $wpdb->get_results( $wpdb->prepare( "SELECT id,title,mime,width,height,size,sha256 FROM {$table} WHERE user_id=%d ORDER BY id DESC", $user ), ARRAY_A ) );
		foreach ( $rows as &$r ) { $r['id'] = (int) $r['id']; $r['ref'] = 'account:' . $r['id']; } unset( $r ); return $rows;
	}
	public static function row( $user, $id ) {
		global $wpdb; $table = Uptab_Nav_Store::table( 'media' );
		$r = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row( $wpdb->prepare( "SELECT * FROM {$table} WHERE user_id=%d AND id=%d", $user, $id ), ARRAY_A ) );
		return $r ?: new WP_Error( 'uptab_media_missing', '图片不在当前账号中', array( 'status' => 404 ) );
	}
	public static function bytes( $user, $id ) {
		$row = self::row( $user, $id ); if ( is_wp_error( $row ) ) return $row;
		$root = self::root(); if ( is_wp_error( $root ) ) return $root;
		$bytes = @file_get_contents( $root . '/' . basename( $row['filename'] ) );
		if ( false === $bytes || ! hash_equals( $row['sha256'], hash( 'sha256', $bytes ) ) ) return new WP_Error( 'uptab_media_missing', '图片文件缺失或已损坏', array( 'status' => 404 ) );
		return $bytes;
	}
	public static function upload( $user, $bytes, $title = '' ) {
		$info = self::validate( $bytes ); if ( is_wp_error( $info ) ) return $info;
		$root = self::root(); if ( is_wp_error( $root ) ) return $root;
		$filename = wp_generate_uuid4() . '.bin'; $path = $root . '/' . $filename;
		if ( strlen( $bytes ) !== @file_put_contents( $path, $bytes, LOCK_EX ) ) { @unlink( $path ); return new WP_Error( 'uptab_media_failed', '图片暂存失败', array( 'status' => 500 ) ); }
		$result = Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $filename, $title, $info, $path ) {
			Uptab_Nav_Store_Context::after_rollback( function () use ( $path ) { @unlink( $path ); } );
			global $wpdb; $table = Uptab_Nav_Store::table( 'media' );
			$quota = Uptab_Nav_Store_Context::checked_read( $wpdb->get_row( $wpdb->prepare( "SELECT COUNT(*) AS total,COALESCE(SUM(size),0) AS bytes FROM {$table} WHERE user_id=%d", $user ), ARRAY_A ) );
			if ( $quota['total'] >= 60 || $quota['bytes'] + $info['size'] > self::MAX_TOTAL ) return new WP_Error( 'uptab_media_quota', '账号图片最多 60 张、总计 100 MiB', array( 'status' => 400 ) );
			Uptab_Nav_Store_Context::checked_write( $wpdb->insert( $table, array_merge( $info, array( 'user_id' => $user, 'filename' => $filename, 'title' => sanitize_text_field( $title ) ) ) ) );
			$id = (int) $wpdb->insert_id; return array_merge( $info, array( 'id' => $id, 'title' => sanitize_text_field( $title ), 'ref' => 'account:' . $id ) );
		} );
		if ( is_wp_error( $result ) && 'unknown' !== ( $result->get_error_data()['outcome'] ?? '' ) ) @unlink( $path );
		return $result;
	}
	public static function remove( $user, $id ) {
		return Uptab_Nav_Store_Context::atomic_write( $user, function () use ( $user, $id ) {
			global $wpdb; $row = self::row( $user, $id ); if ( is_wp_error( $row ) ) return $row;
			$ref = 'account:' . (int) $id;
			if ( Uptab_Nav_Store::settings( $user )['wallpaper'] === $ref ) return new WP_Error( 'uptab_media_in_use', '先更换当前壁纸，再删除图片', array( 'status' => 409 ) );
			$table = Uptab_Nav_Store::table( 'snapshots' );
			$snapshots = Uptab_Nav_Store_Context::checked_read( $wpdb->get_col( $wpdb->prepare( "SELECT data FROM {$table} WHERE user_id=%d AND scope='full'", $user ) ) );
			foreach ( $snapshots as $s ) if ( false !== strpos( $s, '"' . $ref . '"' ) ) return new WP_Error( 'uptab_media_in_use', '历史恢复点仍引用这张图片，请保留它', array( 'status' => 409 ) );
			Uptab_Nav_Store_Context::checked_write( $wpdb->delete( Uptab_Nav_Store::table( 'media' ), array( 'id' => $id, 'user_id' => $user ) ) );
			$root = self::root();
			if ( ! is_wp_error( $root ) ) {
				$path = $root . '/' . basename( $row['filename'] );
				Uptab_Nav_Store_Context::after_commit( function () use ( $path ) { @unlink( $path ); } );
			}
			return array( 'id' => $id );
		} );
	}
	public static function register() {
		foreach ( array( '/media' => array( 'GET','POST' ), '/media/(?P<id>\d+)' => array( 'GET','DELETE' ), '/media/(?P<id>\d+)/content' => array( 'GET' ) ) as $path => $methods ) {
			register_rest_route( Uptab_Nav_REST::NS, $path, array( 'methods' => $methods, 'permission_callback' => array( 'Uptab_Nav_REST', 'require_login' ), 'callback' => array( __CLASS__, 'dispatch' ) ) );
		}
	}
	public static function dispatch( $r ) {
		$user = get_current_user_id(); $id = (int) $r['id'];
		if ( 'POST' === $r->get_method() ) { $d = $r->get_json_params(); $bytes = base64_decode( $d['content'] ?? '', true ); $result = self::upload( $user, $bytes, $d['title'] ?? '' ); return is_wp_error( $result ) ? $result : array( 'item' => $result, 'revision' => Uptab_Nav_Operations::revision( $user ) ); }
		if ( 'DELETE' === $r->get_method() ) return self::remove( $user, $id );
		if ( ! $id ) { $root = self::root(); return array( 'items' => self::listing( $user ), 'configured' => ! is_wp_error( $root ), 'message' => is_wp_error( $root ) ? $root->get_error_message() : '' ); }
		$row = self::row( $user, $id ); if ( is_wp_error( $row ) ) return $row;
		if ( false !== strpos( $r->get_route(), '/content' ) ) { $bytes = self::bytes( $user, $id ); return is_wp_error( $bytes ) ? $bytes : new WP_REST_Response( array( 'binary' => $bytes ), 200, array( 'Content-Type' => $row['mime'], 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff' ) ); }
		unset( $row['user_id'], $row['filename'] ); return array( 'item' => $row );
	}
	public static function serve( $served, $result, $request ) {
		if ( 200 === $result->get_status() && preg_match( '~^/uptab/v1/media/\d+/content$~D', $request->get_route() ) ) { echo $result->get_data()['binary']; return true; } return $served;
	}
}
add_action( 'rest_api_init', array( 'Uptab_Nav_Media', 'register' ) );
add_filter( 'rest_pre_serve_request', array( 'Uptab_Nav_Media', 'serve' ), 10, 3 );
