# 测试与第一轮验证

验证日期：2026-10-30。阶段 1 完成 T01–T07，阶段 2 完成 T08–T10，阶段 3 完成 T11–T12，阶段 4 完成 T13–T14。模块边界见 [store-modules.md](store-modules.md)。下表为阶段 4 最终复核结果；历史迁移记录保留在后文。

## 第一轮当前结果

0.2.0：前端19文件132项测试、主及最低组合后端117项测试594断言通过，PHP7.4语法40文件通过，生产构建和两份manifest校验通过。浏览器实测与范围见 [round1-acceptance.md](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-acceptance.md)。以下保留修改前阶段1–4历史结果。

## 原阶段 4 历史结果

| 检查 | 结果 |
| --- | --- |
| 前端业务回归 | 11 个文件，109 项测试通过 |
| WordPress / PHPUnit 集成测试 | 102 项测试、502 个断言通过 |
| 测试隔离复核 | 随机顺序（seed=301026）同样通过 102 项、502 个断言 |
| 浏览器回归 | 6 项基线检查、8 个会话来源场景、9 项故障检查，以及阶段 4 新增的 28 项验收全部通过 |
| 最低版本集成测试 | WordPress 6.0.0 / PHP 7.4.33：102 项测试、502 个断言通过 |
| PHP 语法 | 插件、模板和测试共 28 个 PHP 文件在 PHP 8.3.36 与 7.4.33 均通过 |
| 模块与调用兼容 | 阶段 3 已核对前端 119 个导出、后端 38 个公开签名和无循环依赖；阶段 4 未改生产源代码 |
| 生产构建 | `assets/dist` 已更新，两份 manifest 一致，6 个引用资源完整 |
| 依赖审计 | 阶段 4 重新执行 `npm audit` / `composer audit`，均无已知漏洞报告，依赖与锁定文件未变 |

实际版本：WordPress 7.1.3、PHP 8.3.36、MySQL 5.7.44（InnoDB）、Node 22.13.1、Vue 3.5.43、Vite 8.3.4、Vitest 5.0.5、jsdom 27.4.0、Playwright 1.64.1、Chromium 156.0.8078.4、PHPUnit 9.6.38、Composer 2.11.0。

阶段 3、4 均在 **WordPress 6.0.0 / PHP 7.4.33** 实际运行完整后端集成套件，验证插件加载、建表、权限、持久化与事务回滚；浏览器回归使用上表的 WordPress 7.1.3 / PHP 8.3.36，尚未在最低版本组合重跑完整浏览器流程。Composer 使用 `config.platform.php = 7.4.0` 约束开发依赖。生产站点不需要 Node、Composer 或这些测试依赖。

阶段 1 原始记录保留在 [phase1-browser-results.json](phase1-browser-results.json)。阶段 2 重跑记录见 [phase2-browser-regression.json](phase2-browser-regression.json)，新增故障场景见 [phase2-browser-results.json](phase2-browser-results.json)。报告只保存来源、是否实际发送 cookie、状态码、缓存/CORS 响应头及断言结果，不保存 cookie、密码或 nonce。

阶段 3 生产构建重跑同样的基线和故障流程，记录在 [phase3-browser-regression.json](phase3-browser-regression.json) 与 [phase3-browser-results.json](phase3-browser-results.json)。前端每个业务模块迁移后均通过当时的 100 项回归及构建；后端每个模块迁移后均通过 102 项、502 个断言。额外核对原有后端 86 个方法正文，变化仅为跨类调用目标。

阶段 4 的最终生产构建记录：

- [基线与来源隔离](phase4-browser-regression.json)：6 项检查、8 个来源场景。
- [故障回归](phase4-browser-faults.json)：9 项保存、导入、响应丢失与会话失效检查。
- [双模式最终验收](phase4-browser-results.json)：28 项检查，包含真实运行版本、漂亮链接和查询式地址结果。

阶段 4 修改仅涉及文档、测试夹具、浏览器验收脚本及构建校验入口。重建后的生产资源与阶段 3 字节一致，没有新增数据库迁移或运行依赖。

## 壁纸首屏修复

