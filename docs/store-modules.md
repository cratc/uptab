# Store 模块边界

阶段 3（2026-10-30）完成 T11、T12。此次拆分保留前端 `store.js` 的 119 个命名导出及后端 `Uptab_Nav_Store` 的 38 个公开方法签名；组件、REST 路由、数据表和导出格式沿用原约定。

## 前端

`frontend/src/store.js` 创建应用唯一的 Store 实例，注册拖拽处理器并转出原有 API。`store/createStore.js` 负责装配，`store/state.js` 提供每个实例的响应式状态。业务模块是工厂函数，只接受所需的状态、运行上下文和协作函数，不互相导入，也不反向导入门面。

| 模块 | 职责与依赖 |
| --- | --- |
| `session.js` | 会话探测、数据源切换、初始化；调用设置/笔记的重置接口、页签定位和本地壁纸加载 |
| `sync.js` | 错误分类、身份失效、重试资格和队列、轻提示；业务模块统一调用 `queueRetry` / `clearFailure` |
| `settings.js` | 设置与重置、串行版本保存；定时器、待保存请求和版本号留在模块内部 |
| `pages.js` | 页签增删改序、当前页、滚动位置与本机记忆 |
| `selectors.js` | 共享状态中的磁贴查找，供笔记和磁贴模块使用，避免双向依赖 |
| `notes.js` | 笔记窗口、读取、草稿与保存；通过 `resetNoteJobs` / `forgetNoteJob` / `touchNotes` 管理内部任务和读取版本 |
| `items.js` | 磁贴、文件夹、拖拽和自由布局、删除快照、撤销；通过笔记接口清理关联任务 |
| `wallpapers.js` | 公共图库、本地壁纸及对象 URL；通过设置模块保存当前壁纸 |
| `widgets.js` | 组件创建、配置、运行数据和热榜来源；复用磁贴及设置接口 |
| `market.js` | 网站市场分页、面板及私有书签库提交 |
| `transfer.js` | 导入导出；覆盖成功后替换页面数据、失效旧数据任务并清理笔记任务 |
| `ui.js` / `appearance.js` | 链接、菜单、确认框；设置派生的 CSS 和 Dock 外观 |

运行上下文仅共享当前 API、两种数据源引用、`dataEpoch` 和 `sessionEpoch`。两个版本号保留原来的不同含义：覆盖导入使内容操作失效，但保留设置保存；身份改变则使两者失效。设置和笔记的任务表没有搬到通用全局对象中。

可以注入数据源独立创建实例，也可以直接测试业务工厂。实例之间不共享设置定时器、笔记任务或失败队列；注入的数据源若自身共享存储，存储仍按数据源的约定工作。应用使用原有单例数据源和统一的 REST 会话配置，没有新增多账号同时操作能力。

`createStore()` 返回的内部 `dispose()` 用于实例生命周期清理：停止 Vue 监听、清除设置/提示定时器、释放本地壁纸对象 URL，使版本化保存的迟到响应失效。它不是组件门面的新增公开 API，也不承诺取消已经发出的网络请求。

磁贴的拖拽、文件夹、删除和撤销暂时保留在同一模块，因为它们共同维护排序、快照与返回补丁。此次没有继续拆碎这些相互关联的操作。自由布局继续按已有槽位调整顺序，保留原有空隙。

## 后端

`includes/class-store.php` 作为显式静态门面，负责加载业务类并逐个委派公开方法。`uptab-nav.php` 仍通过该文件加载数据层，直接加载 Store 的内部调用也保持有效。没有引入自动加载器、继承层级或动态 `__callStatic`。

| 类 / 文件 | 职责 |
| --- | --- |
| `Uptab_Nav_Store_Context` / `class-store-context.php` | 表名白名单、配额、事务工具、用户归属、字段规范化、关联行查询与排序 |
| `Uptab_Nav_Pages` / `class-pages.php` | 页签与默认页，以及页签写入和关联删除 |
| `Uptab_Nav_Items` / `class-items.php` | 磁贴、文件夹、布局、删除快照、恢复及恢复回执 |
| `Uptab_Nav_Notes` / `class-notes.php` | 笔记 CRUD 与笔记组件归属检查 |
| `Uptab_Nav_Settings` / `class-settings.php` | 默认设置、用户设置及游客 Dock 预设 |
| `Uptab_Nav_Data_Transfer` / `class-data-transfer.php` | 导入校验、导出和完整数据替换 |
| `Uptab_Nav_Catalog` / `class-catalog.php` | 公共壁纸、热榜来源与私有书签库 |

跨业务共享的底层方法在 Context 中集中维护；仅供跨类协作的方法标记为内部 API，组件和 REST 不直接调用它们。各业务自己的写入实现仍为私有方法。Context 不依赖业务类或门面，业务类不反向调用门面。

事务边界保持如下：

