# uptab 书签导航（uptab-nav）

基于 OneNav 网址库的个人书签起始页。一个 WordPress 插件 + 一套 Vue 3 前端，每个用户（包括未登录的游客）各有一份独立的起始页：页签、磁贴、文件夹、Dock、小组件、笔记、壁纸。

- **只读主题数据**：从 OneNav 的 `sites` 文章与 `favorites` 分类里取书签，插件不写主题的任何一张表。
- **每用户隔离**：自有数据全部带 `user_id`，接口不收「查谁」这种参数。
- **游客可用**：未登录直接进页面，数据存浏览器本地，写操作一个字节都不上传。

当前版本 `0.4.1`，WordPress 6.0+，PHP 7.4+。

0.4.1 包含手机四列顺序布局、随屏宽缩放、底部分类栏及图标操作入口；默认关闭全站底栏的「页面底部预留高度」。已有用户主动保存的选择不变，版本说明见 [0.4.1 发布说明](docs/release-0.4.1.md)。

第三轮新增独立 Chrome/Edge 扩展、12 张随包内置壁纸、按四组组织的设置导航、具体字段/操作搜索定位、单项/分组安全重置及保存状态。原第二轮草稿、冲突、私有账号图片、完整 ZIP、日常组件、主题/极简、拼音搜索和 0.3.1 的界面修正均保留。天气与账号图片需管理员配置，默认不启用外部搜索。见 [使用说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/user-guide.md)、[第三轮升级](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-migration.md)、[扩展安装](D:/webenv/www/wp-content/plugins/uptab-nav/docs/extension-install.md)及[设置清单](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-settings-inventory.md)。

---

## 功能

### 起始页

| 区域 | 内容 |
|---|---|
| 顶部 | 时钟、日期、搜索引擎下拉（默认 Bing，可自选） |
| 图标网格 | 磁贴按 1×1 / 1×2 / 2×1 / 2×2 / 2×4 占格，圆角、大小、行列距、名称字号可调，可切「自动换行 / 单行横向滚动」 |
| 右侧页签 | 竖向分类块，右键重命名 / 上移 / 下移 / 删除，滚轮到边界才翻页（循环开关在设置里） |
| 底部 Dock | 只收书签，从底栏移除只删 Dock 里那一张，页面上的原件还在 |

### 书签与仓库

- 「极光市场」五个入口：**网站仓库**（读 OneNav）、**我的书签**、**自定义网站**、**小组件**、**壁纸**。
- 自定义网站支持「获取信息」自动抓标题 / 描述 / 图标，图标三种来源（自动 favicon / 上传图片 / 自定义地址），可设底色与边距。
- 从仓库添加时复制标题、网址、图标和描述，保存为用户自己的磁贴；保留 `site_id` 作为来源信息。已保存字段不会随公共库修改而覆盖，源站撤下也不会让副本失效。旧数据中缺失的字段在来源仍存在时兼容补齐。
- 网站仓库支持分类树筛选、标题及网址搜索、分页缓存与预取、失败重试。主站单页可「添加到我的桌面」，个人书签菜单可「查看来源与更新」，选择字段后主动更新副本。详见 [仓库与主站入口](docs/library-bridge.md)。
- 「我的书签」支持新建、编辑、删除、多级分类、搜索与分页，可再次投放当前页、文件夹或 Dock。库书签和桌面书签是独立副本。
- 主搜索框可切换「我的书签」，查找所有页签、隐藏文件夹、Dock 和私有库；支持 `/`、Ctrl/Cmd+K、箭头与 Enter。
- 数据管理支持 Netscape HTML / schema 1 JSON 预览、合并或覆盖，以及跳过/保留重复网址。HTML 多级目录保存在私有库，桌面映射在确认前可见。
- 批量操作前保留最近 5 个恢复点，支持预览与恢复。结果未知先查询回执；游客登录后在个人中心主动迁移，本机原数据保留。
- 手机设置、市场、文件夹与笔记窗口支持窄屏，磁贴/页签/Dock 提供更多或长按操作。
- HTML/schema1 恢复范围保留；新增完整 ZIP 与 full 恢复点包含外观、私有库和可读取个人图片，缺图明确说明。

