# 游客与登录数据源契约

更新：2026-10-30，0.2.0 第一轮 D01–D07。

`frontend/src/store.js` 保留组件使用的导出门面，`store/createStore.js` 装配业务模块，`store/session.js` 在启动时探测身份并选择 `api.js` 或 `data/localSource.js`。前者访问当前 WordPress 用户的数据，后者保存当前浏览器的游客数据。身份探测只切换数据源，不自动迁移游客内容。服务端从登录会话取得用户 ID，不信任客户端传入的归属。完整边界见 [模块说明](store-modules.md)。

探测和公开读取不发送旧 nonce；认证请求使用探测后更新的 nonce。两条 session 路由校验来源并禁止缓存，游客不获得用户 nonce。探测失败时沿用 HTML 初始身份；没有定时后台身份探测，换账号后需重新加载页面。认证失败保留当前页面草稿并停止普通重试，刷新或重新登录前应自行复制必要正文。

## 实体与返回结构

运行时 ID 是非零整数：登录模式为正数，游客模式为负数。`parent_id = 0` 表示顶层，Dock 的 `page_id = 0`；导出文件使用列表下标表达关系，不携带实体 ID。跨模式比较允许 ID、生成时间和用户信息不同。

| 实体 | 完整读取结构 |
| --- | --- |
| Page | `{ id, title, icon, order }` |
| Item | `{ id, page_id, parent_id, zone, kind, source, site_id, title, url, icon, w, h, pos_x, pos_y, sort_order, payload, desc, dead }` |
| Note | `{ id, item_id, title, content, type, checked, sort_order }` |
| Settings | 以默认设置为准的已知键，值为布尔、整数或字符串；忽略未知键 |

`zone` 为 `grid` / `dock`，`kind` 为 `bookmark` / `folder` / `widget`，`source` 为 `private` / `library`。笔记 `type` 为 `note` / `todo`，接口的 `checked` 为布尔值。`w` 支持 1、2、4，`h` 支持 1、2；未定位的坐标为 -1。

| 方法 | 成功结果 |
| --- | --- |
| `bootstrap()` | `{ user, version, revision, pages, settings, defaults, limits, items, dock, library }`；`items` 包含所有页签的网格磁贴及文件夹子项 |
| `pages()` | `Page[]` |
| `saveSettings(data)` | `{ settings }`，返回规范化后的完整设置 |
| `createItem(data)` / `updateItem(id, data)` | `{ item }` |
| `itemSnapshot(id)` | `{ items, notes }`，包含文件夹子项及关联正文 |
| `deleteItem(id)` | `{ removed, ... }`，`removed` 是已删除的 ID 列表 |
| `restoreItems({ items, notes, request_id? })` | `{ items, notes, restored }`；`restored` 为旧 ID 到恢复后 ID 的映射 |
| `moveItem(id, data)` | `{ item, items, removed? }`，包含移动的文件夹子项和受影响分组 |
| `layoutItems(data)` / `placeItem(id, data)` | `{ items }`，返回位置变更 |
| `createFolder(data)` | `{ folder, items, ... }` |
| `dissolveFolder(id)` | `{ items, removed }` |
| `createPage(data)` / `updatePage(id, data)` | `{ page, pages }`；更新时 `page` 可只包含改动字段，`pages` 是完整列表 |
| `deletePage(id)` | `{ pages, removed }` |
| `movePage(id, dir)` | `{ pages }`，`dir` 为 `up` / `down` |
| `notes(itemId)` | `{ notes }` |
| `createNote(data)` / `updateNote(id, data)` | `{ note }` |
| `deleteNote(id)` | `{ id }` |
| `importData(data)` | `{ pages, items, dock, imported }`；`imported` 包含实际保存的 `pages/items/notes` 数量 |
| `exportData()` | 下述 schema 1 文件 |

磁贴写操作中的 `items` 通常是需要按 ID 合并的变更集合，不能当作整面墙替换。初始化和导入返回完整墙面。合法空列表返回 `[]`；空墙刷新后仍为空，不重新填充预设。

## 字段规范化

