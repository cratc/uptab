# uptab-nav 三轮继续开发计划

> 执行说明：后续实施参考本机可用的 `executing-plans` 工作流，按任务逐项完成并记录验收结果。用户已确认本文件的产品范围，普通实现选择按本计划推进；不能因为原竞品文档中还有其他建议，就自行扩大第三轮。

**Goal：** 在现有个人导航页上，分三轮完善收藏迁入、日常使用，以及轻量扩展、插件内置壁纸库和前端设置布局。

**Architecture：** 保留 WordPress REST、Vue 3、双数据源和 OneNav 只读整合。第一轮建立私有书签管理、导入预览与可恢复的数据操作；第二轮补持久草稿、同步冲突、完整备份、组件和主题；第三轮复用这些能力实现指定的三个扩展方向。

**Tech Stack：** WordPress 6.0+、PHP 7.4+、MySQL/InnoDB、Vue 3、Vite、IndexedDB、Vitest、WordPress PHPUnit、Playwright。轻量扩展采用 Chrome/Edge Manifest V3。新增运行依赖须有实际用途，并记录包体、许可与兼容性。

**状态：** 三轮均已完成（2026-10-30）。第一轮 D00–D07 为 0.2.0；第二轮 D08–D17 为 0.3.0，用户复测反馈“能打开，流程正常”；第三轮 D18–D20 为 0.4.0，保留 0.3.1 的界面修正。实际结果见 [第一轮验收](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-acceptance.md)、[第二轮验收](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round2-acceptance.md)与[第三轮验收](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-acceptance.md)。

**依据：** [竞品对比文档](D:/webenv/www/wp-content/plugins/uptab-nav/docs/competitor-review-2026-10-30.md)及用户本次确认。原文中的三轮建议作为来源，本文件的第三轮范围取代原文的第三轮建议。

## 1. 已确认范围与交付顺序

| 轮次 | 任务 | 本轮交付 | 完成后用户能做什么 |
|---|---|---|---|
| 第一轮：收藏与迁入 | D01–D07 | 我的书签库、本地书签搜索、HTML/JSON 合并导入、覆盖前快照与恢复、游客迁移、移动端关键面板修复 | 迁入原有书签，收藏后找得到，登录可迁移，整理前有恢复点，手机可完成主要操作 |
| 第二轮：日常使用 | D08–D17 | 跨刷新草稿、同步状态与冲突、个人壁纸同步、完整备份恢复、天气/日历/番茄钟、待办和热榜完善、主题/极简、壁纸筛选、新手与搜索帮助 | 日常使用稳定，换设备有清楚的保存范围，具备实用组件与完整外观体验 |
| 第三轮：指定扩展 | D18–D20 | 轻量 Chrome/Edge 扩展、随插件安装即用的内置静态壁纸库、前端设置布局优化 | 新标签页直达个人导航、快捷收藏；无需上传即可选壁纸；设置更容易查找和调整 |

前两轮按竞品文档对应范围完整执行，移动端修复纳入第一轮。第三轮只执行上述三项：不加入 PWA、专题网址包、通用站长配置中心、更多网址库来源、AI、视频壁纸、团队协作或商业化平台。为前三轮已确认功能所必需的接口、兼容、配置、测试和说明属于该功能本身。

范围中的两个具体解释：

- “内置壁纸库”采用随插件包提供的图片和目录清单，安装后直接可选，默认不依赖外部图库 API。原管理员图库和个人上传继续可用。
- 第一轮的设置面板工作解决窄屏挤压及触屏不可用；第三轮优化设置的信息分组、字段布局、搜索定位、预览及重置。第一轮不等待第三轮才能交付可用手机界面。

暂定第一、二、三轮对应产品里程碑 0.2.0、0.3.0、0.4.0；实际发布编号以执行时已有版本为准。数据库、备份格式、IndexedDB 和扩展有独立版本，不能仅靠插件版本判断迁移。

## 2. 现有基础与不能破坏的行为

制定本计划时的运行基线为 0.1.0，数据库版本为 1.0.5。已有页签、磁贴、单级桌面文件夹、Dock、自由布局、静态壁纸、笔记/待办、热榜、倒计时、游客本地保存、账号服务端保存、JSON schema 1 导入导出、删除撤销、身份探测、失败分类与受控重试。三轮实施后运行版本为 0.4.0，数据库为 1.2.0；第三轮未改变数据库、IndexedDB 或备份格式版本。

[可靠性记录](D:/webenv/www/wp-content/plugins/uptab-nav/docs/plans/2026-10-30-reliability-todo.md)记录原 T01–T14 已完成；它们是回归基线，不重新列为新功能。[首屏壁纸方案](D:/webenv/www/wp-content/plugins/uptab-nav/docs/plans/2026-10-30-wallpaper-first-paint.md)也继续保留。

执行必须维持以下约定：

1. OneNav 的 `sites` / `favorites` 只读，用户编辑自己的副本；公共来源下架不删除用户书签。
2. 游客写入留在本机。用户主动选择迁移或上传时，才将指定内容写入当前账号。
3. 登录数据的所有读写均按真实账号归属校验，客户端不能指定查询另一个用户。
4. 桌面允许同网址放在多个位置；导入去重策略不限制日常摆放。
5. 保存成功以本地事务完成或服务端明确确认为准。结果未知的创建、覆盖和迁移先核对，不盲目重发。
6. 旧 JSON schema 1 保持可读，其原“覆盖桌面、不改外观”的语义继续成立。完整恢复另设入口。
7. 新前端行为必须构建到 `assets/dist`，两份 manifest 和全部引用资源应匹配。
8. 背景继续使用现有共享层；首屏、Vue、登录/游客及新壁纸来源使用同一解析规则，不能重新引入闪回默认背景的问题。
9. Dock 继续共用 `assets/dock.css` 和现有数据。全站展示、游客镜像与导航页的设置保持一致。
10. 每轮在现有运行版本上进行增量升级；不以重装插件、清空表或覆盖浏览器数据完成迁移。

