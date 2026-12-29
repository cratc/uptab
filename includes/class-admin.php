<?php
/**
 * 后台管理页。
 *
 * 两件事：壁纸图库、热榜接口。都是「管理员配好、前台只读」的东西。
 * 外观设置不在这里，那些全在前端。
 *
 * 这里也是插件里唯一碰 wp-admin 的地方，其余一律不建后台菜单。
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Uptab_Nav_Admin {

	const SLUG     = 'uptab-nav';
	const HOT_SLUG = 'uptab-nav-hot';

	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_post_uptab_wallpaper_add', array( __CLASS__, 'handle_add' ) );
		add_action( 'admin_post_uptab_hot_add', array( __CLASS__, 'handle_hot_add' ) );
		add_action( 'admin_post_uptab_hot_save', array( __CLASS__, 'handle_hot_save' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
	}

	public static function menu() {
		$wall = add_menu_page(
			'uptab 导航',
			'uptab 导航',
			'manage_options',
			self::SLUG,
			array( __CLASS__, 'render' ),
			'dashicons-images-alt2',
			58
		);

		// 第一个子菜单会顶掉顶层那一项的文字，所以自己再写一遍。
		add_submenu_page(
			self::SLUG,
			'壁纸图库',
			'壁纸图库',
			'manage_options',
			self::SLUG,
			array( __CLASS__, 'render' )
		);

		$hot = add_submenu_page(
			self::SLUG,
			'热榜接口',
			'热榜接口',
			'manage_options',
			self::HOT_SLUG,
			array( __CLASS__, 'render_hot' )
		);

		/*
		 * 写动作（启停 / 排序 / 删除）必须挂在 load-{$hook} 上，不能写在 render 回调里。
		 *
		 * wp-admin/admin.php 的顺序是：先 do_action( "load-{$page_hook}" )，
		 * 再 require admin-header.php（开始吐 HTML），最后才 do_action( $page_hook ) 调页面回调。
		 * 所以在回调里 wp_safe_redirect 已经晚了 —— 头都发出去了，重定向发不出去，
		 * 而 back() 后面紧跟 exit，页面就停在半截、内容区一片空白，看着像「点了没反应」。
		 *
		 * 壁纸图库原来就是写在回调里的，一并挪过来。
		 */
		if ( $wall ) {
			add_action( 'load-' . $wall, array( __CLASS__, 'maybe_action' ) );
		}

		if ( $hot ) {
			add_action( 'load-' . $hot, array( __CLASS__, 'maybe_hot_action' ) );
		}
	}

	/**
	 * 媒体库的弹窗脚本只在自家这一页加载。
	 *
	 * 选择器的脚本必须挂在 media-editor 之后输出。早先直接写在页面正文里，
	 * 那段脚本先于页脚的媒体库脚本执行，wp.media 还没定义，事件压根没绑上，
	 * 而且不抛错，看起来就是「点了一点反应都没有」。
	 */
	public static function assets( $hook ) {
		if ( 'toplevel_page_' . self::SLUG !== $hook ) {
			return;
		}

		wp_enqueue_media();
		wp_add_inline_script( 'media-editor', self::picker_js(), 'after' );
	}

	/**
	 * 媒体库选择器的脚本。挂在 media-editor 之后，DOM 也已就绪。
	 */
	private static function picker_js() {
		return <<<'JS'
( function () {
	var pick = document.getElementById( 'uptab-pick' );
	var box = document.getElementById( 'uptab-ids' );
	var thumbs = document.getElementById( 'uptab-thumbs' );
	var clear = document.getElementById( 'uptab-clear' );

	if ( ! pick || ! box || ! thumbs ) {
		return;
	}

	// 媒体库没加载出来就别装死，明说一句，省得以为点了没反应。
	if ( ! window.wp || ! wp.media ) {
		pick.addEventListener( 'click', function () {
			window.alert( '媒体库脚本没能加载，刷新页面再试一次。' );
		} );
		return;
	}

	var frame = null;

	function draw() {
		var ids = ( box.value || '' ).split( ',' ).filter( Boolean );
		thumbs.innerHTML = '';

		ids.forEach( function ( id ) {
			var att = wp.media.attachment( id );
			var data = ( att && att.get( 'sizes' ) ) || {};
			var url = ( data.thumbnail && data.thumbnail.url ) || ( att && att.get( 'url' ) ) || '';
			var img = document.createElement( 'img' );
			img.src = url;
			img.style.cssText = 'width:64px;height:64px;object-fit:cover;border-radius:6px';
			thumbs.appendChild( img );
		} );
	}

	pick.addEventListener( 'click', function ( event ) {
		event.preventDefault();

		if ( ! frame ) {
			frame = wp.media( {
				title: '选择壁纸',
				multiple: true,
				library: { type: 'image' }
			} );

			frame.on( 'select', function () {
				var selection = frame.state().get( 'selection' );
				var ids = ( box.value || '' ).split( ',' ).filter( Boolean );

				selection.each( function ( att ) {
					if ( ids.indexOf( String( att.id ) ) < 0 ) {
						ids.push( String( att.id ) );
					}
				} );

				box.value = ids.join( ',' );
				draw();
			} );
		}

		frame.open();
	} );

	if ( clear ) {
		clear.addEventListener( 'click', function () {
			box.value = '';
			draw();
		} );
	}
}() );
JS;
	}

	/**
	 * 添加。媒体库多选，或填一个外链地址。
	 */
	public static function handle_add() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( '权限不足' ) );
		}

		check_admin_referer( 'uptab_wallpaper_add' );

		global $wpdb;

		$table = Uptab_Nav_Store::table( 'wallpapers' );

		$ids_raw = isset( $_POST['attachment_ids'] ) ? sanitize_text_field( wp_unslash( $_POST['attachment_ids'] ) ) : '';
		$url     = isset( $_POST['url'] ) ? esc_url_raw( wp_unslash( $_POST['url'] ) ) : '';
		$title   = isset( $_POST['title'] ) ? sanitize_text_field( wp_unslash( $_POST['title'] ) ) : '';

		$ids = array_values( array_filter( array_map( 'intval', explode( ',', $ids_raw ) ) ) );

		$now   = current_time( 'mysql' );
		$max   = $wpdb->get_var( "SELECT MAX(sort_order) FROM {$table}" );
		$order = ( null === $max ) ? 0 : ( (int) $max + 1 );
		$added = 0;

		foreach ( $ids as $attachment_id ) {
			$wpdb->insert(
				$table,
				array(
					'attachment_id' => (int) $attachment_id,
					'title'         => '' !== $title ? $title : (string) get_the_title( $attachment_id ),
					'url'           => '',
					'source'        => 'custom',
					'sort_order'    => $order,
					'enabled'       => 1,
					'created_at'    => $now,
				),
				array( '%d', '%s', '%s', '%s', '%d', '%d', '%s' )
			);

			$order++;
			$added++;
		}

		if ( '' !== $url && ! $ids ) {
			$wpdb->insert(
				$table,
				array(
					'attachment_id' => 0,
					'title'         => '' !== $title ? $title : '外部壁纸',
					'url'           => $url,
					'source'        => 'custom',
					'sort_order'    => $order,
					'enabled'       => 1,
					'created_at'    => $now,
				),
				array( '%d', '%s', '%s', '%s', '%d', '%d', '%s' )
			);

			$added++;
		}

		self::back( $added ? sprintf( '已添加 %d 张壁纸', $added ) : '没有可添加的图片' );
	}

	/**
	 * 页面。写动作先做完再出页面，出完即跳转，避免刷新重复提交。
	 */
	public static function render() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( '权限不足' ) );
		}

		// 写动作由 load-{$hook} 上的 maybe_action() 在输出之前处理完了，这里只管画。
		global $wpdb;

		$table  = Uptab_Nav_Store::table( 'wallpapers' );
		$rows   = $wpdb->get_results( "SELECT * FROM {$table} ORDER BY sort_order ASC, id ASC", ARRAY_A );
		$notice = isset( $_GET['uptab_msg'] ) ? sanitize_text_field( wp_unslash( $_GET['uptab_msg'] ) ) : '';
		$count  = 0;
		?>
		<div class="wrap">
			<h1>uptab 导航 · 壁纸图库</h1>

			<?php if ( '' !== $notice ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( $notice ); ?></p></div>
			<?php endif; ?>

			<p>这里放进去的壁纸，前端的「壁纸」页会读到（只读启用的那些）。停用的不删，随时能再打开。</p>

			<h2>添加壁纸</h2>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="uptab_wallpaper_add">
				<?php wp_nonce_field( 'uptab_wallpaper_add' ); ?>

				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="uptab-ids">从媒体库选</label></th>
						<td>
							<input type="hidden" id="uptab-ids" name="attachment_ids" value="">
							<button type="button" class="button" id="uptab-pick">选择图片</button>
							<button type="button" class="button-link" id="uptab-clear" style="margin-left:8px">清空已选</button>
							<div id="uptab-thumbs" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"></div>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="uptab-url">或填图片地址</label></th>
						<td>
							<input type="url" class="regular-text" id="uptab-url" name="url" placeholder="https://…/wallpaper.jpg">
							<p class="description">填了地址、且没有选媒体库图片时，按外链壁纸收下。</p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="uptab-title">名称</label></th>
						<td>
							<input type="text" class="regular-text" id="uptab-title" name="title" placeholder="留空取图片标题">
						</td>
					</tr>
				</table>

				<p><button type="submit" class="button button-primary">加进图库</button></p>
			</form>

			<h2>图库（<?php echo (int) count( (array) $rows ); ?> 张）</h2>

			<table class="wp-list-table widefat fixed striped">
				<thead>
					<tr>
						<th style="width:110px">预览</th>
						<th>名称</th>
						<th style="width:120px">来源</th>
						<th style="width:90px">状态</th>
						<th style="width:220px">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( ! $rows ) : ?>
						<tr><td colspan="5">图库还是空的。</td></tr>
					<?php endif; ?>

					<?php foreach ( (array) $rows as $index => $row ) : ?>
						<?php
						$id        = (int) $row['id'];
						$enabled   = (int) $row['enabled'] > 0;
						$image     = (string) $row['url'];
						if ( '' === $image && (int) $row['attachment_id'] > 0 ) {
							$image = (string) wp_get_attachment_image_url( (int) $row['attachment_id'], 'medium' );
						}
						?>
						<tr>
							<td>
								<?php if ( '' !== $image ) : ?>
									<img src="<?php echo esc_url( $image ); ?>" alt="" style="width:92px;height:auto;border-radius:6px">
								<?php else : ?>
									<span style="color:#999">地址失效</span>
								<?php endif; ?>
							</td>
							<td><?php echo esc_html( (string) $row['title'] ); ?></td>
							<td><?php echo esc_html( 'custom' === $row['source'] ? '自定义' : (string) $row['source'] ); ?></td>
							<td><?php echo $enabled ? '启用' : '停用'; ?></td>
							<td>
								<a class="button button-small" href="<?php echo esc_url( self::action_url( 'toggle', $id ) ); ?>"><?php echo $enabled ? '停用' : '启用'; ?></a>
								<a class="button button-small" href="<?php echo esc_url( self::action_url( 'up', $id ) ); ?>" <?php echo 0 === $index ? 'style="visibility:hidden"' : ''; ?>>上移</a>
								<a class="button button-small" href="<?php echo esc_url( self::action_url( 'down', $id ) ); ?>" <?php echo ( (int) $index === count( (array) $rows ) - 1 ) ? 'style="visibility:hidden"' : ''; ?>>下移</a>
								<a class="button button-small" style="color:#b32d2e" href="<?php echo esc_url( self::action_url( 'delete', $id ) ); ?>" onclick="return confirm('确定删除这张壁纸？')">删除</a>
							</td>
						</tr>
					<?php endforeach; ?>
				</tbody>
			</table>
		</div>

		<?php
	}

	/**
	 * 启停 / 删除 / 排序。
	 *
	 * public 是必须的：它挂在 load-{$hook} 上当回调，WP 是从类外面调的，
	 * private 会直接报「调用不可访问的方法」。
	 */
	public static function maybe_action() {
		$action = isset( $_GET['uptab_action'] ) ? sanitize_key( wp_unslash( $_GET['uptab_action'] ) ) : '';

		if ( '' === $action ) {
			return;
		}

		$id = isset( $_GET['id'] ) ? (int) $_GET['id'] : 0;
		check_admin_referer( 'uptab_wallpaper_' . $action . '_' . $id );

		global $wpdb;

		$table = Uptab_Nav_Store::table( 'wallpapers' );

		if ( 'toggle' === $action && $id > 0 ) {
			$current = (int) $wpdb->get_var( $wpdb->prepare( "SELECT enabled FROM {$table} WHERE id = %d", $id ) );

			$wpdb->update(
				$table,
				array( 'enabled' => $current ? 0 : 1 ),
				array( 'id' => $id ),
				array( '%d' ),
				array( '%d' )
			);

			self::back( $current ? '已停用' : '已启用' );
		}

		if ( 'delete' === $action && $id > 0 ) {
			$wpdb->delete( $table, array( 'id' => $id ), array( '%d' ) );
			self::back( '已删除' );
		}

		if ( ( 'up' === $action || 'down' === $action ) && $id > 0 ) {
			self::reorder( $id, 'down' === $action ? 1 : -1 );
			self::back( '已调整顺序' );
		}
	}

	private static function reorder( $id, $step, $table = '' ) {
		global $wpdb;

		if ( '' === $table ) {
			$table = Uptab_Nav_Store::table( 'wallpapers' );
		}

		$ids = array_map( 'intval', (array) $wpdb->get_col( "SELECT id FROM {$table} ORDER BY sort_order ASC, id ASC" ) );
		$at  = array_search( (int) $id, $ids, true );

		if ( false === $at ) {
			return;
		}

		$to = $at + (int) $step;

		if ( $to < 0 || $to >= count( $ids ) ) {
			return;
		}

		$swap        = $ids[ $at ];
		$ids[ $at ]  = $ids[ $to ];
		$ids[ $to ]  = $swap;

		foreach ( $ids as $index => $one ) {
			$wpdb->update( $table, array( 'sort_order' => $index ), array( 'id' => $one ), array( '%d' ), array( '%d' ) );
		}
	}

	private static function action_url( $action, $id ) {
		return wp_nonce_url(
			add_query_arg(
				array(
					'page'         => self::SLUG,
					'uptab_action' => $action,
					'id'           => (int) $id,
				),
				admin_url( 'admin.php' )
			),
			'uptab_wallpaper_' . $action . '_' . (int) $id
		);
	}

	private static function back( $message ) {
		wp_safe_redirect(
			add_query_arg(
				array(
					'page'      => self::SLUG,
					'uptab_msg' => rawurlencode( $message ),
				),
				admin_url( 'admin.php' )
			)
		);

		exit;
	}

	/* ==================== 热榜接口 ==================== */

	/**
	 * 前台「热榜」磁贴能选到哪些源，全看这张表。
	 *
	 * 两个开关别混：`enabled` 是管理员级总开关（关掉谁都用不了），
	 * `default_on` 只管「默认显不显示」—— 关掉它，用户仍能在设置里自己打开。
	 */
	public static function render_hot() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( '权限不足' ) );
		}

		// 写动作由 load-{$hook} 上的 maybe_hot_action() 在输出之前处理完了，这里只管画。
		global $wpdb;

		$table   = Uptab_Nav_Store::table( 'hot_sources' );
		$rows    = $wpdb->get_results( "SELECT * FROM {$table} ORDER BY sort_order ASC, id ASC", ARRAY_A );
		$notice  = isset( $_GET['uptab_msg'] ) ? sanitize_text_field( wp_unslash( $_GET['uptab_msg'] ) ) : '';
		$editing = self::hot_editing_row( $rows );
		?>
		<div class="wrap">
			<h1>uptab 导航 · 热榜接口</h1>

			<?php if ( '' !== $notice ) : ?>
				<div class="notice notice-success is-dismissible"><p><?php echo esc_html( $notice ); ?></p></div>
			<?php endif; ?>

			<p>
				这里配好的来源，前端的「热榜」组件顶部会做成 tab 切换。
				<strong>停用</strong>是彻底拿掉；<strong>默认显示</strong>关掉后，用户默认看不到，但仍能在「设置 → 热榜来源」里自己打开。
			</p>

			<h2><?php echo $editing ? '编辑来源' : '添加来源'; ?></h2>

			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="<?php echo $editing ? 'uptab_hot_save' : 'uptab_hot_add'; ?>">
				<?php if ( $editing ) : ?>
					<input type="hidden" name="id" value="<?php echo (int) $editing['id']; ?>">
				<?php endif; ?>
				<?php wp_nonce_field( $editing ? 'uptab_hot_save' : 'uptab_hot_add' ); ?>

				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="uptab-hot-title">名称</label></th>
						<td>
							<input type="text" class="regular-text" id="uptab-hot-title" name="title" required
								value="<?php echo esc_attr( $editing ? (string) $editing['title'] : '' ); ?>"
								placeholder="会显示在 tab 上，比如「IT之家热榜」">
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="uptab-hot-slug">标识</label></th>
						<td>
							<input type="text" class="regular-text" id="uptab-hot-slug" name="slug"
								value="<?php echo esc_attr( $editing ? (string) $editing['slug'] : '' ); ?>"
								placeholder="留空自动生成">
							<p class="description">只允许小写字母、数字、连字符、下划线。前端拿它当键，建好之后别乱改（改了这个来源在磁贴上就算换了个人）。</p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="uptab-hot-url">接口地址</label></th>
						<td>
							<textarea class="large-text code" id="uptab-hot-url" name="url" rows="3" required
								placeholder="https://example.com/api/hot"><?php echo esc_textarea( $editing ? (string) $editing['url'] : '' ); ?></textarea>
							<p class="description">一行一个。填多个时按顺序试，前一个拉不到就自动换下一个（主源挂了不用你手动切）。</p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="uptab-hot-kind">解析方式</label></th>
						<td>
							<select id="uptab-hot-kind" name="kind">
								<?php foreach ( self::hot_kinds() as $value => $label ) : ?>
									<option value="<?php echo esc_attr( $value ); ?>" <?php selected( $editing ? (string) $editing['kind'] : 'auto', $value ); ?>>
										<?php echo esc_html( $label ); ?>
									</option>
								<?php endforeach; ?>
							</select>
							<p class="description">
								「RSS / Atom」会认死只按 XML 解 —— 订阅源千万别选自动，否则会把正文里的链接当成条目。
							</p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="uptab-hot-note">备注</label></th>
						<td>
							<input type="text" class="regular-text" id="uptab-hot-note" name="note"
								value="<?php echo esc_attr( $editing ? (string) $editing['note'] : '' ); ?>"
								placeholder="只在后台看，比如「跟 vvhan 那个做备用」">
						</td>
					</tr>
				</table>

				<p>
					<button type="submit" class="button button-primary"><?php echo $editing ? '保存' : '加进列表'; ?></button>
					<?php if ( $editing ) : ?>
						<a class="button" href="<?php echo esc_url( self::hot_page_url() ); ?>">取消</a>
					<?php endif; ?>
				</p>
			</form>

			<h2>来源（<?php echo (int) count( (array) $rows ); ?> 个）</h2>

			<table class="wp-list-table widefat fixed striped">
				<thead>
					<tr>
						<th style="width:110px">标识</th>
						<th style="width:140px">名称</th>
						<th>接口地址</th>
						<th style="width:90px">解析</th>
						<th style="width:80px">默认显示</th>
						<th style="width:70px">状态</th>
						<th style="width:300px">操作</th>
					</tr>
				</thead>
				<tbody>
					<?php if ( ! $rows ) : ?>
						<tr><td colspan="7">还没有任何来源。上面加一个吧。</td></tr>
					<?php endif; ?>

					<?php foreach ( (array) $rows as $index => $row ) : ?>
						<?php
						$id      = (int) $row['id'];
						$kind    = (string) $row['kind'];
						$kinds   = self::hot_kinds();
						$enabled = (int) $row['enabled'] > 0;
						$default = (int) $row['default_on'] > 0;
						?>
						<tr>
							<td><code><?php echo esc_html( (string) $row['slug'] ); ?></code></td>
							<td><?php echo esc_html( (string) $row['title'] ); ?></td>
							<td>
								<code style="word-break:break-all"><?php echo esc_html( str_replace( "\n", ' ｜ ', trim( (string) $row['url'] ) ) ); ?></code>
								<?php if ( '' !== (string) $row['note'] ) : ?>
									<br><span style="color:#777"><?php echo esc_html( (string) $row['note'] ); ?></span>
								<?php endif; ?>
							</td>
							<td><?php echo esc_html( isset( $kinds[ $kind ] ) ? $kinds[ $kind ] : $kind ); ?></td>
							<td><?php echo $default ? '是' : '<span style="color:#999">否</span>'; ?></td>
							<td><?php echo $enabled ? '启用' : '<span style="color:#b32d2e">停用</span>'; ?></td>
							<td>
								<a class="button button-small" href="<?php echo esc_url( self::hot_action_url( 'edit', $id ) ); ?>">编辑</a>
								<a class="button button-small" href="<?php echo esc_url( self::hot_action_url( 'toggle', $id ) ); ?>"><?php echo $enabled ? '停用' : '启用'; ?></a>
								<a class="button button-small" href="<?php echo esc_url( self::hot_action_url( 'default', $id ) ); ?>"><?php echo $default ? '取消默认' : '设为默认'; ?></a>
								<a class="button button-small" href="<?php echo esc_url( self::hot_action_url( 'up', $id ) ); ?>" <?php echo 0 === $index ? 'style="visibility:hidden"' : ''; ?>>上移</a>
								<a class="button button-small" href="<?php echo esc_url( self::hot_action_url( 'down', $id ) ); ?>" <?php echo ( (int) $index === count( (array) $rows ) - 1 ) ? 'style="visibility:hidden"' : ''; ?>>下移</a>
								<a class="button button-small" style="color:#b32d2e" href="<?php echo esc_url( self::hot_action_url( 'delete', $id ) ); ?>" onclick="return confirm('确定删除这个来源？用到它的热榜磁贴会退回显示列表里的第一个。')">删除</a>
							</td>
						</tr>
					<?php endforeach; ?>
				</tbody>
			</table>
		</div>
		<?php
	}

	private static function hot_kinds() {
		return array(
			'auto' => '自动嗅探',
			'json' => 'JSON',
			'rss'  => 'RSS / Atom',
		);
	}

	/**
	 * 正在编辑哪一行。只有点了「编辑」链接才带上，取不到就是纯新增。
	 */
	private static function hot_editing_row( $rows ) {
		$action = isset( $_GET['uptab_action'] ) ? sanitize_key( wp_unslash( $_GET['uptab_action'] ) ) : '';

		if ( 'edit' !== $action ) {
			return null;
		}

		$id = isset( $_GET['id'] ) ? (int) $_GET['id'] : 0;

		foreach ( (array) $rows as $row ) {
			if ( (int) $row['id'] === $id ) {
				return $row;
			}
		}

		return null;
	}

	/**
	 * 启停 / 默认显示 / 排序 / 删除。同样挂在 load-{$hook} 上，所以是 public。
	 */
	public static function maybe_hot_action() {
		$action = isset( $_GET['uptab_action'] ) ? sanitize_key( wp_unslash( $_GET['uptab_action'] ) ) : '';

		// edit 只是把表单填成编辑态，不写库，交给上面渲染。
		if ( '' === $action || 'edit' === $action ) {
			return;
		}

		$id = isset( $_GET['id'] ) ? (int) $_GET['id'] : 0;
		check_admin_referer( 'uptab_hot_' . $action . '_' . $id );

		global $wpdb;

		$table = Uptab_Nav_Store::table( 'hot_sources' );

		if ( 'toggle' === $action && $id > 0 ) {
			$current = (int) $wpdb->get_var( $wpdb->prepare( "SELECT enabled FROM {$table} WHERE id = %d", $id ) );

			$wpdb->update( $table, array( 'enabled' => $current ? 0 : 1 ), array( 'id' => $id ), array( '%d' ), array( '%d' ) );

			self::back_hot( $current ? '已停用' : '已启用' );
		}

		if ( 'default' === $action && $id > 0 ) {
			$current = (int) $wpdb->get_var( $wpdb->prepare( "SELECT default_on FROM {$table} WHERE id = %d", $id ) );

			$wpdb->update( $table, array( 'default_on' => $current ? 0 : 1 ), array( 'id' => $id ), array( '%d' ), array( '%d' ) );

			self::back_hot( $current ? '已取消默认显示' : '已设为默认显示' );
		}

		if ( 'delete' === $action && $id > 0 ) {
			$wpdb->delete( $table, array( 'id' => $id ), array( '%d' ) );
			self::back_hot( '已删除' );
		}

		if ( ( 'up' === $action || 'down' === $action ) && $id > 0 ) {
			self::reorder( $id, 'down' === $action ? 1 : -1, $table );
			self::back_hot( '已调整顺序' );
		}
	}

	/**
	 * 新增。标识留空时自动生成 —— 中文标题 sanitize 完是空的，所以再兜一层。
	 */
	public static function handle_hot_add() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( '权限不足' ) );
		}

		check_admin_referer( 'uptab_hot_add' );

		$input = self::hot_input();

		if ( is_wp_error( $input ) ) {
			self::back_hot( $input->get_error_message() );
		}

		$input['sort_order'] = self::next_sort_order( Uptab_Nav_Store::table( 'hot_sources' ) );
		$input['created_at'] = current_time( 'mysql' );

		global $wpdb;

		$ok = $wpdb->insert(
			Uptab_Nav_Store::table( 'hot_sources' ),
			$input,
			array( '%s', '%s', '%s', '%s', '%s', '%d', '%s' )
		);

		self::back_hot( $ok ? '已添加「' . $input['title'] . '」' : '没能写进数据库' );
	}

	/**
	 * 保存编辑。标识别撞车。
	 */
	public static function handle_hot_save() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html( '权限不足' ) );
		}

		check_admin_referer( 'uptab_hot_save' );

		$id = isset( $_POST['id'] ) ? (int) $_POST['id'] : 0;

		if ( $id <= 0 ) {
			wp_die( esc_html( '缺少要保存的条目' ) );
		}

		$input = self::hot_input( $id );

		if ( is_wp_error( $input ) ) {
			self::back_hot( $input->get_error_message() );
		}

		global $wpdb;

		$wpdb->update(
			Uptab_Nav_Store::table( 'hot_sources' ),
			$input,
			array( 'id' => $id ),
			array( '%s', '%s', '%s', '%s', '%s' ),
			array( '%d' )
		);

		self::back_hot( '已保存' );
	}

	/**
	 * 表单 → 入库数组。$self_id 是编辑时排除自己，避免跟自己撞唯一键。
	 */
	private static function hot_input( $self_id = 0 ) {
		global $wpdb;

		$title = isset( $_POST['title'] ) ? sanitize_text_field( wp_unslash( $_POST['title'] ) ) : '';
		$slug  = isset( $_POST['slug'] ) ? Uptab_Nav_Store::clean_slug( wp_unslash( $_POST['slug'] ) ) : '';
		$url   = isset( $_POST['url'] ) ? sanitize_textarea_field( wp_unslash( $_POST['url'] ) ) : '';
		$kind  = isset( $_POST['kind'] ) ? sanitize_key( wp_unslash( $_POST['kind'] ) ) : 'auto';
		$note  = isset( $_POST['note'] ) ? sanitize_text_field( wp_unslash( $_POST['note'] ) ) : '';

		if ( '' === $title ) {
			return new WP_Error( 'uptab_hot_no_title', '名称不能为空' );
		}

		$lines = array_filter( array_map( 'trim', preg_split( '/[\r\n]+/', $url ) ) );

		if ( ! $lines ) {
			return new WP_Error( 'uptab_hot_no_url', '接口地址不能为空' );
		}

		// 地址必须在白名单协议里，且不是内网 —— 和前台取数用的是同一把尺子。
		foreach ( $lines as $line ) {
			$safe = Uptab_Nav_Fetch::safe_url( $line );

			if ( is_wp_error( $safe ) ) {
				return new WP_Error( 'uptab_hot_bad_url', '这个地址不能用：' . $line . '（' . $safe->get_error_message() . '）' );
			}
		}

		if ( ! array_key_exists( $kind, self::hot_kinds() ) ) {
			$kind = 'auto';
		}

		if ( '' === $slug ) {
			$slug = Uptab_Nav_Store::clean_slug( sanitize_title( $title ) );
		}

		if ( '' === $slug ) {
			$slug = 'src' . substr( md5( $title . microtime( true ) ), 0, 6 );
		}

		$table = Uptab_Nav_Store::table( 'hot_sources' );
		$base  = $slug;
		$n     = 2;

		while ( true ) {
			$clash = $wpdb->get_var(
				$wpdb->prepare( "SELECT id FROM {$table} WHERE slug = %s AND id <> %d", $slug, (int) $self_id )
			);

			if ( ! $clash ) {
				break;
			}

			$slug = $base . '-' . $n;
			$n++;
		}

		return array(
			'slug'  => $slug,
			'title' => $title,
			'url'   => implode( "\n", $lines ),
			'kind'  => $kind,
			'note'  => $note,
		);
	}

	private static function next_sort_order( $table ) {
		global $wpdb;

		$max = $wpdb->get_var( "SELECT MAX(sort_order) FROM {$table}" );

		return ( null === $max ) ? 0 : ( (int) $max + 1 );
	}

	private static function hot_action_url( $action, $id ) {
		return wp_nonce_url(
			add_query_arg(
				array(
					'page'         => self::HOT_SLUG,
					'uptab_action' => $action,
					'id'           => (int) $id,
				),
				admin_url( 'admin.php' )
			),
			'uptab_hot_' . $action . '_' . (int) $id
		);
	}

	private static function hot_page_url() {
		return add_query_arg( array( 'page' => self::HOT_SLUG ), admin_url( 'admin.php' ) );
	}

	private static function back_hot( $message ) {
		wp_safe_redirect(
			add_query_arg(
				array(
					'page'      => self::HOT_SLUG,
					'uptab_msg' => rawurlencode( $message ),
				),
				admin_url( 'admin.php' )
			)
		);

		exit;
	}
}
