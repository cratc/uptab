<?php
/** 稳定的数据门面：保留 REST、组件和模板使用的公开方法与参数。 */
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/class-store-context.php';
require_once __DIR__ . '/class-settings.php';
require_once __DIR__ . '/class-pages.php';
require_once __DIR__ . '/class-notes.php';
require_once __DIR__ . '/class-items.php';
require_once __DIR__ . '/class-catalog.php';
require_once __DIR__ . '/class-data-transfer.php';
require_once __DIR__ . '/class-operations.php';
require_once __DIR__ . '/class-userlib.php';
require_once __DIR__ . '/class-snapshots.php';
require_once __DIR__ . '/class-bulk-data.php';

class Uptab_Nav_Store {

	const TABLES = Uptab_Nav_Store_Context::TABLES;

	public static function table( $name ) {
		return Uptab_Nav_Store_Context::table( $name );
	}

	public static function pages( $user_id ) {
		return Uptab_Nav_Pages::pages( $user_id );
	}

	public static function ensure_default_page( $user_id ) {
		return Uptab_Nav_Pages::ensure_default_page( $user_id );
	}

	public static function items( $user_id ) {
		return Uptab_Nav_Items::items( $user_id );
	}

	public static function dock_items( $user_id ) {
		return Uptab_Nav_Items::dock_items( $user_id );
	}

	public static function limits() {
		return Uptab_Nav_Store_Context::limits();
	}

	public static function page_belongs( $user_id, $page_id ) {
		return Uptab_Nav_Store_Context::page_belongs( $user_id, $page_id );
	}

	public static function add_item( $user_id, $data ) {
		return Uptab_Nav_Items::add_item( $user_id, $data );
	}

	public static function item_snapshot( $user_id, $item_id, $lock = false ) {
		return Uptab_Nav_Items::item_snapshot( $user_id, $item_id, $lock );
	}

	public static function delete_item( $user_id, $item_id ) {
		return Uptab_Nav_Items::delete_item( $user_id, $item_id );
	}

	public static function move_item( $user_id, $item_id, $args ) {
		return Uptab_Nav_Items::move_item( $user_id, $item_id, $args );
	}

	public static function layout_page( $user_id, $page, $cols ) {
		return Uptab_Nav_Items::layout_page( $user_id, $page, $cols );
	}

	public static function place_item( $user_id, $item_id, $x, $y, $cols ) {
		return Uptab_Nav_Items::place_item( $user_id, $item_id, $x, $y, $cols );
	}

	public static function create_folder( $user_id, $a_id, $b_id ) {
		return Uptab_Nav_Items::create_folder( $user_id, $a_id, $b_id );
	}

	public static function dissolve_folder( $user_id, $folder_id ) {
		return Uptab_Nav_Items::dissolve_folder( $user_id, $folder_id );
	}

	public static function create_page( $user_id, $title, $icon = '' ) {
		return Uptab_Nav_Pages::create_page( $user_id, $title, $icon );
	}

	public static function update_page( $user_id, $page_id, $title, $icon = null ) {
		return Uptab_Nav_Pages::update_page( $user_id, $page_id, $title, $icon );
	}

	public static function delete_page( $user_id, $page_id ) {
		return Uptab_Nav_Pages::delete_page( $user_id, $page_id );
	}

	public static function move_page( $user_id, $page_id, $dir ) {
		return Uptab_Nav_Pages::move_page( $user_id, $page_id, $dir );
	}

	public static function update_item( $user_id, $item_id, $data ) {
		return Uptab_Nav_Items::update_item( $user_id, $item_id, $data );
	}

	public static function restore_items( $user_id, $rows, $notes = array(), $request_id = '' ) {
		return Uptab_Nav_Items::restore_items( $user_id, $rows, $notes, $request_id );
	}

	public static function notes( $user_id, $item_id ) {
		return Uptab_Nav_Notes::notes( $user_id, $item_id );
	}

	public static function add_note( $user_id, $data ) {
		return Uptab_Nav_Notes::add_note( $user_id, $data );
	}

	public static function update_note( $user_id, $note_id, $data ) {
		return Uptab_Nav_Notes::update_note( $user_id, $note_id, $data );
	}

	public static function delete_note( $user_id, $note_id ) {
		return Uptab_Nav_Notes::delete_note( $user_id, $note_id );
	}

	public static function wallpapers( $enabled_only = true ) {
		return Uptab_Nav_Catalog::wallpapers( $enabled_only );
	}

	public static function hot_sources( $enabled_only = true ) {
		return Uptab_Nav_Catalog::hot_sources( $enabled_only );
	}

	public static function hot_source( $slug ) {
		return Uptab_Nav_Catalog::hot_source( $slug );
	}

	public static function clean_slug( $slug ) {
		return Uptab_Nav_Catalog::clean_slug( $slug );
	}

	public static function userlib( $user_id, $limit = 200 ) {
		return Uptab_Nav_Catalog::userlib( $user_id, $limit );
	}

	public static function add_userlib( $user_id, $data ) {
		return Uptab_Nav_Userlib::save( $user_id, 0, $data );
	}

	public static function export_data( $user_id ) {
		return Uptab_Nav_Data_Transfer::export_data( $user_id );
	}

	public static function import_data( $user_id, $payload ) {
		return Uptab_Nav_Data_Transfer::import_data( $user_id, $payload );
	}

	public static function settings( $user_id ) {
		return Uptab_Nav_Settings::settings( $user_id );
	}

	public static function save_settings( $user_id, $data ) {
		return Uptab_Nav_Settings::save_settings( $user_id, $data );
	}

	public static function default_settings() {
		return Uptab_Nav_Settings::default_settings();
	}

	public static function guest_dock_preset() {
		return Uptab_Nav_Settings::guest_dock_preset();
	}

	public static function merge_settings( $saved ) {
		return Uptab_Nav_Settings::merge_settings( $saved );
	}
}