### 文件夹与拖拽

- 两个书签拖到一起重合松手才建文件夹，右键不能新建。
- 1×1 整格打开；2×4 封面按网格排，第 17 个之后的图标不显示，末格是四宫格入口；打开态自动适应宽度，超出面板内部滚动。
- 拖拽落点：同页排序、拖入文件夹、拖到页签（换页）、拖到底栏。
- 空文件夹自动解散，解散后子书签回到所在页。
- 删除有撤销条，也支持 `Ctrl+Z`。

### 小组件

| 组件 | 可用尺寸 | 说明 |
|---|---|---|
| 热榜 | 1×1、2×2、2×4 | 来源在后台维护（微博 / 知乎 / 百度 / 抖音 / B 站 / RSS 等），结果缓存 5 分钟、失败缓存 1 分钟 |
| 笔记 | 1×1、1×2、2×1、2×2、2×4 | 响应式编辑 / 预览窗口，支持笔记与待办两种形态，正文存 `uptab_notes` |
| 天气 | 1×1、2×2 | 手动城市、Open-Meteo 缓存/失败降级，默认需配置 |
| 日历 | 1×1、2×2 | 农历、2026 官方节假日与当天待办 |
| 番茄钟 | 2×1、2×2 | 本机截止时间、暂停/刷新、多标签页协调、任务关联 |
| 倒计时 | 1×1、1×2、2×1、2×2 | 内置元旦 / 春节 / 国庆，春节走内置农历表（2025–2040），表里没有的年份退回元旦 |

组件全部自登记：加一个组件 = 新增 `frontend/src/widgets/<名字>/`，网格、菜单、市场、设置面板都不用改。需要外部数据的才在 `includes/widgets/` 加一个 PHP 自行登记取数回调。

### 其他

- 壁纸：12 张内置图片、后台图库、本机上传和主动同步的账号图片，支持分类、收藏、随机、应用与下载；默认背景是纯 CSS 蓝紫渐变。进入页面时在 head 提前恢复当前壁纸，加载提示和桌面共用背景层，避免先显示默认渐变再换图片。
- 数据：游客和登录用户均可导出 / 导入 JSON，包含页签、网格、文件夹、Dock 和笔记。导入覆盖当前数据源，默认最多 500 个磁贴，同时检查页签、组件、文件夹、Dock 和笔记配额；外观设置、壁纸文件、私有书签库不在导出或覆盖范围内。格式或引用非法时保留原数据，写入失败时回滚。
- 保存失败显示未同步状态。可重试的固定目标更新、删除和撤销由用户点击重试；覆盖导入、相对页签移动及结果未知的创建须先核对数据。权限、输入、配置和身份错误不会循环重试。完整规则见 [数据源契约](docs/data-source-contract.md)。
- 笔记/设置草稿、待核对操作描述按身份持久保留；新客户端使用版本前提检测冲突并查询回执。未知创建不自动重放，撤销窗口仍为短期内存状态。

---

## 安装

1. 后台 → 插件 → 安装插件 → 上传插件，选 `uptab-nav-0.4.1.zip`，启用。
   （或把 `uptab-nav/` 整个目录放进 `wp-content/plugins/`。）
2. 新建一个页面，页面属性里模板选 **「uptab 书签导航页」**，发布后访问该页。
3. 确认已启用 **OneNav 主题**（或至少存在 `sites` 文章类型与 `favorites` 分类）。没有主题也能开页面，只是网站仓库是空的。
4. 后台左侧出现 **「uptab 导航」** 菜单，两个子页：
   - **壁纸图库**：加图、启用/停用、排序、删除；
   - **热榜接口**：维护热榜来源（`slug` 是前端认的键，`url` 一行一个可填多个候选地址）。

外观设置不在 wp-admin，全部在页面内右键「设置」里。

### 升级

把新版本目录覆盖上去即可。建表走 `dbDelta`，`Uptab_Nav_Install::DB_VERSION` 变化时在 `init` 自动补表，不需要手动迁移。

### 部署到 Nginx 必看