所有真实文件链接使用当前工作区绝对路径。文中“拟新增”文件尚不存在；名称是后续实施的明确落点，可以在保持职责和本计划目标的前提下调整并补记实际路径。

## 3. 数据、接口与兼容设计

### 3.1 私有书签库和 HTML 目录

扩展现有 `uptab_userlib`，新增分类归属、规范化网址检索键与排序字段；新增 `uptab_userlib_categories`，保存 `user_id`、父分类、名称和排序。不使用 OneNav 的公共分类表承载私人目录。

“我的书签”对登录用户读取服务器私有库，对游客提供本机私有库副本，均使用相同业务方法。既有游客数据升级时补空集合，不清空原桌面；这也使游客导入 HTML 的多级目录可以保留，并随用户主动迁移进入账号。

现有桌面文件夹只支持一层。HTML 完整目录树保存在私有库分类中；投放桌面时由预览让用户选择“目录转页签”或“以完整路径命名单级文件夹”，展示转换结果。不会悄悄截断目录，也不会在本轮额外改造整个桌面为嵌套文件夹系统。私有库分类浏览保留完整树和面包屑。

网址规范化只对协议/主机大小写及明确等价的默认端口作处理；保留路径、查询参数和片段。批量导入明确支持 `duplicate_policy = skip | keep`，默认跳过相同目标位置中的重复项；保留重复时不被数据库唯一约束强行丢弃。既有单条入库的重复提示继续兼容。

### 3.2 操作回执、版本与预览

新增 `uptab_operations` 保存当前用户的操作 ID、请求摘要、状态和必要结果，用于导入、游客迁移及恢复的结果核对；新增 `uptab_user_state` 保存单调递增的数据版本。新增 `uptab_snapshots` 保存用户自己的恢复快照及范围。

扩展 [事务工具](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-store-context.php)的表白名单和事务能力检查。批量操作的配额校验、预览版本校验、写入、版本递增和回执提交必须在同一用户锁和数据库事务内。版本不能仅取秒级 `updated_at`。

新批量请求使用以下结构，字段和返回值需先落实到共享契约夹具：

```json
{
  "operation_id": "客户端生成的随机操作标识",
  "expected_revision": 12,
  "mode": "merge",
  "duplicate_policy": "skip",
  "target": { "page_id": 3, "category_id": 0 },
  "data": { "format": "uptab-nav", "schema": 1, "pages": [], "items": [], "notes": [] }
}
```

此处是协议外形示例，空列表不代表合法导入。服务器重新验证完整输入，不能信任前端预览。成功响应包含 `operation_id`、`revision`、实际新增/跳过计数和新实体映射。相同操作 ID、相同摘要返回已确认结果；相同操作 ID、不同内容返回冲突；回执不存在时不假定操作已成功或自动重复创建。

第一轮用于批量预览一致性；第二轮将 `expected_revision` 扩展到新前端的普通编辑。旧客户端请求保持兼容，新客户端在读取时感知其修改；缺少版本前提的旧客户端不能被描述为已经具备完整冲突保护。

同一客户端的保存任务统一排队，发送前读取最新已确认版本，避免自己的连续编辑产生无谓冲突。实际业务数据成功变更才递增数据版本；读取、单独创建快照和查询回执不递增。恢复旧快照也产生新版本，不回退版本计数。

### 3.3 拟新增接口

均由 [API 层](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/api.js)统一调用，支持原有漂亮地址和 `?rest_route=` 降级，账号接口保持 nonce 与归属检查。

| 轮次 | 接口职责 | 规划路由（`/uptab/v1` 下） |
|---|---|---|
| 一 | 私有书签与分类管理 | `GET/POST /userlib`；`GET/POST/DELETE /userlib/<id>`；分类集合及单项接口 `/userlib/categories`、`/userlib/categories/<id>` |
| 一 | 预览、合并提交、迁移 | `POST /data/preview`、`POST /data/commit`、`POST /data/migrate` |
| 一 | 操作核对和快照 | `GET /operations/<operation_id>`；`GET/POST /snapshots`；`POST /snapshots/<id>/restore` |
| 二 | 同步版本读取 | `GET /sync/status`；原 bootstrap 和写入响应增加版本信息 |
| 二 | 完整导出和恢复 | `GET /data/backup`、`POST /data/restore`；schema 1 原接口继续保留 |
| 二 | 个人壁纸资产 | `GET/POST /media`、`GET/DELETE /media/<id>`，二进制读取单独返回正确内容类型 |
| 二 | 天气 | 复用组件登记的 `GET /widgets/weather`，城市查询由受限适配器提供 |
| 三 | 内置壁纸目录 | 复用 `/wallpapers`，保留现有 `wallpapers` 返回字段，追加来源和分类元数据 |

具体路由和字段先写入契约，再实现服务端与游客端。静态子路由注册在 ID 参数路由之前。不会开放任意网址代理或允许客户端指定其他用户的资源。

### 3.4 本地持久化和壁纸资源

扩展现有 IndexedDB，统一保存壁纸 Blob、身份隔离的草稿、恢复快照及待核对操作描述。升级遵循 `onupgradeneeded`，保留既有 `wallpapers` object store 和 ID；不能让旧的数据库封装在新版本创建后出现 `VersionError`。本地数据库访问集中到一个模块。

本地键至少包含站点、用户/游客身份、实体标识和格式版本。保存的是内容与操作说明，不是可无条件重放的请求函数；不保存密码、cookie 或 nonce。

第一轮保持游客结构化数据在同一个 `localStorage` 文档中一次替换，新增私有库也进入该文档；先确认 IndexedDB 中的恢复点保存完成，再进行破坏性结构化写入。第二轮完整恢复先暂存新图片并核验，再替换结构化引用；替换失败清理新增资源，旧图片在提交确认前保留。不要假设 `localStorage` 和 IndexedDB 可以共享事务。本地草稿的保存状态也必须等 IndexedDB 事务完成后才显示成功。

资源统一描述为 `site`（管理员图库）、`local`（本机上传）、`account`（主动同步的个人图片）和 `builtin`（第三轮内置资源）。当前 `wallpaper` 字符串及旧 URL/`local:<id>` 继续可读；新资源引用由共享解析器映射，不序列化 `blob:` 临时地址。

