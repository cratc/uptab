# 0.3.1 升级与服务配置

插件 0.3.1；数据库 1.2.0；IndexedDB 3；原桌面 JSON schema 1 保留，完整备份新增 schema 2。0.3.1 为界面修正，无数据迁移；移除首次自动引导，极简入口移至右上角悬停图标，搜索框聚焦不再切换背景色，保留旧浅色玻璃和已存外观参数。

在现有插件目录替换运行文件即可，`maybe_upgrade` 增量建表/补字段，不重装、不清空业务数据。新增 `uptab_media` 私有资产表，笔记增加 `category`、`due_date`、`archived`，旧记录默认空分类/日期、未归档。原页签、磁贴、私有库、设置和 OneNav 来源保持可读。数据库版本只有结构验证通过后才完成。

IndexedDB 保留 wallpapers/snapshots/pending 和原图片 ID，新增 drafts/timers。统一封装在事务 complete 后确认成功。持久化键包含 origin、站点子目录、guest/user 身份、实体和格式版本。草稿和待核对描述不含密码、cookie、nonce 或执行闭包；不会自动重放未知创建。

普通新客户端写入使用 `X-Uptab-Revision`、`X-Uptab-Operation`，用户锁内比较单调 revision，并提交回执。旧无版本头客户端仍兼容，其写入会推进 revision，但不能保证阻止旧客户端自身的覆盖。读取、查询回执和单独建快照不推进业务版本。恢复旧快照也产生新版本。事务要求自有表、用户锁表和必要 usermeta 表支持 InnoDB。

## 私有图片

由管理员创建网站根目录之外、PHP 可读写且 Web 服务器不映射的专用目录，例如 `D:/webenv/uptab-private-media`，在 `wp-config.php` 中配置：

```php
define( 'UPTAB_NAV_PRIVATE_MEDIA_DIR', 'D:/webenv/uptab-private-media' );
```

不要使用 public uploads，不要配置 Nginx alias/静态目录公开此路径。服务拒绝位于 ABSPATH 或 document root 内的路径。普通 subscriber 无需 `upload_files`，只能经登录认证读取自己的图片。

仅静态 JPG/PNG/WebP，10 MiB/张、60 张、100 MiB/账号，最多 4000 万像素、单边 12000。实际字节检测 MIME/尺寸/SHA256，不信任客户端 MIME。上传采用 JSON base64，需将 Web/PHP 请求体限制配置到足够容纳完整恢复的 base64（单文件约 14 MiB，完整恢复最大约 140 MiB）；还需预留 PHP 内存。过低的入口限制会拒绝请求，不会报告恢复成功。

暂存文件由最外层数据库事务管理：确定回滚时清理；确定提交后才删除不再引用的文件；提交响应未知时保留旧/新文件供核对，不能假设文件系统和 MySQL 共用事务。未知提交留下的无表引用文件可由管理员备份并核对后清理，本轮不提供自动目录扫描删除。当前壁纸和完整快照引用的图片不能删除。

本次独立测试站已配置 `D:/webenv/tmp/uptab-nav-tests/private-media`，验证认证二进制读取、跨用户/匿名拒绝、摘要和失败清理。正式站点未配置私有目录时显示明确提示，仍支持仅本机上传。

## 天气与搜索服务

Open-Meteo 免费 API 仅供非商业使用且无可用性保证；商业使用需订阅并配置 API key。管理员根据本站性质设置 WordPress option `uptab_nav_weather_mode` 为 `noncommercial` 或 `commercial`，默认 `disabled`。商业模式还需：

```php
define( 'UPTAB_NAV_WEATHER_API_KEY', '管理员保管的商业 API key' );
```

固定服务为 Open-Meteo geocoding/forecast，不允许任意 URL 代理。6 秒超时、10 分钟成功缓存、60 秒失败缓存、24 小时最后成功结果。2026-10-30 实际定价页和 REST 端到端检查见验收；商业密钥未配置，未声称已通过商业服务验证。正式站点本次保持原默认，不擅自声明非商业性质。

在线联想、翻译需管理员配置以下常量，之后用户主动开启：

```php
define( 'UPTAB_NAV_SUGGEST_PROVIDER', 'bing' );
define( 'UPTAB_NAV_TRANSLATE_PROVIDER', 'bing' );
```

默认均关闭；城市/联想通过固定地址、超时和缓存调用，翻译为点击后打开的 Bing 链接。2026 节假日来自国务院办公厅通知（2025-11-04），来源记录在 `round2-holiday-source.json`，未收录年份不猜安排。

## 卸载和降级

默认卸载保留 12 张插件表和私有图片，删除插件配置 option、用户外观及旧撤销元数据。设置 `UPTAB_NAV_UNINSTALL_DROP_TABLES=true` 后清理 12 张自有表，并仅删除媒体表明确列出的 UUID `.bin` 文件；不递归删除配置目录，不删无关文件、OneNav/WordPress 内容、普通媒体附件或本机浏览器数据。

完整快照仍可用于误操作恢复。降级旧源码不逆向删除字段/表，也不逆向迁移 IndexedDB；旧浏览器标签页需关闭后重新打开。修改前源码保存在 `D:/webenv/tmp/uptab-nav-tests/round2-source-before.zip`，不包含正式数据库备份。