2026-10-30 的后续修改让模板在 head 提前恢复当前壁纸，首屏提示和 Vue 桌面共用挂载点之外的背景层。外链图片提前加载，本地图片按当前 ID 从现有 IndexedDB 单独读取；提亮、亮度和模糊沿用同一组参数。图片初次加载前使用主题底色，未配置图片或初次读取失败时才显示默认渐变。

本次验证：

- 前端 12 个文件、119 项测试通过，包含新增的 10 项首屏、加载失败、连续换图与 object URL 释放回归。
- 生产构建浏览器 15 项检查通过：游客外链、IndexedDB 本地图片、登录用户分别覆盖应用脚本阻塞、bootstrap 阻塞、桌面就绪和恢复默认后刷新；另验证本地图片丢失、外链失效及无未捕获错误。
- 模板在 PHP 8.3.36 和 7.4.33 下均通过语法检查。浏览器使用 WordPress 7.1.3 / PHP 8.3.36 / Chromium 156.0.8078.4。
- 生产构建已更新，两份 manifest 一致，6 个引用资源及 `dock.css`、`wallpaper.css`、`wallpaper.js` 均完整。

[浏览器记录](wallpaper-first-paint-browser-results.json) 保存每种来源的首屏状态及图片/滤镜，状态序列均为 `pending → custom`，加载中不经过默认渐变。截图：[游客](wallpaper-first-paint-guest.png)、[本地图片](wallpaper-first-paint-local.png)、[登录用户](wallpaper-first-paint-account.png)。报告不包含密码、cookie 或 nonce。

按后文步骤启动隔离站点并准备 fixture 后，可在 `frontend` 目录构建、同步测试副本并复跑：

```powershell
$env:UPTAB_TEST_SITE_URL = 'http://uptab.test:8898'
$env:UPTAB_TEST_FIXTURE_PATH = 'D:/webenv/tmp/uptab-nav-tests/browser-fixture.json'
npm.cmd test
npm.cmd run build
npm.cmd run verify:dist
Copy-Item -LiteralPath '..\uptab-nav.php','..\uninstall.php','..\includes','..\templates','..\assets' -Destination 'D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/src/wp-content/plugins/uptab-nav' -Recurse -Force
npm.cmd run test:browser:wallpaper
```

`assets/wallpaper.css` 包含默认渐变、图片滤镜层和加载提示的玻璃底，模板内联并合入构建 CSS。发布时必须带上两个 `assets/wallpaper.*` 文件。此次没有修改数据库结构或壁纸存储格式，也没有运行会重装测试库的 PHPUnit。

## 前端

在插件的 `frontend` 目录运行。当前依赖锁定文件已在 Node 22.13.1 下验证。

```powershell
Set-Location 'D:/webenv/www/wp-content/plugins/uptab-nav/frontend'
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd run verify:dist
npm.cmd audit
```

`npm test` 使用 jsdom，不访问真实账号。`npm run build` 生成 `assets/dist`，并同步 Vite 清单到 `assets/dist/manifest.json`，WordPress 直接使用该产物。`npm run verify:dist` 检查两份清单一致、主入口、全部引用文件及共享 Dock 样式存在且非空；缺失时以非零状态退出。发布只带运行文件和文档，打包示例见 [README](../README.md)。

主要用例：

- `session.test.js` / `session-ui.test.js`：旧 nonce、缓存游客 HTML、公开接口、两种 REST 地址、登录退出，以及探测后上传和抓取按钮更新。
- `undo.test.js`：未预加载笔记时的完整快照、正文/勾选/排序、文件夹子项、部分恢复、失败重试、响应丢失、立即刷新和撤销写入失败。
- `guest-import.test.js`：两页、文件夹、Dock、笔记的导入展示、刷新与再次导出。
- `delete-retry.test.js`：部分删除、删除响应丢失、先撤销 A 再重试 B，以及 A 的撤销响应丢失时继续处理 B。
- `settings-retry.test.js`：连续失败保留队列，成功后清除；重试进行中再次点击不会重复执行。
- `import-validation.test.js`：格式/版本/引用/配额校验、导入落盘失败、恢复快照归属、组件类型及重复笔记 ID；无效输入不改动原数据。
- `local-storage-failure.test.js`：设置、磁贴、页签、文件夹和笔记写入失败时回退内存；读取存储或解析 JSON 失败时保留原内容。
- `save-consistency.test.js`：连续设置保存、笔记草稿与过期响应、重复提交、未知创建、导入旧任务、身份失效和成功提示。
- `data-source-contract.test.js`：复用 `tests/fixtures/data-source-contract.json`，核对完整返回形状、规范化、空列表、文件夹、Dock、笔记、配额及导入导出往返。
- `store-modules.test.js`：实例设置/笔记/失败队列隔离、销毁实例后的定时器清理、文件夹换页与子项移出、Dock 复制、失败拖拽重试、合并/解散、自由布局槽位顺序和壁纸设置协作。