个人账号图片由专用媒体服务按归属读取，不能因为 WordPress 普通订阅者缺少通用 `upload_files` 就开放整个媒体库写权限。账号图片存储需使用不可直接公开访问的专用目录和认证读取入口；实施时为隔离站点配置站点目录外的存储并验证匿名无法读取。生产环境未具备存储条件时明确显示配置缺失，保留本机上传，不宣称上传已完成。

### 3.5 完整备份格式

第二轮新增 schema 2：保留 schema 1 的 `format`、`pages`、`items`、`notes` 和数组引用方式，补 `settings`、`userlib`、`assets`、范围信息、格式版本和导出时间。不同实例重新分配实体 ID，通过数组索引或包内资源键恢复关系。

完整备份采用 ZIP：`backup.json` 与 `assets/` 二进制文件。纯 JSON 可作为“数据与资源引用”导出，但必须说明未包含哪些本机图片或外部资源。外部网址图标和管理员图库图片不静默抓取；按清单记录并在需要时明确缺失。

恢复包不得包含真实账号 ID、认证信息、失败队列、操作回执或旧版本计数的写回指令。恢复成功后产生新的版本和操作回执。未保存草稿单独列出，不能静默覆盖已确认内容。

普通书签迁入仍遵守单次导入 500 的默认上限；完整恢复按当前实体总配额检查，例如磁贴 800，不能让一个合法导出的 600 个磁贴备份因为普通导入上限而无法恢复。超出当前配额的备份先说明差异，不静默截断。

## 4. 执行任务

### D00 · 核对环境、建立恢复点和验收记录（已完成）

**涉及现有文件：** [README](D:/webenv/www/wp-content/plugins/uptab-nav/README.md)、[测试说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/testing.md)、[共享契约](D:/webenv/www/wp-content/plugins/uptab-nav/docs/data-source-contract.md)、[模块边界](D:/webenv/www/wp-content/plugins/uptab-nav/docs/store-modules.md)。

**步骤：** ①确认当前源码和运行产物版本；②按现有可靠性约定建立可恢复源码/独立测试库快照；③确认测试入口、PHP 主/最低版本、浏览器和 REST 两种地址；④记录已有测试实际结果及未覆盖环境。当前目录此前未被 Git 识别，不假定可建 worktree 或执行提交；若执行时已存在仓库，按其约定提交。

**完成条件：** 独立测试环境可用，恢复材料能核对，已有失败已区分环境故障与产品故障。正式库不能用于 PHPUnit 的重装清理。

### 第一轮：收藏与迁入

- [x] **D01 · 数据结构、版本和批量操作回执。**

  **修改：** [安装迁移](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-install.php)、[事务工具](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-store-context.php)、[Store 门面](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-store.php)、[REST](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-rest.php)、[API](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/api.js)、[本地源](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/data/localSource.js)。拟新增 `D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-operations.php`、`frontend/src/data/browserDb.js`。

  **执行：** ①先给旧数据升级、其他用户隔离、回执重发和版本冲突增加契约/集成用例；②增量迁移分类、版本、回执和快照表，给旧记录填兼容默认值；③扩展事务表检查，明确何种写入递增版本；④实现批量提交的操作 ID/摘要约束和查询；⑤验证地址降级及本地升级不丢旧数据。

  **验收：** 重复提交同一已完成操作不创建第二批数据；摘要变更被拒；预览后数据变化被检测；数据库迁移失败不把版本标成完成。新增测试：`tests/phpunit/test-development-upgrade.php`、`tests/phpunit/test-operations.php`、`frontend/tests/browser-db-upgrade.test.js`。

- [x] **D02 · 我的书签库完整管理。依赖 D01。**

  **修改：** [目录服务](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-catalog.php)、[市场 Store](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/store/market.js)、[内容市场](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/market/AuroraMarket.vue)、API、本地源、Store 门面和 REST。拟新增 `frontend/src/market/MyBookmarks.vue`、`includes/class-userlib.php`、`frontend/tests/userlib.test.js`、`tests/phpunit/test-userlib.php`，均位于插件根目录下。

  **执行：** ①增加列表分页、分类树、搜索、编辑/删除和副本独立的用例；②将现有私有库读取方法接成分页接口，新增同归属分类管理；③给游客实现本地对应方法；④加入“我的书签”入口与再次投放页签/文件夹/Dock；⑤核对单条入库重复提示与批量保留策略的区别。

  **验收：** 保存、刷新、检索、编辑、分类和再次添加均可完成；删桌面副本不会删库条目，删库条目不连带删桌面副本；读写其他账号条目失败；游客没有服务器写入。

- [x] **D03 · 个人书签搜索。依赖 D02。**

  **修改：** [搜索框](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/top/SearchBox.vue)、[selectors](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/store/selectors.js)、[页签](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/pages/PageTabs.vue)、[文件夹面板](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/folder/FolderPanel.vue)。拟新增 `frontend/src/search/index.js`、`frontend/src/search/SearchResults.vue`、`frontend/tests/bookmark-search.test.js`。

  **执行：** ①建立跨页签、文件夹、Dock 和私有库的结果夹具；②实现标题/网址大小写及基础模糊匹配和增量索引；③增加“我的书签/网页搜索”的明确选择及来源/位置显示；④实现打开、定位、方向键/Enter/Escape和非编辑状态快捷键；⑤确认外部引擎与自定义引擎仍正常。

  **验收：** 隐藏在其他页签文件夹中的网址能找到并定位；结果只包含当前身份内容；在编辑框内不抢快捷键。私有库分页不能造成只搜到第一页，可采用服务端私有检索结果与本地桌面结果合并。

