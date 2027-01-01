<?php
/**
 * Plugin Name: uptab 书签导航
 * Plugin URI:  https://updh.cn
 * Description: 基于 OneNav 网址库的个人书签导航页。只读主题的 sites 文章与 favorites 分类，每个登录用户拥有独立的书签页、文件夹、Dock、小组件与笔记。
 * Version:     0.4.2
 * Author:      craved
 * Author URI:  https://updh.cn
 * Text Domain: uptab-nav
 * Requires at least: 6.0
 * Requires PHP: 7.4
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'UPTAB_NAV_VERSION', '0.4.2' );
define( 'UPTAB_NAV_FILE', __FILE__ );
define( 'UPTAB_NAV_DIR', plugin_dir_path( __FILE__ ) );
define( 'UPTAB_NAV_URL', plugin_dir_url( __FILE__ ) );

require_once UPTAB_NAV_DIR . 'includes/class-install.php';
require_once UPTAB_NAV_DIR . 'includes/class-builtin-wallpapers.php';
require_once UPTAB_NAV_DIR . 'includes/class-library.php';
require_once UPTAB_NAV_DIR . 'includes/class-library-bridge.php';
require_once UPTAB_NAV_DIR . 'includes/class-fetch.php';
// 稳定的数据门面负责载入各业务类及共享的归属、规范化与事务工具。
require_once UPTAB_NAV_DIR . 'includes/class-store.php';

// 组件的数据适配层。这个文件会把 includes/widgets/ 里各组件自己的 php 一并挂上。
require_once UPTAB_NAV_DIR . 'includes/widgets/index.php';

require_once UPTAB_NAV_DIR . 'includes/class-development-rest.php';
require_once UPTAB_NAV_DIR . 'includes/class-sync.php';
require_once UPTAB_NAV_DIR . 'includes/class-media.php';
require_once UPTAB_NAV_DIR . 'includes/class-full-backup.php';
require_once UPTAB_NAV_DIR . 'includes/class-search-services.php';
require_once UPTAB_NAV_DIR . 'includes/class-rest.php';
require_once UPTAB_NAV_DIR . 'includes/class-admin.php';
require_once UPTAB_NAV_DIR . 'includes/class-dock.php';
require_once UPTAB_NAV_DIR . 'includes/class-plugin.php';

register_activation_hook( __FILE__, array( 'Uptab_Nav_Install', 'activate' ) );
register_deactivation_hook( __FILE__, array( 'Uptab_Nav_Install', 'deactivate' ) );

Uptab_Nav_Plugin::instance();
