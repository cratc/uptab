<?php
/**
 * 建表与版本升级。
 *
 * 插件自有表及 user_meta uptab_settings 保存个人数据与插件配置。
 * 主题数据（OneNav 的 sites / favorites）不在这里，插件只读不写。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Install {

	const DB_VERSION = '1.2.0';

	public static function activate() {
		self::install_tables();

		if ( false === get_option( 'uptab_nav_limits', false ) ) {
			add_option(
				'uptab_nav_limits',
				array(
					'pages'   => 12,
					'items'   => 800,
					'folders' => 80,
					'dock'    => 16,
					'notes'   => 200,
					'widgets' => 40,
					'import'  => 500,
					'userlib' => 500,
				)
			);
		}

		update_option( 'uptab_nav_version', UPTAB_NAV_VERSION );
		flush_rewrite_rules();
	}

	public static function deactivate() {
		flush_rewrite_rules();
	}

	/**
	 * 每次 init 问一句，版本对上就直接返回，不碰库。
	 */
	public static function maybe_upgrade() {
		if ( self::DB_VERSION === get_option( 'uptab_nav_db_version' ) ) {
			return;
		}
		self::install_tables();
	}

	public static function install_tables() {
		global $wpdb;
		require_once ABSPATH . 'wp-admin/includes/upgrade.php';

		$charset = 'ENGINE=InnoDB ' . $wpdb->get_charset_collate();
		$p       = $wpdb->prefix;
		$zero    = "datetime NOT NULL DEFAULT '0000-00-00 00:00:00'";

		$statements = array();
        $statements[] = "CREATE TABLE {$p}uptab_media (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            user_id bigint(20) unsigned NOT NULL,
            title varchar(160) NOT NULL DEFAULT '',
            filename varchar(80) NOT NULL,
            mime varchar(32) NOT NULL,
            width int unsigned NOT NULL,
            height int unsigned NOT NULL,
            size bigint unsigned NOT NULL,
            sha256 char(64) NOT NULL,
            PRIMARY KEY  (id),
            KEY user_id (user_id)
        ) {$charset};";

		$statements[] = "CREATE TABLE {$p}uptab_pages (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			title varchar(80) NOT NULL DEFAULT '',
			icon varchar(32) NOT NULL DEFAULT '',
			sort_order int(11) NOT NULL DEFAULT 0,
			created_at {$zero},
			updated_at {$zero},
			PRIMARY KEY  (id),
			KEY user_sort (user_id,sort_order)
		) {$charset};";

		$statements[] = "CREATE TABLE {$p}uptab_items (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			page_id bigint(20) unsigned NOT NULL DEFAULT 0,
			parent_id bigint(20) unsigned NOT NULL DEFAULT 0,
			zone varchar(12) NOT NULL DEFAULT 'grid',
			kind varchar(16) NOT NULL DEFAULT 'bookmark',
			source varchar(16) NOT NULL DEFAULT 'private',
			site_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title varchar(160) NOT NULL DEFAULT '',
			url text NULL,
			icon text NULL,
			w smallint(5) unsigned NOT NULL DEFAULT 1,
			h smallint(5) unsigned NOT NULL DEFAULT 1,
			pos_x smallint(6) NOT NULL DEFAULT -1,
			pos_y smallint(6) NOT NULL DEFAULT -1,
			sort_order int(11) NOT NULL DEFAULT 0,
			payload longtext NULL,
			created_at {$zero},
			updated_at {$zero},
			PRIMARY KEY  (id),
			KEY user_page (user_id,page_id,zone,parent_id,sort_order),
			KEY site_ref (site_id)
		) {$charset};";

		$statements[] = "CREATE TABLE {$p}uptab_notes (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			item_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title varchar(160) NOT NULL DEFAULT '',
			content longtext NULL,
			type varchar(8) NOT NULL DEFAULT 'note',
			checked tinyint(1) NOT NULL DEFAULT 0,
            category varchar(80) NOT NULL DEFAULT '',
            due_date varchar(10) NOT NULL DEFAULT '',
            archived tinyint(1) NOT NULL DEFAULT 0,
			sort_order int(11) NOT NULL DEFAULT 0,
			created_at {$zero},
			updated_at {$zero},
			PRIMARY KEY  (id),
			KEY user_item (user_id,item_id,sort_order)
		) {$charset};";

		$statements[] = "CREATE TABLE {$p}uptab_submissions (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			item_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title varchar(160) NOT NULL DEFAULT '',
			url text NULL,
			icon text NULL,
			description text NULL,
			status varchar(16) NOT NULL DEFAULT 'pending',
			site_id bigint(20) unsigned NOT NULL DEFAULT 0,
			reviewer_id bigint(20) unsigned NOT NULL DEFAULT 0,
			note text NULL,
			created_at {$zero},
			updated_at {$zero},
			PRIMARY KEY  (id),
			KEY status_created (status,created_at)
		) {$charset};";

		$statements[] = "CREATE TABLE {$p}uptab_wallpapers (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			attachment_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title varchar(160) NOT NULL DEFAULT '',
			url text NULL,
			source varchar(16) NOT NULL DEFAULT 'custom',
			sort_order int(11) NOT NULL DEFAULT 0,
			enabled tinyint(1) NOT NULL DEFAULT 1,
			created_at {$zero},
			PRIMARY KEY  (id),
			KEY enabled_sort (enabled,sort_order)
		) {$charset};";

		// 每用户一份的私有书签库。与主题的 sites / favorites 无关，
		// 不挂分类、不进公共库，别人读不到（每条查询都带 user_id）。
		$statements[] = "CREATE TABLE {$p}uptab_userlib (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			category_id bigint(20) unsigned NOT NULL DEFAULT 0,
			url_key char(64) NOT NULL DEFAULT '',
			sort_order int(11) NOT NULL DEFAULT 0,
			title varchar(160) NOT NULL DEFAULT '',
			url text NULL,
			icon text NULL,
			description text NULL,
			source varchar(16) NOT NULL DEFAULT 'submit',
			item_id bigint(20) unsigned NOT NULL DEFAULT 0,
			created_at {$zero},
			updated_at {$zero},
			PRIMARY KEY  (id),
			KEY user_created (user_id,created_at),
			KEY user_category_sort (user_id,category_id,sort_order),
			KEY user_url (user_id,url_key)
		) {$charset};";

		// 热榜接口。管理员在后台维护，前端只读「启用」的那些。
		// slug 是前端与磁贴认的键，唯一；url 允许一行一个放多个候选地址。
		$statements[] = "CREATE TABLE {$p}uptab_hot_sources (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			slug varchar(32) NOT NULL DEFAULT '',
			title varchar(80) NOT NULL DEFAULT '',
			url text NULL,
			kind varchar(8) NOT NULL DEFAULT 'auto',
			note varchar(160) NOT NULL DEFAULT '',
			default_on tinyint(1) NOT NULL DEFAULT 1,
			sort_order int(11) NOT NULL DEFAULT 0,
			enabled tinyint(1) NOT NULL DEFAULT 1,
			created_at {$zero},
			PRIMARY KEY  (id),
			UNIQUE KEY slug (slug),
			KEY enabled_sort (enabled,sort_order)
		) {$charset};";


		$statements[] = "CREATE TABLE {$p}uptab_userlib_categories (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			parent_id bigint(20) unsigned NOT NULL DEFAULT 0,
			title varchar(160) NOT NULL DEFAULT '',
			sort_order int(11) NOT NULL DEFAULT 0,
			PRIMARY KEY  (id),
			KEY user_parent (user_id,parent_id,sort_order)
		) {$charset};";
		$statements[] = "CREATE TABLE {$p}uptab_user_state (
			user_id bigint(20) unsigned NOT NULL,
			revision bigint(20) unsigned NOT NULL DEFAULT 0,
			PRIMARY KEY  (user_id)
		) {$charset};";
		$statements[] = "CREATE TABLE {$p}uptab_operations (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			operation_id varchar(80) NOT NULL,
			digest char(64) NOT NULL,
			status varchar(16) NOT NULL DEFAULT 'confirmed',
			result longtext NOT NULL,
			created_at {$zero},
			PRIMARY KEY  (id),
			UNIQUE KEY user_operation (user_id,operation_id)
		) {$charset};";
		$statements[] = "CREATE TABLE {$p}uptab_snapshots (
			id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
			user_id bigint(20) unsigned NOT NULL,
			scope varchar(32) NOT NULL,
			revision bigint(20) unsigned NOT NULL DEFAULT 0,
			data longtext NOT NULL,
			created_at {$zero},
			PRIMARY KEY  (id),
			KEY user_created (user_id,id)
		) {$charset};";
		$failed = false;
		foreach ( $statements as $statement ) {
			dbDelta( $statement );
			if ( $wpdb->last_error ) $failed = true;
		}

		foreach ( Uptab_Nav_Store_Context::TABLES as $name ) {
			$table = Uptab_Nav_Store::table( $name );
			$columns = $wpdb->get_col( "SHOW COLUMNS FROM {$table}" );
			if ( $wpdb->last_error || ! $columns ) $failed = true;
			if ( 'userlib' === $name && array_diff( array( 'category_id', 'url_key', 'sort_order' ), (array) $columns ) ) $failed = true;
		}
		if ( $failed ) return false;
		$lib = Uptab_Nav_Store::table( 'userlib' );
		$old = $wpdb->get_results( "SELECT id,url FROM {$lib} WHERE url_key = ''", ARRAY_A );
		if ( $wpdb->last_error ) return false;
		foreach ( (array) $old as $row ) {
			if ( false === $wpdb->update( $lib, array( 'url_key' => Uptab_Nav_Userlib::url_key( $row['url'] ) ), array( 'id' => $row['id'] ) ) ) return false;
		}
		self::seed_hot_sources();

		update_option( 'uptab_nav_db_version', self::DB_VERSION );
	}

	/**
	 * 热榜来源的初始数据。
	 *
	 * 只在第一次建表时灌一次，之后管理员怎么增删改都随他 ——
	 * 用 option 记一笔，免得他删掉某一条、下次升级又自己冒回来。
	 *
	 * slug 是刻意沿用原来写死在 hot.php 里的那几个（weibo/zhihu/baidu/douyin/bili），
	 * 这样已经摆好的老磁贴里的 config.source 不用改也照样找得到源。
	 */
	private static function seed_hot_sources() {
		if ( get_option( 'uptab_nav_hot_seeded', false ) ) {
			return;
		}

		global $wpdb;

		$table = Uptab_Nav_Store::table( 'hot_sources' );

		if ( '' === $table ) {
			return;
		}

		$now  = current_time( 'mysql' );
		$rows = array(
			array( 'weibo', '微博热搜', "https://60s.viki.moe/v2/weibo\nhttps://api.vvhan.com/api/hotlist/wbHot", 'auto', '' ),
			array( 'zhihu', '知乎热榜', "https://60s.viki.moe/v2/zhihu\nhttps://api.vvhan.com/api/hotlist/zhihuHot", 'auto', '' ),
			array( 'baidu', '百度热搜', "https://60s.viki.moe/v2/baidu/hot\nhttps://api.vvhan.com/api/hotlist/baiduRD", 'auto', '' ),
			array( 'douyin', '抖音热点', "https://60s.viki.moe/v2/douyin\nhttps://api.vvhan.com/api/hotlist/douyinHot", 'auto', '' ),
			array( 'bili', 'B 站热门', "https://60s.viki.moe/v2/bili\nhttps://api.vvhan.com/api/hotlist/biliHot", 'auto', '' ),
			array( '36kr', '36氪快讯', 'http://news.1du.fun/api/s?id=36kr', 'json', '自建接口' ),
			array( 'ithome', 'IT之家热榜', 'http://hot.1du.fun/ithome', 'json', '自建接口' ),
			array( 'appinn', '小众软件', 'https://plink.anyfeeder.com/appinn', 'rss', 'RSS 订阅源，内容是最新文章而不是热度排行' ),
		);

		$order = 0;

		foreach ( $rows as $row ) {
			list( $slug, $title, $url, $kind, $note ) = $row;

			$exists = $wpdb->get_var( $wpdb->prepare( "SELECT id FROM {$table} WHERE slug = %s", $slug ) );

			if ( $exists ) {
				$order++;
				continue;
			}

			$wpdb->insert(
				$table,
				array(
					'slug'       => $slug,
					'title'      => $title,
					'url'        => $url,
					'kind'       => $kind,
					'note'       => $note,
					'default_on' => 1,
					'sort_order' => $order,
					'enabled'    => 1,
					'created_at' => $now,
				),
				array( '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%d', '%s' )
			);

			$order++;
		}

		update_option( 'uptab_nav_hot_seeded', 1 );
	}
}
