<?php
/** Schema 2 restore uses the same owner lock, quotas, ID remapping and operation receipts. */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Full_Backup {
	public static function remap_settings( $settings, $map ) {
		$settings['wallpaper'] = $map[$settings['wallpaper'] ?? ''] ?? ( $settings['wallpaper'] ?? '' );
		$favorites = json_decode( $settings['wall_favorites'] ?? '[]', true );
		$settings['wall_favorites'] = wp_json_encode( array_map( function ( $ref ) use ( $map ) { return $map[$ref] ?? $ref; }, is_array( $favorites ) ? $favorites : array() ) );
		$categories = json_decode( $settings['wall_categories'] ?? '{}', true ); $mapped = array();
		foreach ( is_array( $categories ) ? $categories : array() as $ref => $category ) $mapped[$map[$ref] ?? $ref] = $category;
		$settings['wall_categories'] = wp_json_encode( (object) $mapped ); return $settings;
	}
	public static function export( $user, $binary = false ) {
		$capture = Uptab_Nav_Snapshots::capture( $user, 'desktop,userlib' );
		$data = $capture['desktop']; $data['schema'] = 2; $data['userlib'] = $capture['userlib'];
		$data['settings'] = Uptab_Nav_Store::settings( $user ); $data['scope'] = 'full'; $data['assets'] = array(); $data['missing'] = array();
		foreach ( $data['items'] as &$item ) { $item['source'] = 'private'; $item['site_id'] = 0; } unset( $item );
		$map = array();
		foreach ( Uptab_Nav_Media::listing( $user ) as $i => $row ) {
			$key = 'image-' . $i; $ref = $row['ref']; unset( $row['id'], $row['ref'] );
			$row['key'] = $key; $row['path'] = 'assets/' . $key; $row['source'] = 'account';
			if ( $binary ) { $bytes = Uptab_Nav_Media::bytes( $user, (int) substr( $ref, 8 ) ); if ( is_wp_error( $bytes ) ) { $data['missing'][] = $row['title']; $row['included'] = false; } else $row['content'] = base64_encode( $bytes ); }
			else $row['source_ref'] = $ref; // Internal snapshot only, never exported to a portable package.
			$data['assets'][] = $row;
			$map[$ref] = 'asset:' . $key;
		}
		$data['settings'] = self::remap_settings( $data['settings'], $map );
		if ( preg_match( '/^(https?:|local:)/', $data['settings']['wallpaper'] ) ) $data['missing'][] = '当前壁纸是外部或本机资源，账号导出未包含';
		foreach ( $data['items'] as $item ) if ( $item['icon'] ) $data['missing'][] = '外部图标：' . $item['icon'];
		$data['missing'] = array_values( array_unique( $data['missing'] ) ); return $data;
	}
	public static function validate( $data ) {
		if ( ! is_array( $data ) || 2 !== ( $data['schema'] ?? null ) || 'uptab-nav' !== ( $data['format'] ?? '' ) || ! is_array( $data['settings'] ?? null ) || ! is_array( $data['assets'] ?? null ) || count( $data['assets'] ) > 60 ) return new WP_Error( 'uptab_backup_invalid', '完整备份格式无效', array( 'status' => 400 ) );
		$keys = array(); $total = 0;
		foreach ( $data['assets'] as $asset ) {
			$key = $asset['key'] ?? ''; if ( ! is_string( $key ) || ! preg_match( '/^[a-zA-Z0-9_-]{1,80}$/D', $key ) || isset( $keys[$key] ) || ( $asset['path'] ?? '' ) !== 'assets/' . $key ) return new WP_Error( 'uptab_backup_path', '图片路径或资源键无效', array( 'status' => 400 ) );
			$keys[$key] = true;
			if ( isset( $asset['content'] ) ) {
				$bytes = base64_decode( $asset['content'], true ); $info = Uptab_Nav_Media::validate( $bytes );
				if ( is_wp_error( $info ) ) return $info;
				if ( $info['sha256'] !== ( $asset['sha256'] ?? '' ) || $info['size'] !== (int) ( $asset['size'] ?? 0 ) || $info['mime'] !== ( $asset['mime'] ?? '' ) ) return new WP_Error( 'uptab_backup_digest', '图片摘要、大小或类型不一致', array( 'status' => 400 ) );
				$total += $info['size'];
			}
		}
		if ( $total > Uptab_Nav_Media::MAX_TOTAL ) return new WP_Error( 'uptab_media_quota', '备份图片超过 100 MiB', array( 'status' => 400 ) );
		$wall = $data['settings']['wallpaper'] ?? '';
		if ( ! is_string( $wall ) || ( 0 === strpos( $wall, 'asset:' ) && ! isset( $keys[substr( $wall, 6 )] ) ) || 0 === strpos( $wall, 'blob:' ) || 0 === strpos( $wall, 'account:' ) ) return new WP_Error( 'uptab_backup_reference', '壁纸资源引用无效', array( 'status' => 400 ) );
		return true;
	}
	public static function apply_locked( $user, $data, &$files = array() ) {
		$valid = self::validate( $data ); if ( is_wp_error( $valid ) ) return $valid;
		$desktop = $data; $desktop['schema'] = 1;
		$plan = Uptab_Nav_Bulk_Data::plan( $user, array( 'data' => $desktop, 'mode' => 'replace', 'duplicate_policy' => 'keep' ), true ); if ( is_wp_error( $plan ) ) return $plan;
		$before = Uptab_Nav_Snapshots::create_locked( $user, 'full' ); if ( is_wp_error( $before ) ) return $before;
		$map = array(); $missing = array();
		foreach ( $data['assets'] as $asset ) {
			if ( isset( $asset['source_ref'] ) && preg_match( '/^account:(\d+)$/D', $asset['source_ref'], $matches ) ) {
				$owned = Uptab_Nav_Media::row( $user, (int) $matches[1] ); if ( ! is_wp_error( $owned ) && $owned['sha256'] === $asset['sha256'] ) { $map[$asset['key']] = $asset['source_ref']; continue; }
			}
			if ( ! isset( $asset['content'] ) ) { $missing[] = $asset['title'] ?? $asset['key']; continue; }
			$existing = array_filter( Uptab_Nav_Media::listing( $user ), function ( $row ) use ( $asset ) { return $row['sha256'] === $asset['sha256']; } );
			if ( $existing ) { $map[$asset['key']] = reset( $existing )['ref']; continue; }
			$uploaded = Uptab_Nav_Media::upload( $user, base64_decode( $asset['content'], true ), $asset['title'] ?? '' ); if ( is_wp_error( $uploaded ) ) return $uploaded;
			$row = Uptab_Nav_Media::row( $user, $uploaded['id'] ); $files[] = Uptab_Nav_Media::root() . '/' . basename( $row['filename'] ); $map[$asset['key']] = $uploaded['ref'];
		}
		$result = Uptab_Nav_Bulk_Data::apply( $user, $plan ); if ( is_wp_error( $result ) ) return $result;
		$ref_map = array(); foreach ( $map as $key => $ref ) $ref_map['asset:' . $key] = $ref;
		$settings = self::remap_settings( $data['settings'], $ref_map );
		if ( 0 === strpos( $settings['wallpaper'] ?? '', 'asset:' ) ) $settings['wallpaper'] = $map[substr( $settings['wallpaper'], 6 )] ?? '';
		$saved = Uptab_Nav_Store::save_settings( $user, $settings ); if ( is_wp_error( $saved ) ) return $saved;
		$result['settings'] = $saved; $result['missing'] = $missing; return $result;
	}
	public static function restore( $user, $request ) {
		$files = array();
		// source_ref is reserved for owned internal snapshots, never accepted from uploaded packages.
		foreach ( (array) ( $request['data']['assets'] ?? array() ) as $asset ) if ( isset( $asset['source_ref'] ) ) return new WP_Error( 'uptab_backup_reference', '便携备份不得指定账号图片编号', array( 'status' => 400 ) );
		$result = Uptab_Nav_Operations::execute( $user, $request, function () use ( $user, $request, &$files ) { return self::apply_locked( $user, $request['data'], $files ); } );
		// Media registers cleanup on the enclosing transaction; unknown outcomes retain bytes.
		return $result;
	}
}
