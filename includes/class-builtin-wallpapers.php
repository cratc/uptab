<?php
/** Shipped static catalog. IDs are portable across installs; no database rows are needed. */
if ( ! defined( 'ABSPATH' ) ) exit;
class Uptab_Nav_Builtin_Wallpapers {
	public static function items() {
		$root = UPTAB_NAV_DIR . 'assets/wallpapers/';
		$manifest = json_decode( (string) @file_get_contents( $root . 'manifest.json' ), true );
		if ( ! is_array( $manifest ) || 1 !== ( $manifest['schema'] ?? 0 ) ) return array();
		$items = array(); $seen = array();
		foreach ( (array) ( $manifest['items'] ?? array() ) as $row ) {
			$id = $row['id'] ?? '';
			if ( ! preg_match( '/^uptab-(abstract|nature|city|minimal)-[0-9]{3}$/D', $id ) || isset( $seen[$id] ) ) continue;
			$valid = true;
			foreach ( array( 'full', 'thumb' ) as $kind ) {
				$file = $row[$kind] ?? '';
				$folder = 'full' === $kind ? 'full' : 'thumbs';
				if ( ! preg_match( '#^' . $folder . '/[a-z0-9-]+\.webp$#D', $file ) || ! is_file( $root . $file ) ) $valid = false;
			}
			if ( ! $valid ) continue;
			$seen[$id] = true;
			$items[] = array( 'id' => $id, 'ref' => 'builtin:' . $id, 'source' => 'builtin', 'title' => (string) ( $row['title'] ?? $id ), 'category' => (string) ( $row['category'] ?? '' ), 'url' => UPTAB_NAV_URL . 'assets/wallpapers/' . $row['full'], 'thumb' => UPTAB_NAV_URL . 'assets/wallpapers/' . $row['thumb'], 'width' => (int) ( $row['width'] ?? 0 ), 'height' => (int) ( $row['height'] ?? 0 ), 'size' => filesize( $root . $row['full'] ), 'license' => (string) ( $row['license'] ?? '' ), 'credit' => (string) ( $row['credit'] ?? '' ) );
		}
		return $items;
	}
	public static function urls() {
		$out = array(); foreach ( self::items() as $row ) $out[$row['ref']] = $row['url']; return $out;
	}
}