- 页签标题最多 40 字，磁贴和笔记标题最多 160 字；单行字段去标签和首尾空白。页签图标只保留小写字母、数字、下划线和连字符，最多 32 字符。
- 书签及文件夹 `payload` 为 `{ mode, glyph, color, margin, desc }`。`mode` 支持 `icon/text/upload`，无文字的 text 模式回退为 icon；`glyph` 最多两个 Unicode 字符，`margin` 为 0–40，`color` 为合法的三位/六位十六进制颜色或空串，描述最多 200 字。
- 组件 `payload` 为 `{ widget_type, config }`。类型转小写并限定为 1–32 位字母、数字或下划线；`config` 只保留符合相同命名规则的键及标量值，字符串最多 300 字。空配置在 JSON 中保持 `{}`。
- 笔记正文最多 20000 字，统一换行、移除控制字符并去首尾空白，保留 Markdown 正文。只有 `widget_type = note` 的组件能拥有笔记；存在正文时不能通过更改组件类型使笔记失去入口。
- 设置按默认值的标量类型转换；例如 `"0"` 转为 false，`"90.8"` 转为整数 90。以成功响应中的规范化值为准。
- 游客加载既有磁贴时补齐返回字段，不在读取阶段覆盖原始存储；下一次成功写入才保存规范化结果。

公共库书签在添加时复制标题、网址、图标和描述，之后保存为用户自己的数据。登录数据源添加时按 `site_id` 核实共享库；游客使用界面提供的公开卡片内容。已保存字段不会被源站后续修改覆盖，来源撤下不会将副本标为失效；旧数据缺失标题、网址或图标时兼容回读补空，但不落库。公共库读取、网站信息抓取和媒体上传的能力不完全相同：游客没有服务端抓取、媒体库上传或服务端私有库写入权限；游客私有库写在本机；登录用户的媒体上传仍受 WordPress `upload_files` 权限约束。

## 排序、引用与配额

页签按 `order` 排列；磁贴在同页、同区域、同父级内按 `sort_order` 排列，相同时按创建顺序稳定排序；笔记按所属组件、`sort_order` 和创建顺序排列。游客负 ID 使用绝对值对应创建顺序。移动、合并、解散时更新受影响的磁贴分组，排序连续。

文件夹只容纳同页网格书签，不允许嵌套、循环或组件子项。文件夹换页时携带子项；移出最后一个子项会删除空文件夹；主动解散将子项插入原文件夹位置。Dock 是全局书签分组，不容纳文件夹和组件。删除页签会删除该页磁贴与正文，保留 Dock；至少保留一个页签。

| 配额键 | 默认值 | 计数范围 |
| --- | ---: | --- |
| `pages` | 12 | 当前数据源全部页签 |
| `items` | 800 | 网格、Dock、文件夹及其子项、组件总数 |
| `folders` | 80 | 文件夹数 |
| `widgets` | 40 | 组件数 |
| `dock` | 16 | Dock 书签数，创建和移入均检查 |
| `notes` | 200 | 所有组件中的笔记及待办总数 |
| `import` | 500 | 单次覆盖导入的磁贴总数，还需满足其他配额 |

运行时以服务端配置的 `limits` 为准；游客从公开 preset 获取，无法读取时使用同值的本地默认值。创建、导入和恢复均检查适用配额，恢复不会绕过组件、文件夹或笔记上限。登录模式的配额检查与写入在同一用户锁内执行。

## 导入、导出与原子性

导出结构：

```json
{
  "format": "uptab-nav",
  "schema": 1,
  "exported_at": "2026-10-30 12:00:00",
  "pages": [{ "title": "主页", "icon": "home", "sort_order": 0 }],
  "items": [],
  "notes": []
}
```

每个导出磁贴以 `page_index` 指向页签，以 `parent_index` 指向父磁贴；-1 表示没有父级。每条笔记以 `item_index` 指向笔记组件。下标必须为整数且引用存在；文件里的父级可以排在子项后面。文件夹和组件 payload 在创建、读取及再次导出时保持相同形状。