站点的伪静态必须把 `/wp-json/` 交给 PHP。缺失时接口会落到 nginx 自己的 404，页面能开但一片「请求失败（404）」。做过 `xxx.html` 静态化的站尤其容易漏。

```nginx
index index.php index.html;              # 别让 index.html 抢在 index.php 前面

location / {
    try_files $uri $uri/ /index.php?$args;
}
```

前端有地址降级：`/wp-json/...` 返回非业务 404（如 Nginx HTML 404 或 `rest_no_route`）时尝试 `index.php?rest_route=/uptab/v1/...`，成功后记住这个形式（`sessionStorage.uptab.restMode`）。实体不存在的业务 404 不会触发地址重放。两种地址都不可用时需要修复服务器配置。

排查用的三条地址：

| 地址 | 期望 |
|---|---|
| `/wp-json/uptab/v1/preset` | JSON |
| `/index.php?rest_route=/uptab/v1/preset` | JSON（前者不通、这条通 = 伪静态缺规则） |
| `/wp-json/` | 带 `namespaces` 的 JSON（打不开 = 整站 REST 被关） |

漂亮链接需要正确的固定链接与伪静态规则；「朴素」固定链接可使用 `?rest_route=`。同时确认安全或优化插件没有关闭 REST API。会话接口须绕过页面缓存，保留其 `no-store` 响应头。

### 卸载

默认保留业务数据表：删掉 `uptab_nav_db_version` / `uptab_nav_limits` / `uptab_nav_version` 及天气模式 option，以及所有用户的 `uptab_settings` 和 `_uptab_restore_receipts` 元数据；12 张数据表和私有图片原样保留，误卸载不至于把书签弄丢。外观设置和恢复回执会被清除。

要连表一起删，在 `wp-config.php` 里加：

```php
define( 'UPTAB_NAV_UNINSTALL_DROP_TABLES', true );
```

该常量覆盖全部 12 张插件自有表与媒体表列出的私有图片文件，不递归清理目录；不会清除 OneNav 主题表、WordPress 媒体附件或浏览器本地数据。

---

## 数据

### 表（都在 `{prefix}uptab_*`）

| 表 | 内容 |
|---|---|
| `uptab_pages` | 页签：用户、标题、图标、排序 |
| `uptab_items` | 磁贴：页、父级、区域（grid/dock）、种类（bookmark/folder/widget）、来源、`site_id`、标题、链接、图标、宽高、`pos_x/pos_y`、排序、payload |
| `uptab_notes` | 笔记正文与待办，挂在 `item_id` 上 |
| `uptab_wallpapers` | 壁纸图库 |
| `uptab_hot_sources` | 热榜来源 |
| `uptab_userlib` | 每用户私有书签库 |
| `uptab_submissions` | 提交审核（当前流程已改为私有书签库，此表暂未使用，保留兼容） |

另有 `user_meta.uptab_settings` 存外观设置，`option.uptab_nav_limits` 存各配额（页 12 / 磁贴 800 / 文件夹 80 / Dock 16 / 笔记 200 / 组件 40 / 导入 500 / 私有库 500）。

### 接口

命名空间 `uptab/v1`，模板注入 `window.uptabConfig.routes`；`api.js` 统一处理地址、认证、错误分类和地址降级。

| 分组 | 路由 | 权限 |
|---|---|---|
| 会话 | `GET /session`、`GET /session/<stamp>` | 精确来源校验、真实登录 cookie 验签；游客无用户 nonce |
| 启动 | `GET /bootstrap`、`GET /preset` | 登录 / 公开 |
| 页签 | `GET|POST /pages`、`POST|DELETE /pages/(?P<id>)`、`POST /pages/(?P<id>)/move` | 登录 |
| 设置 | `POST /settings` | 登录 |
| 磁贴 | `POST /items`、`POST /items/layout`、`POST /items/restore`、`GET|POST|DELETE /items/(?P<id>)`、`POST /items/(?P<id>)/move`、`POST /items/(?P<id>)/place` | 登录；GET 返回删除恢复所需的磁贴与笔记快照 |
| 文件夹 | `POST /folders`、`POST /folders/(?P<id>)/dissolve` | 登录 |
| 笔记 | `GET|POST /notes`、`POST|DELETE /notes/(?P<id>)` | 登录 |
| 组件 | `GET /widgets/(?P<type>)`、`GET /widgets/stats` | 公开 |
| 仓库 | `GET /library/categories`、`GET /library/sites`、`POST /library/fetch` | 公开 / 登录 |
| 壁纸 | `GET /wallpapers` | 公开 |
| 热榜 | `GET /hot/sources` | 公开 |
| 私有库 | `POST /userlib` | 登录 |
| 数据 | `GET /data/export`、`POST /data/import` | 登录 |

