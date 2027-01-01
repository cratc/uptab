# 本地 WordPress 插件调试

验证日期：2027-01-01。

## 日常本地站点

- 访问地址：`http://nav.updh.cn/nav`；系统 hosts 已将该域名指向 `127.0.0.1`。
- Web 环境：`D:/webenv`，Nginx 80、PHP FastCGI 9000、MySQL 3306。
- WordPress 根目录：`D:/webenv/www`。
- `wp-content/plugins/uptab-nav` 是指向 `E:/代码/uptab/uptab-nav` 的目录联接，原站已启用插件。
- 页面 ID 为 4945，模板为 `uptab-nav-page`，访问时由 WordPress 加载 PHP 模板和 `assets/dist` 构建文件。
- 调试结束时保留原站服务运行。`localhost:5173` 是前端预览入口，不能用于完整插件验收。

原站启动时日志出现 WordPress 自动更新任务，核心版本从最初请求记录中的 7.1.4 变为当前的 7.2；本次没有执行核心更新命令。原站 PHP 曾发生请求超时，重启本次启动的 FastCGI 进程后恢复。

原站 `/wp-json/` 最初返回主题的 HTML 404，插件通过查询式 REST 地址降级。备份重写规则后，在完整加载插件与主题的环境下执行 `wp rewrite flush`，漂亮链接 REST 恢复 200，原固定链接结构保持不变。备份位于 `D:/webenv/tmp/uptab-nav-tests/local-rewrite-rules-before.json`。

## 修复与验证

1. 修复 `tests/browser/prepare.php` 在 WP-CLI `eval-file` 作用域中没有声明全局 `$wpdb` 的问题。
2. 修复 `App.vue` 中工具栏避让选择器的 scoped CSS 写法。原来的 `:global(body.admin-bar) .mobile-tools` 编译后丢失后代选择器，导致手机端设置入口被 WordPress 工具栏遮挡。
3. 设置面板根据 WordPress 工具栏的桌面 32px、窄屏 46px 高度调整顶部与可用高度，保留工具栏和面板操作。
4. 新增 `tests/browser/wordpress-smoke.mjs`，使用真实 WordPress 模板、登录 cookie、REST 接口和数据库；外部网络资源会被拦截，本地接口没有模拟响应。

验证结果：

- 前端 34 个测试文件、186 项测试通过。
- 最新生产构建与两份 manifest、7 个引用资源及内置壁纸资源校验通过。
- 独立 WordPress 测试站的 9 项冒烟检查通过：游客与账号模式、1440px 与 390px 下全部 12 个设置分区、面板开关、工具栏避让、刷新后设置持久化；账号设置经真实 REST 保存并从 bootstrap 重新读回。浏览器无未捕获异常，本地 HTTP 无失败响应。
- 原站 OneNav 导航页返回 200，并加载插件 0.4.2 的构建文件；设置可打开。预设、分类、网站接口返回 200，分类接口读到 10 个分类。
- 新测试夹具准备脚本通过 PHP 语法检查。未重跑会重装测试数据库的 PHPUnit 全套测试。

浏览器报告与截图写入被 Git 忽略的 `frontend/test-results/wordpress-smoke/`，不包含登录凭据。

## 复跑真实 WordPress 冒烟检查

沿用 [测试环境说明](testing.md) 启动独立 MySQL 3309 和 PHP 8898，先构建并将运行文件同步至独立 WordPress 副本，然后在插件根目录执行：

```powershell
$env:UPTAB_TEST_SITE_URL = 'http://uptab.test:8898'
$env:UPTAB_TEST_FIXTURE_PATH = 'D:/webenv/tmp/uptab-nav-tests/local-debug-fixture.json'
& 'D:/webenv/php/8.3.36/php.exe' 'D:/webenv/wp-cli.phar' --path=D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/src --skip-themes eval-file E:/代码/uptab/uptab-nav/tests/browser/prepare.php
node tests/browser/wordpress-smoke.mjs
```

夹具只接受命名符合要求的独立测试数据库。测试账号和页面在独立测试库中创建，不使用日常站点的账号数据。