导入先检查格式、版本、列表/字段类型、所有引用和配额，再替换当前数据。页签列表不能为空，磁贴和笔记允许为空。外观设置、壁纸文件和私有书签库不在覆盖范围内。恢复快照另行检查原页签、父级归属、组件类型、重复 ID 与笔记所属关系。

游客的结构化写操作串行执行，在 `localStorage.setItem` 成功后才 resolve；失败时回退整份内存和序号，保留原有存储。读取存储受阻或 JSON 损坏时显示错误，不用预设覆盖原内容。

登录模式检查事务开始、关联删除/插入/更新、结果读取及提交。关联写入失败会回滚；提交或回滚结果无法确认时须核对实际数据。新表指定 InnoDB，数据库版本为 1.0.5。已有非事务表不会自动转换：页签、磁贴、笔记与 WordPress 用户表必须为 InnoDB；设置及恢复回执还要求用户元数据表支持事务，否则写入返回 `uptab_transactions_required`。

## 错误与保存状态

数据源失败时 reject，前端统一为 `ApiError`：`message/status/code/category/outcome/retryable`。WordPress 错误通过 `{ code, message, data: { status, outcome? } }` 传递。成功响应缺少必要结构或实体 ID 时按结果未知处理，不能凭 HTTP 200 提示保存成功。

| 分类 | 示例 | 默认处理 |
| --- | --- | --- |
| `auth` | 401、`rest_cookie_invalid_nonce` | 保留页面草稿，停止普通重试，提示重新登录 |
| `permission` | 其他 403 | 核对权限 |
| `input` | 非法引用、缺少字段、配额、业务 404 | 修改输入或核对当前数据，不自动重放 |
| `storage` | `uptab_local_storage_failed` | 保留输入，释放浏览器空间后可重试适用操作 |
| `configuration` | 非事务表、REST 地址不可用 | 修复环境，不循环重试 |
| `transient` | 网络错误、429、服务端写入错误 | 再按操作语义决定是否可重试 |

明确失败为 `failed`；批量删除有成功项和未完成项时记录 `partial`；网络中断、无效响应或无法确认的提交为 `unknown`。没有明确失败证据的远端 5xx 也按 unknown 处理。设置与笔记另有 `pending/saving/success` 状态。

设置保存串行提交，并在当前请求结束后保存期间新增的版本；旧响应只更新期间未被编辑的字段。笔记草稿在切换笔记或关闭窗口后保留，保存成功只清除已确认的版本。旧读取和旧保存响应不能覆盖更新的正文；较新的手动保存成功会清除旧失败任务。

## 重试规则与边界

| 操作 | 规则 |
| --- | --- |
| 设置、笔记、磁贴的固定目标更新 | 适用错误可重试；使用最新草稿或原目标值，勾选重试不再取反 |
| 批量删除 | 只继续未确认完成的项目；已完成项仍可撤销，仅明确的业务不存在结果可确认已删除 |
| 普通创建（磁贴、页签、笔记、文件夹） | 明确失败时允许重试；结果未知时禁用队列重放，并阻止相同参数再次提交，先读取当前数据再由用户决定 |
| 覆盖导入、相对页签移动 | 失败队列不自动执行；核对结果后由用户重新操作，避免旧任务覆盖后续修改或再次移动 |
| 删除撤销 | 登录使用稳定 `request_id` 复用恢复回执；游客复用原负 ID，已恢复项不重复插入 |

相同的在途非幂等请求共用 Promise。成功读取完整 bootstrap 后解除该页面的未知创建拦截，以便用户核对后重新决定；这不是服务端通用幂等协议。恢复回执每用户最多 20 条、有效期 24 小时，仅保存 ID 和摘要；过期或被淘汰后不承诺去重。

重试任务绑定数据源、用户和当前数据版本。身份切换会清理旧用户状态；成功覆盖导入会使旧墙面任务及草稿失效。重试返回 false/null 不能清除失败项；还有未保存的草稿或设置时不提示“已全部同步”。忽略提示只移除失败记录，不表示已保存。

草稿、撤销记录和失败队列目前保存在当前页面内存，**不会跨刷新恢复**；重新登录或刷新前应先保留必要正文。游客多标签页并发编辑、多个设备之间的冲突合并和通用离线任务持久化不在本阶段保证范围内。