公开内容接口使用 `permission_callback => allow_public`，未登录时按 IP 共享每分钟 60 次的 transient 限流桶，超过返回 429。transient 的存储取决于 WordPress 对象缓存配置，默认可以落入 options 表。会话接口使用单独的 `allow_session` 来源校验。

前端所有请求都走 `api.js` 的 `request()`：地址取 `uptabConfig.routes`（不手拼），`/wp-json/` 形式 404 时自动降级到 `index.php?rest_route=`，详见上面「部署到 Nginx 必看」。

---

## 游客模式

未登录访问页面即游客：数据全在浏览器，`localStorage` 存结构化数据（`uptab.guest.data`），图片走 `IndexedDB`；本地 id 从 `-1` 递减，与服务器 id 永不相撞。登录后看到的是账号数据，**游客数据不会自动带入**——要搬内容就「导出 JSON → 登录后导入」。

页面启动先由 `frontend/src/store/session.js` 探测真实会话，再由共享运行时选择 `api.js` 或 `data/localSource.js`。探测和公开读取不携带旧 `X-WP-Nonce`；认证请求使用探测后更新的 nonce。旧 nonce 或缓存游客 HTML 不应阻断有效登录。探测失败时沿用 HTML 中的初始身份，后续认证失败会提示重新登录。

会话接口默认仅信任 `home_url()` / `site_url()` 的精确协议、主机和端口；额外可信来源可通过 `uptab_nav_session_origins` 配置。页面没有后台持续探测账号切换；登录、退出或换账号后重新打开或刷新页面。身份探测不会自动上传游客数据，也不会将旧账号的失败任务重放到新账号。

游客结构化写入在 `localStorage.setItem` 成功后才报告成功；空间不足、存储不可读或 JSON 损坏时显示错误，不用预设覆盖原数据。两种实现共用核心业务方法，公共读取及服务端专属功能有明确差异，见 [数据源契约](docs/data-source-contract.md)。

---

## 开发

### 环境

```bash
cd uptab-nav/frontend
npm ci
npm test
npm run build      # 产物写到 ../assets/dist，并复制一份 manifest.json 到根上
npm run verify:dist # 核对清单、入口及全部引用资源
```

站点上不需要 Node：PHP 优先读 `assets/dist/manifest.json`，再尝试 `assets/dist/.vite/manifest.json`，按清单注入带 hash 的 JS / CSS。

### 热更新

```bash
cd uptab-nav/frontend && npm run dev     # localhost:5173，/wp-json 已代理到 127.0.0.1
```

在主题 `functions.php` 里打开开关，模板就会走 dev server：

```php
add_filter( 'uptab_nav_vite_dev', '__return_true' );
// 改地址：add_filter( 'uptab_nav_vite_origin', fn() => 'http://localhost:5173' );
```

上线前记得把这个 filter 去掉，否则页面会去连本地 5173。

### 目录