- [x] **D04 · 覆盖前快照与恢复。依赖 D01、D02。**

  **修改：** [数据迁移](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-data-transfer.php)、[传输 Store](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/store/transfer.js)、[数据设置](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/settings/DataSettings.vue)。拟新增 `includes/class-snapshots.php`、`frontend/src/store/backups.js`、`frontend/tests/snapshots.test.js`、`tests/phpunit/test-snapshots.php`。

  **执行：** ①验证快照读取故障时不会继续覆盖；②先实现带 `scope` 的桌面/书签库恢复点，每用户默认保留最近 5 份；③覆盖导入、恢复和批量重组前取得一致版本快照；④加入列表、预览、恢复并显示范围；⑤校验恢复也有自己的恢复点和回执。

  **验收：** 覆盖前桌面可完整恢复，文件夹/Dock/笔记关系正确；失败时原数据不变；快照归属隔离。第一轮界面明确其范围，不把尚未纳入的外观和图片称为已备份；第二轮扩为完整快照。

- [x] **D05 · 浏览器 HTML 和 JSON 合并导入。依赖 D02、D04。**

  **修改：** 数据迁移、传输 Store、数据设置、本地源、REST。拟新增 `frontend/src/transfer/bookmarkHtml.js`、`frontend/src/transfer/importPlan.js`、`frontend/src/transfer/ImportPreview.vue`、`frontend/tests/bookmark-import.test.js`、`tests/phpunit/test-merge-import.php`、`tests/fixtures/browser-bookmarks.html`。

  **执行：** ①使用多级目录、重复 URL、参数差异、乱码和非法链接样本建立用例；②采用不创建浏览器文档、不加载资源的 HTML token 解析器读取 Netscape 格式，只取目录、链接和文本，不执行 HTML；③按 3.1 映射完整分类树与桌面投放，提供合并/覆盖、重复策略和目标预览；④服务器重校验引用、配额、版本，再原子提交并出回执；⑤保留 schema 1 原覆盖入口和语义。

  **验收：** 300 条含多级目录的样本能保留完整私有目录及明确的桌面映射；合并不删除旧数据；参数不同的网址不误合并；校验/提交/响应丢失都不会导致半批导入或重复创建。过大文件和过深目录按明确限额拒绝，不截断。

- [x] **D06 · 游客登录迁移。依赖 D04、D05。**

  **修改：** [账号设置](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/settings/AccountSettings.vue)、[会话 Store](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/store/session.js)、[同步 Store](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/store/sync.js)、传输 Store、本地源。拟新增 `frontend/src/transfer/GuestMigration.vue`、`frontend/tests/guest-migration.test.js`、`tests/phpunit/test-guest-migration.php`。

  **执行：** ①建立登录前后、已有账号数据、取消、断网、重复回来的用例；②检测本机游客快照，但不自动发送；③提供“保留本机/合并账号/替换账号”，显示数据范围及本轮图片限制；④用户确认后复用预览、快照和回执提交；⑤确认成功后保留一份迁移前本机快照，正确重建当前身份状态。

  **验收：** 合并保留原账号数据；取消不产生服务器写入；结果未知可以查询同一操作；换账号不能继续旧迁移。游客图片第一轮仍留本机，第二轮提供单独主动上传及完整备份，界面不声称图片已经同步。

- [x] **D07 · 窄屏、触屏和主要面板可用性。依赖 D02–D06 的界面。**

  **修改：** [设置面板](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/settings/SettingsPanel.vue)、[内容市场](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/market/AuroraMarket.vue)、[笔记窗口](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/widgets/note/NoteWindow.vue)、文件夹、页签、网格、Dock、[拖拽](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/drag/useDrag.js)、[全局样式](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/styles.css)。拟新增 `tests/browser/round1.mjs`、`frontend/tests/touch-editing.test.js`。

  **执行：** ①复现 390px 设置正文约 88px、市场正文约 76px 的裁切；②窄屏设置改分类/详情切换，市场分类改横向入口，笔记/文件夹改响应式；③补触屏“更多”、长按编辑和可见移动目标，区分滚动与拖拽；④补弹窗焦点、Escape、可访问名称、软键盘和安全区；⑤在生产构建及指定尺寸跑主要流程。

  **验收：** 390/768/1366/1440px 的添加、搜索、导入预览、登录迁移、文件夹和笔记没有关键裁切；触摸滚动不会意外重排；关键操作无需右键或 hover。手机真机未测时单列记录，不能用模拟触屏宣称真机已通过。

**第一轮完成条件：** D01–D07 的游客/账号用例和已有回归通过，schema 1 可继续使用；可安装包包含实际构建。记录新增数据表、迁移与第一轮恢复范围，保存 `docs/round1-acceptance.md` 和对应浏览器结果。此时才能勾选第一轮完成。

### 第二轮：日常使用

- [x] **D08 · 跨刷新笔记草稿和待核对操作。依赖第一轮。**

  **修改：** [笔记 Store](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/store/notes.js)、会话 Store、同步 Store、笔记窗口和 `browserDb.js`。拟新增 `frontend/src/data/draftStore.js`、`frontend/src/data/pendingStore.js`、`frontend/tests/draft-recovery.test.js`。

  **执行：** ①覆盖离线编辑、刷新、恢复、账号切换和存储满的用例；②按身份保存内容、实体、基础版本和更新时间；③刷新后提示恢复/另存/丢弃，不静默覆盖服务器新版；④持久化未确认操作的描述和回执标识；⑤登录失效时停止保存，确认成功后再删除对应草稿。

  **验收：** 页面关闭或刷新后可找回未保存内容；不同身份看不到对方草稿；无法写本地存储时明确提示。新建实体结果未知时仍先核对，持久化不能变成无条件离线重放。

- [x] **D09 · 同步状态、版本冲突和身份变化。依赖 D08。**

  **修改：** 事务/版本服务、[笔记后端](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-notes.php)、[磁贴后端](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-items.php)、[设置后端](D:/webenv/www/wp-content/plugins/uptab-nav/includes/class-settings.php)、API、会话/同步/设置/笔记/磁贴 Store、[SyncBar](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/sync/SyncBar.vue)。拟新增 `frontend/src/sync/ConflictDialog.vue`、`tests/phpunit/test-sync-conflict.php`、`frontend/tests/sync-conflict.test.js`。

  **执行：** ①用两个客户端读取同版本后分别编辑建立冲突用例；②新客户端发送版本前提，服务器锁内比较并返回 409 与可核对最新状态；③展示“已保存/保存中/待核对/离线/需登录/有冲突”和最后确认时间；④笔记提供保留两份/采用服务器版，布局提供采用服务器版/另存当前方案；⑤页面回到前台及适度轮询检查版本/身份，未保存内容存在时先持久化，不自动切换和重放。

  **验收：** 同一秒内的并发写入也能发现冲突；无草稿时可安全刷新，有草稿时不被覆盖；会话来源限制保持精确；局部图片本机状态不会被误报为整个账号保存失败。旧客户端兼容边界如实记录。