## 契约验证

共享输入与预期字段位于 `tests/fixtures/data-source-contract.json`，两端用例分别为 `frontend/tests/data-source-contract.test.js` 和 `tests/phpunit/test-data-source-contract.php`。新增业务字段时应同步更新两种实现、共享夹具及对应断言。

导入非法输入使用 `tests/fixtures/import-cases.json`；写入故障、响应丢失、旧响应覆盖及本地存储失败由专项单元/集成测试覆盖。生产构建下的真实浏览器结果与运行命令见 [测试说明](testing.md)。

## 第一轮新增契约

共享夹具：[round1-contract.json](D:/webenv/www/wp-content/plugins/uptab-nav/tests/fixtures/round1-contract.json)，由前端和 WordPress 集成用例共同验证。既有 schema 1 覆盖入口只替换桌面/Dock/笔记；新批量入口可带可选 `userlib = { categories, items }`，分类使用 `parent_index`（顶层 -1），书签使用 `category_index`（未分类 -1）。不接受用户归属、凭据或版本写回指令。

| 数据源方法 | 路由和成功结果 |
| --- | --- |
| `userlib({search,category_id,page,per_page})` | GET `/userlib` → `{items,categories,total,page,pages}`；category_id=-1 全部、0 未分类，per_page 1–100 默认30 |
| `submitUserlib(data)` / `updateUserlib(id,data)` / `deleteUserlib(id)` | POST `/userlib`、POST/DELETE `/userlib/<id>` → `{item,revision}` |
| `saveUserlibCategory(id,data)` / `deleteUserlibCategory(id)` | POST 分类集合/单项、DELETE 分类单项 → `{item,revision}`；GET 集合返回 `{categories}`，GET 单项返回 `{item}` |
| `previewData(request)` | POST `/data/preview` → `{revision,counts,scope}`，不修改业务版本 |
| `commitData(request)` / `migrateData(request)` | POST `/data/commit`、`/data/migrate` → 下述确认回执 |
| `operation(id)` | GET `/operations/<operation_id>` → 原确认回执；404 表示没有确认回执 |
| `createSnapshot(scope)` / `snapshots()` | POST `/snapshots` → `{id,scope}`；GET → `{snapshots,revision}` |
| `snapshot(id)` / `restoreSnapshot(id,request)` | GET `/snapshots/<id>` → `{id,scope,revision,created_at,data}`；POST `/snapshots/<id>/restore` → 确认回执 |

批量请求 `operation_id` 为 12–80 位字母/数字/下划线/连字符的随机标识，`expected_revision` 为预览返回的非负整数。`mode=merge|replace`、`duplicate_policy=skip|keep`；`target={page_id,category_id}` 默认0按原目录，覆盖不能指定目标。恢复请求只带 operation_id 与 expected_revision，服务器将路由 id 绑定到摘要。迁移和普通提交复用同一原子服务；游客上传仅由主动确认触发。

```json
{"operation_id":"contract-round1-0001","revision":13,"status":"confirmed","result":{"counts":{"pages":1,"items":1,"notes":0,"categories":1,"userlib":1,"skipped":0},"mapping":{"page_map":{"0":3},"item_map":{"0":8},"category_map":{"0":4},"lib_map":{"0":6}},"pages":[],"items":[],"dock":[]}}
```

示例 ID 和空列表仅说明形状。PHP 连续下标映射可能序列化为数组，客户端以数字下标读取，不依赖对象/数组外形。本地恢复返回保留旧 ID 的桌面与 `counts.restored=true`，服务端恢复重建实体并返回上述映射。普通 bulk 回执及本地回执只在事务/单文档替换完成后确认。

同账号同 operation_id 同摘要返回旧结果；内容变化 → `uptab_operation_conflict` 409，预览版本变化 → `uptab_revision_conflict` 409。404 `uptab_operation_missing` 不代表未执行，界面保留核对入口且不自动重发。未知操作描述保存在身份隔离 IndexedDB pending，打开数据管理时恢复核对；不保存 cookie、密码或 nonce。