## PHP 集成测试与独立数据库

测试框架会重装测试 WordPress 并清理数据。必须使用独立的可丢弃数据库。本次使用单独的 MySQL 实例 `127.0.0.1:3309`，数据库为 `uptab_nav_test_phase1_c22b71d6`，表前缀为 `uptabtest_`；正式数据库 `upnav` 未用于测试。

首次配置：

1. 准备与待测 WordPress 版本匹配的 `wordpress-develop` 测试框架，保留 `tests/phpunit`，并让配置中的 `ABSPATH` 指向完整的 WordPress 核心源码。浏览器还需要完整的 `wp-admin`、`wp-includes` 和核心构建文件。
2. 创建独立测试库和只拥有该库权限的数据库账号。测试表须支持事务；本次插件表与用户表均使用 InnoDB。
3. 将框架的 `wp-tests-config-sample.php` 复制到网页根目录之外，填写下表内容。保留样例中的其他测试常量，并使用测试专用的随机认证 keys/salts。
4. 用 `composer install` 安装本插件开发依赖。无需把 `vendor` 或 `frontend/node_modules` 放到生产发布包中。

| 配置 | 本次路径或要求 |
| --- | --- |
| `ABSPATH` | `D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/src/` |
| `DB_NAME` | 必须匹配 `^uptab_nav_test_[a-z0-9_]+$` |
| `DB_HOST` | `127.0.0.1:3309` |
| `DB_USER` / `DB_PASSWORD` | 独立测试库账号，保存在外部配置中 |
| `$table_prefix` | 必须为 `uptabtest_` |
| `WP_TESTS_DOMAIN` | `uptab.test`，会话来源测试以此为基准 |
| 外部配置文件 | `D:/webenv/tmp/uptab-nav-tests/wp-tests-config.php` |

测试 bootstrap 在载入 WordPress 测试框架前校验库名和表前缀，不符合时拒绝运行。插件删除和恢复会独立提交事务，因此每个用例在 WordPress 回滚之后显式提交清理，避免前一次已提交的数据污染下一次测试。

阶段 2 的 `test-data-import.php` 在真实表上注入导入删除、插入、关联更新、读取及提交失败，验证原用户和其他用户数据不变，并验证非事务表在替换前被拒绝。`test-related-writes.php` 覆盖文件夹合并/换页/解散、页签删除/排序、笔记提交、自由布局和配额查询的中途故障。`test-save-consistency.php` 核对普通保存失败的 HTTP 结果及原值；`test-data-source-contract.php` 与游客端共用业务夹具，另外检查普通用户间的访问隔离。

本机执行命令如下；换机器时调整 PHP、Composer 和测试框架路径：

```powershell
Set-Location 'D:/webenv/www/wp-content/plugins/uptab-nav'
$env:WP_TESTS_DIR = 'D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/tests/phpunit'
$env:UPTAB_WP_TESTS_CONFIG = 'D:/webenv/tmp/uptab-nav-tests/wp-tests-config.php'
$uptabPhp = 'D:/webenv/php/8.3.36/php.exe'
$uptabComposer = 'D:/webenv/tmp/uptab-nav-tests/composer.phar'
& $uptabPhp $uptabComposer install --no-interaction
& $uptabPhp $uptabComposer run test:integration
```

已配置全局 Composer 的环境，测试入口为 `composer run test:integration`。可用以下命令复核测试顺序独立性：

```powershell
& $uptabPhp 'vendor/phpunit/phpunit/phpunit' -c 'tests/phpunit/phpunit.xml.dist' --order-by=random --random-order-seed=301026
```