- [x] **D10 · 个人壁纸主动同步与资源服务。依赖 D09。**

  **修改：** [壁纸 Store](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/store/wallpapers.js)、[WallpaperRepo](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/market/WallpaperRepo.vue)、[WallpaperSettings](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/settings/WallpaperSettings.vue)、[共享背景](D:/webenv/www/wp-content/plugins/uptab-nav/assets/wallpaper.js)、[模板](D:/webenv/www/wp-content/plugins/uptab-nav/templates/uptab-nav-page.php)、安装迁移、REST。拟新增 `includes/class-media.php`、`frontend/src/data/wallpaperReferences.js`、`tests/phpunit/test-personal-media.php`。

  **执行：** ①给账号归属、匿名访问、超额、伪 MIME、上传中断和跨设备读取建立用例；②新增插件个人资产表与专用私有存储，限静态 JPG/PNG/WebP 和明确的单文件/总配额；③本机上传旁增加“仅本机/同步到账号”的主动选择；④按引用解析本机 Blob 与认证资产，head 与 Vue 共用规则；⑤图片上传和备份恢复采用文件暂存、校验、数据库提交及失败清理，不能把文件系统当作数据库事务。

  **验收：** 普通账号可上传自己的壁纸并换设备使用，不能读取或删除其他用户资产；未选择上传时不发图片；上传/换图失败保留当前背景。匿名直接请求存储文件不可读；测试环境配置已验证，生产存储要求有安装说明。无需授予订阅者通用媒体库权限。

- [x] **D11 · 完整备份、历史恢复与资源清单。依赖 D08–D10。**

  **修改：** 数据迁移/快照服务、传输/备份 Store、数据设置、本地源、个人媒体服务。拟新增 `frontend/src/transfer/backupPackage.js`、`frontend/src/transfer/RestorePreview.vue`、`tests/phpunit/test-full-backup.php`、`frontend/tests/full-backup.test.js`。ZIP 库如需要，单独评估并记录。

  **执行：** ①先建立全范围 round-trip、schema 1 兼容、600/800 磁贴恢复及缺图样本；②实现 schema 2 和 3.5 的 ZIP/资源引用导出；③将快照扩为完整范围，保留第一轮快照兼容解释；④恢复先验证包内路径、大小、摘要、引用及配额，再暂存图片并原子写数据；⑤提供恢复预览、历史恢复、草稿另存和缺图说明，保留被快照引用的图片。

  **验收：** 桌面、私有库分类、笔记、外观和包含的图片恢复一致；跨实例/账号恢复重映射身份和 ID；未包含资源明确可见；故障不会留下半套数据或误删仍被快照使用的图片。站长整库备份继续说明可利用成熟 WordPress 方案，本轮不开发整站运维平台。

- [x] **D12 · 天气组件。依赖 D09 的设置和状态规则。**

  **新增：** `frontend/src/widgets/weather/index.js`、`WeatherTile.vue`、`WeatherSettings.vue`、`includes/widgets/weather.php`、`tests/phpunit/test-weather-widget.php`、`frontend/tests/weather-widget.test.js`。修改组件公共返回状态契约和必要的外部服务配置说明。

  **执行：** ①确定城市/当前天气/预报/更新时间的统一响应并建缓存故障用例；②实现城市手动查询和选择，不默认请求精确定位；③首个天气适配器优先评估 Open-Meteo，实施前核对当期服务条件、商用条件及稳定性；④设置请求超时、城市级缓存、失败缓存和上次成功结果；⑤按自登记结构接入市场、尺寸和账号设置。

  **验收：** 城市设置跨设备一致；外部接口故障不影响桌面；缓存旧数据标更新时间；没有可用服务配置时显示清楚状态。使用实际适配器完成一次端到端验证，同时自动测试不依赖实时天气变化。

- [x] **D13 · 日历组件。依赖 D09，随后与 D15 联动。**

  **新增：** `frontend/src/widgets/calendar/index.js`、`CalendarTile.vue`、`CalendarWindow.vue`、`frontend/src/data/holidays/2026.json`、`frontend/tests/calendar-widget.test.js`。复用 [农历工具](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/data/lunar.js)，不复制现有倒计时农历表职责。

  **执行：** ①建立月末、闰年、跨年、时区和农历不可用用例；②实现月历、今天、月份切换、农历与节假日；③节假日数据记录官方来源和更新时间，未公布年份明确标记，不猜调休；④接入当天待办数据，在 D15 完成后显示安排与完成状态；⑤尺寸变化和窄屏窗口分别验收。

  **验收：** 日期和月份转换正确；农历不支持时降级且不显示错误日期；没有官方安排的年份不假装已有调休；当天任务能进入对应待办。

- [x] **D14 · 番茄钟组件。依赖 D08、D09。**

  **新增：** `frontend/src/widgets/pomodoro/index.js`、`PomodoroTile.vue`、`PomodoroWindow.vue`、`frontend/src/data/pomodoroStore.js`、`frontend/tests/pomodoro-widget.test.js`。

  **执行：** ①建立后台计时、暂停恢复、刷新及多标签页样本；②用截止时间和累计暂停计算剩余时间，避免依赖后台 `setInterval` 的精度；③提供专注/短休/长休、任务关联和当日完成记录；④设置随账号保存，运行中的计时状态按本设备/标签页协调，避免跨设备同时响铃；⑤声音和通知默认不强制开启，仅由用户主动启用。

  **验收：** 切后台、刷新再回来剩余时间正确；开始/暂停/结束可用；多标签页不重复通知；时长设置保存正常，已有任务可关联。