```
uptab-nav/
  uptab-nav.php            插件头、常量、加载
  uninstall.php
  includes/
    class-plugin.php       钩子、页面模板定位、产物注入
    class-install.php      建表、版本升级、热榜源种子
    class-rest.php         全部路由与权限
    class-store.php        稳定公开门面，委派业务模块
    class-store-context.php  归属、规范化、配额、事务工具
    class-pages.php  class-items.php  class-notes.php
    class-settings.php  class-data-transfer.php  class-catalog.php
    class-library.php      只读 OneNav（sites / favorites）
    class-fetch.php        「获取信息」抓取；热榜等适配器也会请求外部数据
    class-admin.php        后台两页：壁纸图库、热榜接口
    class-dock.php         全站底栏（登录用户服务端出；游客由同文件内联脚本读本地数据渲染）
    widgets/               按 type 一个 PHP，各自登记取数回调
  templates/uptab-nav-page.php   整屏模板 + 首屏兜底样式
  assets/dock.css          底栏样式（书签页与全站共用这一份，手写、不经构建）
  assets/wallpaper.js      首屏与桌面共用的背景控制器，head 内联并由前端复用
  assets/wallpaper.css     共享背景样式，head 内联并合入构建 CSS
  assets/dist/             构建产物（随插件发布，别手改）
  frontend/
    vite.config.js
    src/
      main.js  App.vue  store.js  api.js  styles.css
      store/               装配入口、共享状态和业务模块（会话 / 同步 / 设置 / 页签 / 磁贴 / 笔记等）
      grid/ folder/ dock/ pages/ market/ settings/ menu/ dialog/ editor/
      data/                本地数据源（游客）、预设、引擎、农历、壁纸
      widgets/             一个组件一个目录，index.js 用 import.meta.glob 自动收
    tests/                 Vitest 业务与组件回归
  tests/phpunit/           真实 WordPress 权限、持久化与故障回滚
  tests/browser/           Playwright 生产构建验收
  docs/testing.md          独立环境配置、命令、验收结果和限制
```

### 约定（改代码前先看一眼）

- **改前端必须构建**：`npm run build`，产物进 `assets/dist`，否则页面还是旧的。
- **主题色有镜像**：`templates/uptab-nav-page.php` 里有一段首屏兜底内联 `<style>`，输出在 `wp_head()` 之后、与构建 CSS 同特异性 —— 改 `styles.css` 的背景色 / 字色必须同步改这份兜底。默认渐变另外还有 `settings/WallpaperSettings.vue` 的 `.shot` 预览底。
- **首屏与桌面共用壁纸**：`assets/wallpaper.js` / `assets/wallpaper.css` 由模板提前内联，Vue 只同步当前设置；背景节点在 `#uptab-app` 外，挂载时不得移除或再铺一层默认背景。登录用户直接读当前账号设置，游客读原有本地设置，本地图片按 ID 从 IndexedDB 单独读取。图片未就绪时使用主题底色，初次失败才回到默认渐变；换图失败时保留正在显示的背景。
- **底栏样式只有一份**：`assets/dock.css`。书签页（`dock/Dock.vue`）和全站（`includes/class-dock.php`）用同一套类名与变量，组件里不写自己的样式。它不能引用 `styles.css` 的 `--ut-*` token（全站页面没有那套变量），一律 `var(--ut-dock-xxx, 兜底值)`。加底栏设置项时同步 `includes/class-settings.php` 的 `default_settings()`、`frontend/src/store/appearance.js` 的 `cssVars`、`class-dock.php` 的 `vars()`、游客内联脚本及本地默认设置。
- **底栏数据只有一份**：`uptab_items` 里 `zone='dock'`（`page_id=0`）。登录用户读库、游客读 `localStorage['uptab.guest.data']`，全站那根只是同一份数据的另一处展示，不提供增删。游客预设的权威源是 `Uptab_Nav_Store::guest_dock_preset()`，前端 `data/preset.js` 的 `GUEST_DOCK` 只是断网兜底。
- **`dock.css` 不走构建**，由 `class-dock.php` 读入并内联到页面 `<head>`；改完不用手动改版本常量，页面有缓存时需刷新相应缓存。
- **组件自登记**：新组件只加 `frontend/src/widgets/<type>/index.js`（导出类型、磁贴界面、尺寸表、设置项）；需要外部数据的再在 `includes/widgets/` 加 PHP 调 `Uptab_Nav_Widgets::register()`。网格、菜单、市场、设置面板不 import 具体组件。
- **后端不认识组件设置项**：只认 `payload.widget_type` 和一层扁平 `config`（键名小写字母数字下划线，值只收标量）。
- **排序口径**：导出的 items 必须按 `page_id, zone, parent_id, sort_order, id` 排，输出键是 `sort_order`（不是 `order`）。
- **路由注册顺序**：`/items/layout`、`/items/restore` 必须在 `/items/(?P<id>\d+)` 之前；`/widgets/stats` 必须在 `/widgets/(?P<type>)` 之前。
- **后台写动作挂 `load-{$hook}`**，不要写在页面渲染回调里（那时头已发出，重定向会失败）。