阶段 3 的最低版本运行环境保存在 `D:/webenv/tmp/uptab-nav-tests/phase3-compat/`。PHP 7.4.33 来自 PHP 官方 Windows 存档，WordPress 测试源码来自 `WordPress/wordpress-develop` 的 `6.0.0` 标签；PHP 启用 mysqli、mbstring、openssl、curl、fileinfo。外部兼容配置只覆盖 `ABSPATH`，然后载入原独立数据库配置，使用相同的可丢弃数据库，必须与主版本测试顺序运行：

```powershell
$uptabCompat = 'D:/webenv/tmp/uptab-nav-tests/phase3-compat'
$env:WP_TESTS_DIR = "$uptabCompat/wordpress-develop-6.0.0/tests/phpunit"
$env:UPTAB_WP_TESTS_CONFIG = "$uptabCompat/wp-tests-config.php"
& "$uptabCompat/php-7.4.33/php.exe" 'vendor/phpunit/phpunit/phpunit' -c 'tests/phpunit/phpunit.xml.dist'
```

兼容测试结束后，将环境变量恢复为主版本路径，再运行主版本 PHPUnit 和浏览器数据准备，避免将不同 WordPress 版本同时连到此测试库。

## 浏览器回归

`npm run test:browser` 使用真实 WordPress 登录 cookie 和一次性 subscriber 账号。测试站点必须是独立副本，不能指向日常使用的站点。

本次可复用文件保留在 `D:/webenv/tmp/uptab-nav-tests/`，包括测试数据库目录、WordPress 副本、外部配置和 `router.php`。插件运行文件复制在测试站点的 `wp-content/plugins/uptab-nav`；每次代码变更先构建，再更新该副本。这里使用普通文件复制，不使用指回正式插件的目录链接。

构建后，在插件根目录复制运行文件（先按上文准备好测试 WordPress）：

```powershell
$uptabTestPlugin = 'D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/src/wp-content/plugins/uptab-nav'
New-Item -ItemType Directory -Force -Path $uptabTestPlugin | Out-Null
Copy-Item -LiteralPath 'uptab-nav.php', 'uninstall.php', 'includes', 'templates', 'assets' -Destination $uptabTestPlugin -Recurse -Force
```

复用本机环境时先启动独立 MySQL；此命令只启动已经初始化的测试目录：

```powershell
$uptabMysql = Start-Process -FilePath 'D:/webenv/mysql/5.7.44/bin/mysqld.exe' -WindowStyle Hidden -PassThru -ArgumentList @(
    '--no-defaults', '--basedir=D:/webenv/mysql/5.7.44',
    '--datadir=D:/webenv/tmp/uptab-nav-tests/mysql-data', '--port=3309',
    '--bind-address=127.0.0.1', '--log-syslog=0',
    '--log-error=D:/webenv/tmp/uptab-nav-tests/mysql-error.log',
    '--pid-file=D:/webenv/tmp/uptab-nav-tests/mysql.pid'
)
```

测试 WordPress 的 `wp-config.php` 载入上述外部配置后加载 `wp-settings.php`。测试站点通过专用 MU loader 加载插件；该 loader 在 `UPTAB_RUNNING_INTEGRATION_TESTS` 或 `WP_INSTALLING` 为真时跳过，以免 PHPUnit 重复加载插件。两种环境共用此可丢弃库时，**每次跑完 PHPUnit 都需要重新生成浏览器账号和页面**。

首次搭建可参考本机正在使用的最小文件（只写到测试副本）：

```php
<?php // 测试 WordPress 根目录的 wp-config.php
define( 'WP_DEBUG_DISPLAY', false );
define( 'WP_DEBUG_LOG', 'D:/webenv/tmp/uptab-nav-tests/browser-php.log' );
require 'D:/webenv/tmp/uptab-nav-tests/wp-tests-config.php';
require_once ABSPATH . 'wp-settings.php';
```

```php
<?php // 测试副本的 wp-content/mu-plugins/uptab-test-loader.php
if ( defined( 'UPTAB_RUNNING_INTEGRATION_TESTS' ) || ( defined( 'WP_INSTALLING' ) && WP_INSTALLING ) ) return;
wp_register_plugin_realpath( WP_PLUGIN_DIR . '/uptab-nav/uptab-nav.php' );
require_once WP_PLUGIN_DIR . '/uptab-nav/uptab-nav.php';
```