- [x] **D15 · 待办、笔记和热榜日常体验。依赖 D09、D13、D14。**

  **修改：** 笔记表增量字段、笔记后端/Store、[NoteTile](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/widgets/note/NoteTile.vue)、笔记窗口、[HotTile](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/widgets/hot/HotTile.vue)、[热榜适配器](D:/webenv/www/wp-content/plugins/uptab-nav/includes/widgets/hot.php)、备份格式。拟新增 `frontend/tests/daily-widgets.test.js`、`tests/phpunit/test-todo-metadata.php`。

  **执行：** ①补待办分类、截止日期、归档和桌面勾选用例；②扩展原笔记/待办形态，不另建重复任务系统；③在日历显示当天任务，在番茄钟关联任务；④热榜显示更新时间、刷新/失败和保留旧结果状态；⑤新增字段同时进入保存、草稿、备份、恢复和两种数据源。

  **验收：** 桌面勾选后刷新和换设备仍一致；已完成项可归档查看；截止日期不会受日期字符串时区转换误移一天；热榜失败仅影响本组件。旧笔记数据升级后可继续编辑。

- [x] **D16 · 主题、极简和现有图库体验。依赖 D10、D11。**

  **修改：** [App](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/App.vue)、[时钟](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/top/Clock.vue)、appearance/设置/壁纸 Store、全局/共享壁纸/Dock 样式、模板、后端默认设置和游客默认设置。拟新增 `frontend/tests/theme-and-minimal.test.js`。

  **执行：** ①建立浅/深/跟随系统及极简恢复的用例；②统一桌面、面板、组件、搜索、文件夹与全站 Dock 的主题 token；③使已有深色相关开关实际生效；④按用户复测反馈改为右上角悬停显示图标，进入/退出均在同一位置，也可从设置切换，隐藏展示而不删布局；⑤完善现有站点/本机/账号图库的分类、收藏、尺寸/清晰度标识和裁剪预览，后台仅补此功能所需元数据；⑥主题及图库元数据进入完整备份。

  **验收：** 所有可操作外观选项有效；深浅背景下文字可读；退出极简恢复原桌面；跟随系统能响应变化；已做的首屏恢复、换图失败保留背景和全站 Dock 不回归。内置图片内容仍在第三轮交付。

- [x] **D17 · 新手帮助、搜索增强与用户说明。功能、说明、自动验收与人工复测已完成；502恢复后用户反馈“能打开，流程正常”。**

  **修改：** 搜索框、账号/数据/搜索设置、[引擎设置](D:/webenv/www/wp-content/plugins/uptab-nav/frontend/src/settings/EngineSettings.vue)、菜单和市场入口；拟新增 `frontend/src/onboarding/FirstRun.vue`、`frontend/src/onboarding/presets.js`、`frontend/src/search/history.js`、`frontend/tests/onboarding-search.test.js`、`docs/user-guide.md`。

  **执行：** ①按用户复测反馈取消首次自动引导，验证新访客直接进入桌面；②提供少量办公/学习/开发初始桌面选择、右键提示、触屏菜单和从设置主动打开的帮助，不强制登录；③补拼音/首拼、快捷键说明和可关闭/清空的本地搜索历史，字典按需加载；④补本地简单算式、可配置的在线联想和快捷翻译，外部能力默认关闭且明确来源，未配置不显示可执行入口，不使用 `eval` 或任意 URL 代理；⑤写清游客/账号/图片/备份范围及浏览器设为启动页教程；⑥完成一组用户任务观察并记录实际反馈，不开发行为追踪平台。

  **验收：** 新用户可完成添加/导入/搜索/登录迁移；拼音能定位中文书签；历史可清空且身份隔离；未启用外部联想时输入不外发；管理员诊断与普通用户提示分开。付费、流量或留存没有数据时不填虚构结果。

实际实施、环境限制与回归结果见 [第二轮验收](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round2-acceptance.md)。D17 实际用户复测已完成；后续 D18–D20 也已完成，见本文件第三轮执行记录。

**第二轮完成条件：** D08–D17 全部验收，第一轮和原有回归保持通过；草稿、版本、任务字段、图片及 schema 2 的升级/恢复矩阵完整。保存 `docs/round2-acceptance.md`，记录外部服务实际配置和当前不可用环境，不把未连通的功能写成已通过。

### 第三轮：仅做用户指定三项

- [x] **D18 · 轻量 Chrome/Edge 扩展。依赖第二轮稳定的收藏、会话和状态流程。**

  **拟新增：** 插件根目录下 `browser-extension/manifest.json`、`browser-extension/newtab.html`、`browser-extension/newtab.js`、`browser-extension/options.html`、`browser-extension/options.js`、`browser-extension/popup.html`、`browser-extension/popup.js`、`browser-extension/background.js`、`browser-extension/collect-bridge.js` 和 `browser-extension/icons/` 中的扩展图标；前端 `frontend/src/extension/CollectIntent.vue` 和 Store 中的收集意图处理；`tests/browser/extension.mjs`、`docs/extension-install.md`。

  **执行：** ①写新标签页重定向、地址校验、收藏确认、非目标站点消息和重复提交用例；②Manifest V3 的新标签页先读取用户配置的导航地址，未设置时显示配置入口；③工具栏读取当前标签页标题/网址，打开所配置的导航页并预填收藏面板；④用户在导航页选择目标并确认，复用该页面自身的真实登录/游客保存，不向扩展返回 cookie、密码或 nonce；⑤增加最小权限、消息约束、结果核对、安装教程和独立扩展包。

  **明确实现方式：** 默认采用导航页同源保存桥接，不新增跨域通用登录 API。后台将短期收藏意图保存在扩展 session storage，并绑定随机请求 ID、所打开标签页 ID、精确站点来源和过期时间；URL 中只带请求 ID，不放待收藏网址和认证信息。按用户配置请求该来源的可选权限，桥接脚本仅注入指定导航页；页面侧仍只预填，最终保存需要用户确认。

  **权限范围：** `storage`、`activeTab`、确有必要的 `scripting` 及用户所配置站点的可选来源权限。不默认申请浏览器全部书签、浏览历史或所有站点的实际授权；不加载远程脚本，不扩大现有 session 来源白名单。生产导航地址使用 HTTPS，本地开发地址可单独允许。

  **验收：** Chrome、Edge 新标签页进入正确导航；收藏可投放指定位置，游客不自动上传；其他站点/其他标签页/过期意图不能取走数据；结果未知先核对不重复创建。扩展 ZIP 与 WordPress 插件 ZIP 分开，当前轮次交付安装包与说明，不包含商店上架工作。

