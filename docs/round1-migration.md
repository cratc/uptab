# 0.2.0 数据升级与恢复范围

插件版本 0.2.0，数据库版本 1.1.0，IndexedDB 版本2；JSON桌面导出仍为 schema1。

## 升级

替换插件运行文件后，由 `maybe_upgrade` 执行增量 dbDelta。既有页签、磁贴、笔记、设置、图库与私有书签保留；新增字段为 userlib 的 category_id、url_key、sort_order。url_key 使用规范化HTTP(S)网址的 SHA256，无唯一约束，旧记录由当前网址兼容检索，不因字段为空而丢失。

新增四张带真实用户归属的表：`uptab_userlib_categories`（目录树）、`uptab_user_state`（单调revision）、`uptab_operations`（账号内唯一operation_id、请求摘要、确认结果）和 `uptab_snapshots`（范围、旧revision、内容、创建时间）。以 WordPress 当前表前缀为准。迁移建表/字段验证失败时不标记数据库版本完成，重试仍可执行。

事务要求自有表与用户锁表支持InnoDB。批量预览、配额、版本、写入、快照和回执按当前用户持锁；业务失败全批回滚。每次恢复产生新数据版本；不会写回快照旧revision。账号回执目前不自动过期，可用于后续核对；需评估长期增长时再加入明确清理规则。

IndexedDB `uptab-nav` 从1升级到2，保留 wallpapers store及原ID，新增snapshots/pending。浏览器封装统一，resolve发生在transaction complete。身份键包含origin、站点siteKey、guest或user ID、实体与格式版本；不保存cookie、密码或nonce。新版本被旧标签页阻塞时提示关闭旧页重试。

游客旧 `uptab.guest.data` 保留原schema1单文档，加载时补 userlib/categories/operations/revision 空集合及分配器。成功写入一次替换；失败退回内存旧文档。导出游客迁移包纯读取存储，不临时切换模块数据库。游客快照先写IndexedDB，成功后才改localStorage，不能假设两种存储共享事务。

## 范围与兼容

| 操作 | 替换范围 | 原数据 |
| --- | --- | --- |
| 旧schema1覆盖入口 | 页签/磁贴/文件夹/Dock/笔记 | 写入前保存desktop快照；外观和私有库保留 |
| HTML/JSON合并 | 按目标新增桌面和可选私有库 | 保留原实体ID；默认同位置同URL跳过 |
| 新批量覆盖 | desktop及包中携带的userlib | 两个范围先保存快照，全部验证后提交 |
| 只恢复userlib快照 | 私有书签和目录 | 桌面ID及内容保持原样 |
| 游客迁移 | 当前账号中确认的合并/覆盖范围 | 本机原文档和迁移前本机快照保留；账号先快照 |

每个身份保留最近5份范围快照。服务端恢复重建实体并重映射引用；本地恢复保留原ID但分配器不倒退。当前实体配额仍约束恢复，desktop恢复按items总配额而非单次import上限检查；已验证600项和旧mailto URL恢复。HTML及新普通批量导入限HTTP(S)，旧schema1入口继续兼容原合法协议。

第一轮不包含外观设置、壁纸、图片二进制、未保存笔记草稿或整站备份。删除撤销继续使用原短期逻辑。普通旧客户端尚无expected_revision前提，完整编辑冲突处理属于第二轮。

卸载默认保留全部11张业务/配置表，删除插件option和原设置/删除撤销元数据。只有明确配置 `UPTAB_NAV_UNINSTALL_DROP_TABLES=true` 才清除11张自有表；不改OneNav/WordPress文章，不删除媒体附件或浏览器本地数据。

## 恢复材料

修改前源码快照（176文件，SHA256清单已核对）：
`C:/Users/zhang/.codex/backups/uptab-nav/round1-2026-10-30-ad491927.zip`及同名json清单。

旧插件文件可恢复，但降级程序不会自动移除新表，也不会逆向迁移浏览器数据。实际生产升级前应按原WordPress数据库备份流程保存账号库；本轮测试只对独立可丢弃库执行重装、故障与卸载验证。