`router.php` 将 `/wp-json/...` 转入 WordPress `rest_route`，静态文件直接返回；站点根目录另有空白的 `/_uptab_probe.html`，供来源验证使用。在两个端口启动同一测试站点：

```php
<?php // D:/webenv/tmp/uptab-nav-tests/router.php；只用于监听回环地址的测试服务
$test_root = __DIR__ . '/wordpress-develop-7.1.3/src';
$request_path = rawurldecode( parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ) );
if ( '/' !== $request_path && is_file( $test_root . $request_path ) ) return false;
if ( 0 === strpos( $request_path, '/wp-json/' ) ) {
    $_GET['rest_route'] = substr( $request_path, strlen( '/wp-json' ) );
}
require $test_root . '/index.php';
```

```powershell
$uptabPhp = 'D:/webenv/php/8.3.36/php.exe'
$uptabTestSite = 'D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/src'
$uptabRouter = 'D:/webenv/tmp/uptab-nav-tests/router.php'
$uptabServer1 = Start-Process -FilePath $uptabPhp -WindowStyle Hidden -PassThru -ArgumentList @('-S', '127.0.0.1:8898', '-t', $uptabTestSite, $uptabRouter)
$uptabServer2 = Start-Process -FilePath $uptabPhp -WindowStyle Hidden -PassThru -ArgumentList @('-S', '127.0.0.1:8899', '-t', $uptabTestSite, $uptabRouter)
```

随后生成数据并运行浏览器测试。`prepare.php` 创建两个 subscriber 账号、独立的账号内容和导航页，并为测试站启用漂亮链接；它只接受测试库名与 `uptab.test` 地址。fixture 文件含一次性账号密码，必须保存在网页目录之外；测试报告不包含这些凭据。以下命令继续在插件根目录执行：

```powershell
$env:UPTAB_TEST_SITE_URL = 'http://uptab.test:8898'
$env:UPTAB_TEST_FIXTURE_PATH = 'D:/webenv/tmp/uptab-nav-tests/browser-fixture.json'
& $uptabPhp -r "require 'D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/src/wp-load.php'; require 'D:/webenv/www/wp-content/plugins/uptab-nav/tests/browser/prepare.php';"

Set-Location 'D:/webenv/www/wp-content/plugins/uptab-nav/frontend'
# 首次使用时安装浏览器；已有浏览器时可设置 UPTAB_TEST_BROWSER 为其绝对路径。
npx.cmd playwright install chromium

# 阶段 2 重跑基线时指定报告路径，保留阶段 1 历史报告。
$env:UPTAB_TEST_REPORT_PATH = 'D:/webenv/www/wp-content/plugins/uptab-nav/docs/phase2-browser-regression.json'
npm.cmd run test:browser
npm.cmd run test:browser:phase2
```

阶段 3 使用独立的报告路径保留历史结果；两个浏览器入口现在都支持 `UPTAB_TEST_REPORT_PATH`：

```powershell
$env:UPTAB_TEST_REPORT_PATH = 'D:/webenv/www/wp-content/plugins/uptab-nav/docs/phase3-browser-regression.json'
npm.cmd run test:browser
$env:UPTAB_TEST_REPORT_PATH = 'D:/webenv/www/wp-content/plugins/uptab-nav/docs/phase3-browser-results.json'
npm.cmd run test:browser:phase2
```

阶段 4 完整浏览器顺序（先执行上面的 `prepare.php`，三个入口共享一次性测试账号，必须顺序运行）：

```powershell
$env:UPTAB_TEST_REPORT_PATH = 'D:/webenv/www/wp-content/plugins/uptab-nav/docs/phase4-browser-regression.json'
npm.cmd run test:browser
$env:UPTAB_TEST_REPORT_PATH = 'D:/webenv/www/wp-content/plugins/uptab-nav/docs/phase4-browser-faults.json'
npm.cmd run test:browser:phase2
$env:UPTAB_TEST_REPORT_PATH = 'D:/webenv/www/wp-content/plugins/uptab-nav/docs/phase4-browser-results.json'
npm.cmd run test:browser:phase4
Remove-Item Env:UPTAB_TEST_REPORT_PATH
```