- [x] **D19 · 插件自带、安装即用的壁纸库。依赖 D10、D16。**

  **拟新增：** `assets/wallpapers/manifest.json`、`assets/wallpapers/full/`、`assets/wallpapers/thumbs/`、`assets/wallpapers/LICENSES.md`、`includes/class-builtin-wallpapers.php`、`frontend/tests/builtin-wallpapers.test.js`、`tests/phpunit/test-builtin-wallpapers.php`。修改目录服务、壁纸市场/设置/Store、引用解析器、模板首屏与打包校验。

  **执行：** ①确定稳定 ID、分类、尺寸、缩略图、来源/许可字段并建离线样本；②首版提供 12 张静态壁纸，覆盖抽象、自然、城市和极简四类，使用许可明确可再分发或自行制作的资源并保留记录；③合并为“内置/站点图库/我的上传”来源，游客与登录用户均可选；④沿用分类、收藏、随机切换、应用/下载和资源解析；⑤升级时保留稳定 ID，不重置用户壁纸；⑥验证插件包真实包含图片和清单。

  **目录样例：**

  ```json
  {
    "schema": 1,
    "items": [{
      "id": "uptab-abstract-001",
      "title": "示例标题",
      "category": "abstract",
      "full": "full/abstract-001.webp",
      "thumb": "thumbs/abstract-001.webp",
      "width": 2560,
      "height": 1440,
      "license": "对应 LICENSES.md 中的资源条目"
    }]
  }
  ```

  **验收：** 新装站点无需管理员上传即可浏览并应用全部内置图片；断开外部网络仍可从已部署插件资源读取；缩略图懒加载，不把所有大图预载到 head；更换失败保留原背景；旧上传和账号图片继续可用。资源包以质量和体积实测校验，首版壁纸资源目标不超过 12 MiB。视频壁纸、在线无限图库和动态下载服务不在本轮。

- [x] **D20 · 前端设置信息架构与布局优化。依赖 D19，并覆盖前三轮全部设置。**

  **修改：** 设置面板及账号、图标、搜索、引擎、Dock、时钟、热榜、壁纸、数据和其他设置页；新组件设置；主题样式。拟新增 `frontend/src/settings/definitions.js`、`SettingField.vue`、`SettingsSearch.vue`、`frontend/tests/settings-layout.test.js`、`tests/browser/round3.mjs`。

  **执行：** ①清点全部已生效字段和旧设置分区 ID，建立查找/保存/重置回归清单；②按“账号与数据/桌面与外观/搜索与效率/内容与帮助”组织导航，保留旧 ID 的兼容映射；③字段元数据统一键名、名称、别名、帮助、类型、范围和依赖，默认值仍以现有后端/游客默认契约为准；④实现搜索具体设置后定位并高亮，完善滑块/开关行、分组间距、预览与保存状态；⑤支持单项/分组重置，说明影响且不误删书签或图片；⑥统一桌面双栏、窄屏单列返回、焦点及键盘路径。

  **验收：** 搜索“圆角”“壁纸”“导入”等能到具体字段/操作；原有及新增选项均可找到并生效；存储失败、无权限、需登录和冲突仍有反馈；390/768/1366/1440px 布局可用；重置外观不会清空桌面；全站 Dock 的同名设置仍一致。此项只优化前端设置，不变成通用后台运营中心。

**第三轮完成条件：** 仅 D18–D20 及其必要支撑交付；插件与扩展可分别安装；内置图库资源/许可齐全；设置完整清单、首屏背景与全部既有流程回归通过。保存 `docs/round3-acceptance.md`，记录 Chrome/Edge 实测版本及扩展权限。

## 5. 测试、构建和每轮交付

### 5.1 每项的执行方式

先做能验证实际数据、权限或交互行为的最小用例，再实现并运行相关测试。文字、布局等低影响调整优先使用已有浏览器验收，不给每个样式值编写镜像测试。每项记录改动、迁移、运行命令、结果和未覆盖内容。

涉及批量写入、账号、媒体、版本、恢复的任务必须有真实 WordPress 集成验证。修改前端后运行生产构建及产物校验；每轮收尾运行整套回归，不因没有新疑点反复扩测。

### 5.2 当前已有命令

PowerShell 示例路径采用本机已有环境；执行前先验证路径、独立测试库和 fixture 可用，不能只复制命令就宣称验收通过。

```powershell
Set-Location 'D:/webenv/www/wp-content/plugins/uptab-nav/frontend'
npm test
npm run build
npm run verify:dist
```

期望：相关用例及全套前端通过；构建成功；清单一致且全部资源存在。个别任务先用 `npm test -- tests/对应文件.test.js` 运行已建立的目标用例。

```powershell
Set-Location 'D:/webenv/www/wp-content/plugins/uptab-nav'
$env:WP_TESTS_DIR = 'D:/webenv/tmp/uptab-nav-tests/wordpress-develop-7.1.3/tests/phpunit'
$env:UPTAB_WP_TESTS_CONFIG = 'D:/webenv/tmp/uptab-nav-tests/wp-tests-config.php'
$uptabPhp = 'D:/webenv/php/8.3.36/php.exe'
$uptabComposer = 'D:/webenv/tmp/uptab-nav-tests/composer.phar'
& $uptabPhp $uptabComposer run test:integration
```

期望：主环境后端用例通过，无异常残留数据。主环境与最低 WordPress 6.0/PHP 7.4 环境按 [测试说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/testing.md)顺序执行，不能共享同一可丢弃库并发重装。