### 设计文档

- [三轮继续开发计划](docs/plans/2026-10-30-three-round-development.md)：用户已确认的收藏迁入、日常使用，以及轻量扩展、内置壁纸库和前端设置布局；开发任务与每轮验收条件。
- [可靠性计划](docs/plans/2026-10-30-reliability-todo.md)：T01–T14 与交付门槛。
- [测试说明](docs/testing.md)：独立 MySQL、WordPress / PHP 版本、测试命令、构建与浏览器记录。前端入口 `npm test`，后端入口 `composer run test:integration`；后端必须先配置可丢弃的独立测试库。
- [数据源契约](docs/data-source-contract.md)：返回结构、原子性、错误分类、重试和恢复边界。
- [模块边界](docs/store-modules.md)：前后端拆分与事务归属。
- `docs/实施计划.md`、`docs/游客模式方案.md` 是历史设计材料；行为以本 README、数据源契约及验收记录为准。`docs/外观记录.md` 保留视觉细则。

---

## 打包

插件包只需要运行文件和使用说明：不带 `frontend/`、`vendor/`、`tests/`、临时数据库、配置凭据或源码快照。`assets/dist`（含两份 manifest）、`assets/dock.css`、`assets/wallpaper.js`、`assets/wallpaper.css`、`includes/`、`templates/`、入口 PHP 与卸载脚本必须带上。

```bash
cd uptab-nav/frontend && npm run build
```

在插件根目录执行打包脚本：

```bash
python scripts/package-release.py
```

脚本按入口版本生成 `release/uptab-nav-0.4.1.zip` 和独立的 `release/uptab-nav-extension-0.4.0.zip`，另写逐文件 SHA256 清单。插件顶层目录为 `uptab-nav/`，扩展为 `uptab-nav-extension/`；包含隐藏的 `.vite/manifest.json`、内置原图/缩略图、许可和使用说明。ZIP 显式使用 Unix 属性，文件为 0644、目录为 0755，避免在 Linux/宝塔解压后只有上传者能读取。脚本校验两份构建清单一致、12 张壁纸完整、扩展入口与权限，以及 ZIP 内每个文件的摘要、类型、权限和父目录；开发依赖和外部测试环境不进入安装包。PHP 语法与生产资源引用另按测试说明验证。

---

## 已知限制

- 文件夹不能套文件夹。
- 游客可在本地创建、编辑、删除、撤销、导入导出和管理私有书签；服务端账号写接口及「获取信息」抓取要求登录。图标上传到 WordPress 媒体库仍受 `upload_files` 权限约束；主动同步的账号壁纸使用单独的私有存储入口，需要管理员配置。
- 游客数据换浏览器 / 清站点数据即归零，跨设备需要手动导出导入。
- 壁纸提供内置、站点图库、本机上传和主动同步的账号图片；外部无限图库与视频壁纸未接。
- 热榜是通用解析（先在 JSON 里找像列表的那一层，再退到 HTML 链接），接口改版就显示失败，不针对单家写选择器。
- 原有非事务数据表需管理员转换为 InnoDB；插件不会静默转换。新表使用 InnoDB，事务保护范围和错误码见数据源契约。
- 完整测试版本、浏览器覆盖范围和未验证的主题 / 多站点 / 外部缓存组合见 [测试说明](docs/testing.md)。

## 0.2.0 第一轮交付

第一轮功能、数据升级和限制见 [验收记录](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-acceptance.md)、[迁移说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-migration.md)及[使用说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-user-guide.md)。插件运行无需 Node 或 Composer；安装 ZIP 只包含 PHP、模板和生产资源。浏览器真机及 Firefox/Safari 未做实测。