阶段 4 的 `phase4.mjs` 使用真实鼠标指针事件操作生产页面；分别强制漂亮链接和查询式 REST 地址，并检查实际请求全部采用指定形式。每种地址均覆盖游客和普通登录用户：页签增删改、书签创建编辑、同页排序、Dock 复制、拖拽合成文件夹、文件夹携子项换页、打开/解散、删除撤销及导出导入往返。每次业务核对前重新加载页面并导出，以确认数据已经持久保存。

断网用浏览器 `context.setOffline(true)` 模拟：游客笔记仍能在本地保存；登录用户保留未保存正文，关掉编辑窗口后在同步条点击重试，联网后保存并刷新核对。另用同一浏览器 A → B → A 登录切换检查数据隔离，使用有效 nonce 验证跨用户磁贴/页签/笔记读写删除拒绝以及 subscriber 无权读取管理员设置，最后退出恢复游客数据。基线中的缓存 HTML / 过期 nonce / 来源隔离与阶段 2 的会话失效、未知结果故障一起构成 T14 验收。

脚本通过 Chromium 的域名映射将 `uptab.test` 和 `*.uptab.test` 指向回环地址，不修改系统 hosts。来源场景覆盖匿名同源、登录同源、同站不同子域和同主机不同端口，分别检查 `/session` 与 `/session/<stamp>`；通过浏览器网络事件确认 cookie 确实发出，不依赖 SameSite 拦截来判定通过。

基线回归覆盖游客导入和再次导出、两种模式下笔记/已勾选待办的删除撤销及立即刷新、缓存游客 HTML 与过期 nonce、漂亮链接 404 后的查询式降级、退出后保留游客数据。阶段 2 另有 9 项浏览器故障检查：

- 两种模式的笔记保存失败、切换笔记/关闭窗口后的草稿保留，继续编辑后成功保存并立即刷新。
- 两种模式的非法导入，以及游客 `localStorage` 超配额时的覆盖导入回退。
- 登录模式延迟设置响应，确认最新输入落库且刷新后保留。
- 登录模式真实写入创建/导入后主动丢弃响应，确认不会重放未知创建或覆盖导入，刷新后核对实际保存结果。
- 清除真实登录 cookie 后保存笔记，确认草稿保留、身份失败停止普通重试。

浏览器故障注入仅作用于独立站点。`phase2.mjs` 的请求转发连接 `127.0.0.1` 并保留测试域名 Host，不依赖 Node 继承 Chromium 的域名映射。批量删除的部分成功、服务端 SQL 故障及事务回滚由前端/PHP 集成用例覆盖。

`phase2.mjs` 在两种模式测试开始前都显式导入测试夹具，因此可重复运行；它会改动一次性测试账号中的内容。重跑整个基线流程前重新执行 `prepare.php`。

结束后关闭本次启动的两个 PHP 进程与 3309 测试实例；本次交付时这些服务已关闭，可复用文件保留：

```powershell
Stop-Process -Id $uptabServer1.Id, $uptabServer2.Id
& 'D:/webenv/mysql/5.7.44/bin/mysqladmin.exe' --no-defaults --protocol=TCP --host=127.0.0.1 --port=3309 --user=root shutdown
```

上述管理命令适用于本次仅监听回环地址的测试实例；新建环境应使用其测试实例管理账号。

## PHP 语法检查

```powershell
Set-Location 'D:/webenv/www/wp-content/plugins/uptab-nav'
$pluginPhp = @(
    Get-Item -LiteralPath 'uptab-nav.php', 'uninstall.php'
    Get-ChildItem -LiteralPath 'includes', 'templates', 'tests' -Recurse -Filter '*.php'
)
foreach ($file in $pluginPhp) {
    & 'D:/webenv/php/8.3.36/php.exe' -l $file.FullName
    if ($LASTEXITCODE -ne 0) { throw "PHP syntax failed: $($file.FullName)" }
}
```

## 阶段边界与恢复快照