```powershell
Set-Location 'D:/webenv/www/wp-content/plugins/uptab-nav/frontend'
$env:UPTAB_TEST_SITE_URL = 'http://uptab.test:8898'
$env:UPTAB_TEST_FIXTURE_PATH = 'D:/webenv/tmp/uptab-nav-tests/browser-fixture.json'
npm run test:browser:phase4
npm run test:browser:wallpaper
```

期望：现有生产构建流程、身份/数据隔离和首屏背景回归通过。运行后端重装用例后，先重新生成浏览器 fixture，再运行浏览器用例。

### 5.3 新增验收入口

执行对应轮次时在 `frontend/package.json` 增加以下脚本，创建之前不能当成当前可用命令：

| 新脚本 | 实现文件 | 必测内容 |
|---|---|---|
| `test:browser:round1` | `tests/browser/round1.mjs` | 私有库/搜索/HTML/合并/快照/迁移/触屏及两种 REST 地址 |
| `test:browser:round2` | `tests/browser/round2.mjs` | 草稿刷新/账号切换/双客户端冲突/完整恢复/图片归属/组件/主题 |
| `test:browser:extension` | `tests/browser/extension.mjs` | 临时扩展配置目录、Chrome/Edge、指定来源桥接、用户确认、结果未知 |
| `test:browser:round3` | `tests/browser/round3.mjs` | 内置图库新装/升级/缺图/首屏/下载、设置字段查找和多尺寸布局 |

扩展测试使用临时浏览器 profile 和隔离站点，不能拿用户日常浏览器资料目录作测试数据。新接口场景都覆盖游客/普通账号/其他账号、存储失败、登录失效、响应丢失、配额及版本变化；外部服务自动测试使用固定响应，另记录实际服务连通检查。

### 5.4 每轮必须留下的材料

- 对应轮次验收说明和结构化浏览器结果；所有通过/失败/未验证状态按实际填写。
- 新增表、字段、IndexedDB、格式和资源引用的迁移说明；旧版本数据升级及恢复证据。
- 构建和安装包清单；每轮有可安装 WordPress 包，第三轮另有扩展包。运行包不包含 node_modules、vendor、测试凭据、源码快照或临时数据库。
- 更新 README、用户说明、数据源契约、模块边界与恢复范围。新增表/媒体文件纳入卸载“保留/明确清除”策略，不能误删主题数据；随包内置图片与个人存储分开处理。
- 记录实际支持浏览器、移动真机和最低版本组合；没有覆盖的环境不能填为通过。

## 6. 依赖、状态与后续接手入口

```text
D00 → D01 → D02 → D03
              └→ D04 → D05 → D06
第一轮界面与数据流程完成 → D07 → 第一轮验收
第一轮验收 → D08 → D09 → D10 → D11
                         ├→ D12 天气
                         ├→ D13 日历 → D15 待办/热榜
                         └→ D14 番茄钟 ↗
D10/D11 → D16 主题与图库体验
D03/D11–D16 → D17 帮助与搜索增强 → 第二轮验收
第二轮验收 → D18 轻量扩展
           → D19 内置壁纸 → D20 设置布局 → 第三轮验收
```

同一批数据迁移、契约和后端测试库工作顺序执行；图中分支表示依赖关系，不表示本文件要求启动并行代理。

本计划已按 D00、D01–D07、D08–D17、D18–D20 顺序实施。各轮实际修改、验证结果和恢复材料位置见下方执行记录；未覆盖环境保留未验证状态。后续维护从当前 0.4.0 与第三轮验收记录接手。

本文件规定三轮开发范围和执行路径。三轮功能、增量迁移、构建及安装包均已交付，扩展与 WordPress 插件分别打包，内置壁纸随插件安装。


## 第一轮实际执行记录（2026-10-30）

D00–D07 逐项结果、实际模块、恢复材料、测试版本和未测环境见 [round1-acceptance.md](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-acceptance.md)。前端132项、主/最低组合后端117项594断言、第一轮50项浏览器检查及全部原有回归通过。安装包位于 [uptab-nav-0.2.0.zip](D:/webenv/www/wp-content/plugins/uptab-nav/release/uptab-nav-0.2.0.zip)。当轮交付止于 D07，后续两轮结果见下方记录。

## 第二轮实际执行记录（2026-10-30）

D08–D17 已完成，逐项结果、迁移和实测边界见 [round2-acceptance.md](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round2-acceptance.md)。用户复测确认“能打开，流程正常”。后续 0.3.1 取消自动引导，补右上角悬停极简入口，并修正搜索聚焦配色；第三轮保留这些修正。

## 第三轮实际执行记录（2026-10-30）

D18–D20 已完成，版本 0.4.0。交付独立 Chrome/Edge Manifest V3 扩展、12 张随插件提供的原创 CC0 壁纸和四组前端设置导航；设置支持具体字段/操作搜索定位、单项/分组安全重置及保存反馈。

前端 31 文件、160 测试通过；WordPress 7.1.3/PHP 8.3.36 与 WordPress 6.0/PHP 7.4.33 各 129 测试、701 断言通过；浏览器共 220 项检查通过，扩展实测 Chrome 156.0.8078.49、Edge 151.0.4129.101。内置原图和缩略图合计 699,980 字节，构建、目录、许可及安装包校验通过。详情与实测边界见 [round3-acceptance.md](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-acceptance.md)，结构化汇总见 [round3-verification.json](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-verification.json)。

分别安装 [uptab-nav-0.4.0.zip](D:/webenv/www/wp-content/plugins/uptab-nav/release/uptab-nav-0.4.0.zip) 与 [uptab-nav-extension-0.4.0.zip](D:/webenv/www/wp-content/plugins/uptab-nav/release/uptab-nav-extension-0.4.0.zip)；扩展步骤见 [extension-install.md](D:/webenv/www/wp-content/plugins/uptab-nav/docs/extension-install.md)。源码恢复点位于 `D:/webenv/tmp/uptab-nav-tests/round3-source-before.zip`，附 304 文件 SHA256 清单。