- 常规页签、磁贴、文件夹、布局、笔记和设置写入，由业务公开方法调用 `Context::atomic_write()`，检查 InnoDB、锁定用户、执行私有写入、提交或回滚。底层查询、排序和笔记清理不另开事务。
- 磁贴删除、删除恢复和覆盖导入保留各自原有的事务协调流程。恢复负责把磁贴、笔记和回执一起提交；导入负责把完整引用校验与三类数据替换放在原有边界内，不串接会独立提交的 CRUD 方法。
- 用户归属继续由数据层查询的 `user_id` 以及共享的归属函数核对；REST 的 nonce 和权限校验继续生效。

没有数据库迁移、schema 升级或数据重导要求。去除委派目标名称差异后，原有 86 个后端方法的语法树正文一致；前端除数据源引用和设置/笔记重置接口外，原有函数正文保持一致。

## 验证

每迁移一个前端业务模块都运行原有 100 项回归和生产构建；每迁移一个后端模块都运行原有 102 项集成测试。新增 `frontend/tests/store-modules.test.js` 的 9 项业务测试覆盖实例保存隔离、相同笔记 ID 的任务隔离、实例清理、文件夹换页、子项移出、Dock 复制、拖拽失败重试、合并/解散、自由布局和壁纸设置协作。

最终版本、浏览器记录、最低版本验证与运行命令见 [testing.md](testing.md)。阶段 4 已完成 README 对齐和最终验收，未改变上述模块边界或生产代码。

## 0.2.0 第一轮增量边界

- `store/bookmarks.js` 管理身份内私有库调用、分页读取和独立投放；异步结果按 source + dataEpoch + user 校验。
- `store/bulk.js` 管理 HTML/JSON、迁移、快照预览、提交与回执核对。未知操作描述先写 IndexedDB，再发送；刷新后恢复查询入口，不自动重放。
- `data/browserDb.js` 是 IndexedDB v2 的唯一封装，wallpapers/snapshots/pending 共用迁移与事务完成信号。`localUserlib.js` / `localBulk.js` 通过 localSource 的单文档写队列提交。
- `transfer/bookmarkHtml.js` 只用 token 解析输入；`importPlan.js` 是本地共享预览/提交规划；`search/index.js` 增量维护桌面索引，私有库搜索跨分页读取。
- `class-operations.php` 在同用户锁及事务内校验摘要、版本、业务写入和回执；`class-bulk-data.php` 重校验引用/配额并提交；`class-snapshots.php` 负责有范围的5份恢复点。
- `class-userlib.php` 管理账号归属与分类树；`class-development-rest.php` 接入原登录/nonce检查。`class-store-context.php` 支持同用户嵌套事务，按业务指纹更新单调 revision，读取失败不能提交半份结果。
- 原 `class-store.php` 门面、旧 schema1 transfer、共享 Dock 与壁纸仍被复用。跨刷新笔记草稿、完整外观/图片备份、普通编辑冲突和扩展尚属后续轮次。
# 第二轮新增模块

`recovery.js` 负责身份/版本巡检、草稿恢复/单份下载/采用服务器版及回执核对；`backup.js` 负责 schema2 ZIP 预览、图片暂存、完整恢复与待核对记录。`draftStore.js`、`pendingStore.js`、`pomodoroStore.js` 和 `wallpaperStore.js` 统一通过 browserDb 访问 IndexedDB，事务完成后确认。

`class-sync.php` 扩展普通 REST 写入的 revision 与回执；`class-media.php` 管理当前账号专用图片与认证读取；`class-full-backup.php` 重用 Bulk/Snapshots/Operations 完整恢复，引用在实例/账号之间重映射。Store Context 的提交/回滚回调确保文件清理跟随最外层事务结果。

天气、日历和番茄钟仍使用 widgets 自登记。共享 wallpaper.js/theme.js/Dock CSS 负责 head 和 Vue 一致的外观。会话重载期间界面 inert，完整恢复在数据和图片读取结束后才关闭预览，避免后续用户操作被迟到的 bootstrap 覆盖。

以下原有模块说明仍用于理解既有职责；各阶段限制以 [第二轮验收](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round2-acceptance.md) 为准。

# 第三轮模块增量

- `settings/definitions.js` 登记 73 个原默认字段、8 个操作入口、四组导航及旧分区映射；SettingsSearch 与 SettingField 负责搜索定位、说明及单项重置，业务仍调用 settings Store。
- `store/settings.js` 新增受字段白名单限制的 resetSettingKeys，原保存队列、草稿、版本与失败处理保持原路径。重置不触及书签、笔记、图片或用户集合。
- `extension/CollectIntent.vue` 处理页面同源意图、预览、确认及未知回执查询；`extension/intent.js` 校验与构建请求。bookmarkCall 继续负责真实账号/游客数据源和身份变化校验。
- `includes/class-builtin-wallpapers.php` 读取随包静态目录、验证路径、提供稳定 ref 映射。REST、模板首屏、wallpaper Store 和 Gallery 共用该目录；不写管理员图库表或个人媒体目录。
- `browser-extension/` 独立打包，Manifest V3 后台拥有短期 session 意图，桥接只注入指定站点/标签页，不访问页面认证。