- 会话接口默认只信任 `home_url()` 和 `site_url()` 的精确协议、主机和端口；额外可信源可由 `uptab_nav_session_origins` 过滤器配置。
- 删除/撤销保存笔记正文、勾选和顺序；登录模式恢复时返回旧 ID 到新 ID 的映射，并在磁贴或笔记写入失败时回滚。游客的删除与撤销同步写入 localStorage，写入失败会回退内存。
- 撤销记录与失败队列保存在当前页面内存中。刷新前已完成的撤销会持久保存；未完成的撤销记录本身不会跨刷新保存。
- 登录恢复请求用稳定的 `request_id` 防止响应丢失后的重复创建。服务端仅存 ID 和摘要，每用户最多保留 20 条回执，有效期 24 小时；不承诺超过该边界的去重，也不重复存储笔记正文。
- 阶段 2 已完成覆盖导入与关联写入回滚、本地存储失败、连续设置/笔记保存、结果未知的创建/导入边界和核心数据源契约，详见 [data-source-contract.md](data-source-contract.md)。旧 MyISAM 表需管理员完成转换，插件不会静默转换；新建表指定 InnoDB。
- 草稿、失败队列和撤销记录都只在当前页面内存中保留。覆盖导入和相对页签移动不会通过旧队列自动重放；未知创建须先刷新核对，再由用户决定。未实现跨标签页/跨设备冲突合并或通用离线队列持久化。
- 浏览器验收覆盖 1440×1000 的 Chromium 桌面页面、紧凑布局指针拖拽，以及真实离线切换；自由布局另有业务测试。未覆盖所有屏幕尺寸、触摸拖拽、Firefox / Safari、OneNav 主题组合、多站点、外部缓存插件或最低支持版本的浏览器流程。来源测试使用本机 HTTP 与同站不同来源；不替代生产 HTTPS / CDN 配置验收。

修改前的可恢复源码快照（不含开发依赖）保存在：

`C:/Users/zhang/.codex/backups/uptab-nav/phase1-2026-10-30-235746230.zip`

阶段 1 快照包含 92 个文件；阶段 2 在开始修改前另行核验 113 个文件的 SHA256 清单：

`C:/Users/zhang/.codex/backups/uptab-nav/phase2-2026-10-30-010625742.zip`

同名 `.json` 保存阶段 2 校验清单。可复用的测试站点和数据库保留在外部临时目录，测试服务在交付前关闭。

阶段 3 在修改前核验 128 个文件的 SHA256 快照：

`C:/Users/zhang/.codex/backups/uptab-nav/phase3-2026-10-30-100854939.zip`

同名 `.json` 保存校验清单。阶段 3 的临时迁移检查和测试日志位于 `D:/webenv/tmp/uptab-nav-tests/phase3-tools/`，无需随插件发布。生产代码没有新增依赖或数据迁移。

工作目录目前没有 Git 仓库；快照用于核对和恢复本次修改前的内容。

阶段 4 在修改前核验 154 个文件的 SHA256 快照：

`C:/Users/zhang/.codex/backups/uptab-nav/phase4-2026-10-30-35ed3e0f.zip`

同名 `.json` 保存校验清单。临时服务记录位于 `D:/webenv/tmp/uptab-nav-tests/phase4-tools/`；测试服务交付前关闭，测试副本和可丢弃数据库保留供后续复用。

## 第一轮 0.2.0 回归

新增前端私有库、搜索、HTML导入、快照、迁移与触屏用例；新增后端升级、revision/回执、私有库、批量导入、快照、迁移用例。共享 `tests/fixtures/round1-contract.json` 由两端验证。执行原前端/主PHP/最低组合命令后更新测试副本并重新prepare。

```powershell
$env:UPTAB_TEST_SITE_URL = 'http://uptab.test:8898'
$env:UPTAB_TEST_FIXTURE_PATH = 'D:/webenv/tmp/uptab-nav-tests/browser-fixture.json'
Remove-Item Env:UPTAB_TEST_REPORT_PATH -ErrorAction SilentlyContinue
npm.cmd run test:browser:round1
```

此入口使用生产构建和真实cookie，强制两种REST形式、游客/账号，覆盖私有库独立投放、搜索、HTML合并、实际恢复、提交成功响应丢失、刷新查询回执、主动迁移、账号隔离与四种尺寸。触摸使用Chromium CDP模拟，不能当作手机真机结果。原phase1/phase2/phase4/wallpaper入口仍需顺序运行；报告另存round1前缀，保留旧验收历史。

`tests/browser/check-uninstall.php` 只接受CLI、独立uptab_nav_test_数据库和uptab.test端口，验证默认保留及明确清表。只能在可丢弃站点运行，在prepare之前执行；不可对正式库使用。实际结果见round1-acceptance.md。