私有库分类最多500、层级最多20（包含导入目标的祖先），默认书签库500。HTTP(S) URL 只规范化协议、主机和默认端口，保留路径、query、hash；去重限定相同目标位置。日常桌面可重复投放。新迁入只收 HTTP(S)，既有 schema1 的其他合法协议仍由旧入口读取，旧快照恢复兼容。

scope 为 `desktop`、`userlib` 或 `desktop,userlib`。快照不含设置/图片；创建快照和查询回执不增 revision，成功业务变更才增，恢复不回退 revision。普通旧客户端写请求尚未携带版本前提，完整编辑冲突处理属第二轮。浏览器结构化游客数据仍在一个 localStorage 文档内，覆盖前先等待 IndexedDB 快照提交；无法创建恢复点时不进行破坏性写入。
# 第二轮 0.3.0 补充契约

普通账号 JSON 写入串行发送；发送前读取最近确认 revision，并携带 X-Uptab-Revision/X-Uptab-Operation。批量请求同样排队，但保留预览 expected_revision，避免用新版掩盖预览过期。服务端在同一用户锁中比较、写入、推进版本和提交回执。无版本头旧客户端继续兼容，仍不能防止其自身覆盖新版。

笔记新增 category、due_date、archived，进入保存/草稿/删除撤销/schema1/schema2 两种数据源。due_date 为 YYYY-MM-DD 民用日期，校验真实日期，不经 UTC 日期解析。

IndexedDB 3 保留原 wallpapers/snapshots/pending 并新增 drafts/timers。drafts 和待核对描述按站点/身份隔离，只存 JSON 内容与操作 ID，不存认证或请求闭包。草稿在 transaction complete 后才算本机保留，账号保存确认后才删除对应版本。无法写存储则明确提示。

GET /sync/status 返回单调 revision；POST /media 与认证二进制读取只属于当前账号，存储位于 Web 根目录之外；GET /data/backup 与 POST /data/restore 使用 schema2、包内资源键和真实字节 SHA256。恢复保留现有配额并重映射实体/资产引用，包含外观与私有库，先保存 full 快照；缺图明确列出，不自动抓取外部图片。读取/快照/回执不推进业务 revision。

游客完整恢复先暂存 IndexedDB 图片，再原子替换 localStorage；失败清理新图，旧图及快照引用不误删。恢复回执与结果同文档提交。服务端文件清理由最外层事务确定：确认回滚清理暂存，确认提交才删不再引用文件，提交响应未知保留文件先核对。不同身份的在途请求和恢复预览失效，不能写入新身份。

具体新接口、服务配置与限制见 [升级说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round2-migration.md) 和 [第二轮验收](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round2-acceptance.md)。以下既有阶段记录按当时版本阅读，旧的“草稿只在内存”说明已被本段更新。

# 第三轮增量契约（0.4.0）

`GET /wallpapers` 保留 `wallpapers` 数组，前置合并随包内置资源，追加 `sources: ['builtin','site']` 与 `catalog_schema: 1`。内置项提供稳定字符串 id、`builtin:` ref、source/category/full URL/thumb URL/width/height/size/license/credit；站点图库原数字 id 与字段保持兼容。图库只有启用站点项和实际存在的内置文件，不为内置图写数据库。

首屏 `uptabWallpaperConfig.builtin` 与 Vue 同用完整稳定引用到 URL 的映射，当前壁纸、收藏及分类的备份继续保存稳定引用。旧 URL、local: 与 account: 兼容，不把临时 blob: 地址写入备份。

扩展只发出短期收藏意图。导航页通过 `bookmarkCall` 调当前身份的数据源，使用原 `/data/preview`、`/data/commit` 与 `/operations/<id>` 完成收藏；复用原 expected_revision、operation_id、skip 去重与事务回执。私有库收藏映射到一个已存在页签以满足 schema1 的页签前提，但不创建桌面页签或磁贴；桌面收藏只投放选定页签。确认前没有数据写入，游客不上传。新增扩展不开放跨域登录 API，不改变 session 来源白名单。