## 第二轮 0.3.0 回归

完整前端套件：`npm.cmd run test --prefix frontend -- --maxWorkers=4`。限制 worker 数量避免同时创建28个 jsdom 时的内存/IndexedDB调度争用；断言保持原行为，设置保存测试等待真实本机事务完成。

新增草稿/版本队列/完整ZIP/600与800恢复/图片摘要/任务字段/日历/番茄钟/新手搜索/主题测试；PHP新增普通写入409、私有存储归属、文件回滚与提交响应丢失、完整恢复映射和天气缓存。主WordPress7.1.3/PHP8.3.36和最低WordPress6.0/PHP7.4.33依次执行，不能同时安装共享测试数据库。

构建后运行 `npm.cmd run verify:dist --prefix frontend`，核对两份manifest和全部引用资源。运行依赖审计：`npm.cmd audit --prefix frontend --omit=dev`。PHP7.4对全部30个运行PHP文件执行语法检查。

`test:browser:round2` 使用生产构建，覆盖首次直接进入桌面、跨刷新草稿、完整ZIP、右上角极简恢复、两个同revision请求的冲突、保留两份、私有图片二进制和匿名/跨用户访问、新组件和计时刷新/暂停/多标签页完成，以及390/768/1366/1440尺寸。原phase1/phase2/phase4/wallpaper/round1仍依次执行，每套前重新生成一次性夹具，报告另存round2前缀。

0.3.1 界面修正用 `npm.cmd run test:browser:appearance --prefix frontend`，使用相同隔离站点和夹具环境变量。验证新访客不自动弹出帮助、设置主动打开帮助、右上角图标悬停/键盘/触屏进入退出、位置及原布局恢复，以及浅/深主题、跟随开关、旧文字颜色设置下搜索框 focus/blur 的背景、文字、占位符、引擎按钮一致性和尺寸/透明度保留。报告为 `appearance-browser-results.json`。

测试服务位于3309、8898、8899的独立环境。真实天气测试 `scripts/check-weather-live.php` 只接受可丢弃库，临时启用noncommercial模式并恢复原配置，通过真实WordPress REST请求固定Open-Meteo服务，报告 `round2-weather-live.json`；不启用正式站天气。

没有回执不能当作失败再自动创建；提交响应丢失不能删已提交的图片；原短期撤销记录仍不跨刷新。草稿持久化与schema2已更新早期阶段“仅内存/不含外观图片”的边界，最终范围以round2-migration/acceptance为准。
# 第三轮 0.4.0

前端 31 文件/160 测试，主 WordPress7.1.3/PHP8.3.36 及最低 WordPress6.0/PHP7.4.33 均 129 测试/701 断言通过。PHP7.4 运行语法 31 文件、生产构建和两份 manifest/7 引用资源/12 原图与缩略图通过。完整结果见 [第三轮验收](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-acceptance.md)。

新增 `npm.cmd run test:browser:round3 --prefix frontend` 与 `npm.cmd run test:browser:extension --prefix frontend`。沿用独立 3309 数据库、8898/8899 网站及网页根目录外的 fixture；不得用日常浏览器 profile。扩展入口还需要 `UPTAB_TEST_PROFILE_ROOT` 指向外部临时目录，并要求本机 Chrome/Edge 可执行文件。CDP 在临时 profile 加载未修改的正式 Manifest、触发真实工具栏并读取确认页，不访问日常 profile。

可选 `UPTAB_TEST_PHP` / `UPTAB_TEST_RESET_RATE_SCRIPT` 仅用于测试库清理公开接口速率计数。扩展原生来源权限弹窗没有自动点击，临时 profile 使用浏览器测试接口预授予一个精确来源，再操作正式设置；原生人工授权步骤不宣称通过。

原有 phase1/phase2/phase4/wallpaper/round1/round2/appearance 共 168 项，加第三轮 24 项与扩展 28 项，共 220 项检查通过。最后去除设置页重复重置按钮后重新生产构建、完整前端及第三轮实际保存/重置/布局复测通过；扩展新标签页、当前标签页绑定与全部边界另以 Chrome/Edge 复核。旧报告及截图保留，新报告使用 round3 前缀。

