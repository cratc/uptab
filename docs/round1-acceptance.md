# 第一轮验收：收藏与迁入

日期：2026-10-30。D00–D07完成，产品0.2.0、数据库1.1.0、IndexedDB2，桌面JSON仍为schema1。第二、三轮保持待执行。

## 交付

| 任务 | 实际交付及证据 |
| --- | --- |
| D00 | 核对旧版本和产物；176文件源码ZIP与SHA256清单；独立MySQL3309、WordPress副本和一次性账号；修改前前端119/后端102项502断言基线通过 |
| D01 | class-install/store-context/operations增量表与revision；账号内operation_id、摘要、旧版本冲突、同请求回执、故障回滚；round1-contract.json两端共同验证 |
| D02 | class-userlib、localUserlib、store/bookmarks、MyBookmarks：私有库CRUD、20层分类、搜索分页、独立投放页签/文件夹/Dock，跨账号拒绝 |
| D03 | search/index、SearchResults与SearchBox：所有桌面位置增量索引及私有库跨分页搜索，来源/位置、定位、键盘入口；默认网页引擎保留 |
| D04 | class-snapshots、localBulk、browserDb：5份范围恢复点，覆盖/恢复前保存，实际恢复、版本不倒退、只恢复userlib、600项旧快照兼容及故障保护 |
| D05 | htmlparser2 token解析、importPlan、class-bulk-data及ImportPreview：HTML/JSON预览合并/覆盖、skip/keep、参数保留、完整树与显式桌面映射、目标深度/配额检查 |
| D06 | GuestMigration、AccountSettings与bulk：检测不上传，保留本机/合并/覆盖，明确确认、迁移前双侧快照、原本机数据保留、未知回执核对 |
| D07 | SettingsPanel、市场、笔记/文件夹、PageTabs、Grid、TouchMore、useDrag、dialog/focus：四尺寸主要流程、触摸更多/长按/滚动、宽磁贴和弹窗键盘路径 |

浏览器发现并修复两处实际问题：账号工具栏遮住手机设置入口；首屏壁纸读取器固定IndexedDB1导致升级后读不到本机图片。原主题库仅只读，游客未确认迁移时没有服务端写入。

## 实际验证

| 检查 | 结果 |
| --- | --- |
| 前端完整Vitest | 19文件，132项通过 |
| 主WordPress集成 | 117项、594断言通过 |
| 最低组合集成 | WordPress6.0.0 / PHP7.4.33，117项、594断言通过 |
| 第一轮生产页面 | 50项通过；两种REST地址×游客/账号，私有库、搜索、HTML、实际恢复、丢响应刷新查询、迁移、跨账号、四尺寸、模拟触摸 |
| 原phase1 | 6项及8个会话来源场景通过 |
| 原phase2 | 9项故障/存储/身份回归通过 |
| 原phase4 | 28项拖拽/排序/离线笔记/账号切换/JSON往返回归通过 |
| 原壁纸首屏 | 15项通过，包括阻塞主脚本/bootstrap时游客、本机图片和账号壁纸保持 |
| PHP7.4语法 | 40文件通过 |
| 生产构建 | 成功；两份manifest一致，6份引用资源、共享Dock/壁纸文件完整 |
| 新运行依赖审计 | npm audit --omit=dev：0已知漏洞 |
| 卸载 | 独立站点验证默认保留11表、明确清除11表且WordPress文章不变 |
| 安装ZIP | 41个运行/许可/说明文件；结构、压缩完整性、逐文件SHA256验证通过 |

实际主环境：WordPress7.1.3、PHP8.3.36、MySQL5.7.44 InnoDB、Node22.13.1、Vue3.5.43、Vite8.3.4、Vitest5.0.5、Playwright1.64.1、Chromium156.0.8078.4、PHPUnit9.6.38。

结构化结果：[第一轮50项](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-browser-results.json)、[原基线](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-phase1-regression.json)、[故障回归](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-phase2-regression.json)、[拖拽与账号回归](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-phase4-regression.json)、[壁纸首屏](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-wallpaper-first-paint-regression.json)。报告不记录cookie、nonce或账号密码。

## 安装与恢复材料

[安装包](D:/webenv/www/wp-content/plugins/uptab-nav/release/uptab-nav-0.2.0.zip)及[文件/摘要清单](D:/webenv/www/wp-content/plugins/uptab-nav/release/uptab-nav-0.2.0-manifest.json)。包只包含插件PHP、模板、assets生产资源、README、第三方许可和本轮使用/迁移说明，排除node_modules、vendor、测试凭据、源码备份和测试数据库。

修改前源码恢复点：`C:/Users/zhang/.codex/backups/uptab-nav/round1-2026-10-30-ad491927.zip`及同名JSON（176文件SHA256核验）。独立测试库的验收后物理快照另存于 `C:/Users/zhang/.codex/backups/uptab-nav/round1-2026-10-30-testdb.zip`；这是测试数据库1.1.0恢复材料，不能替代生产库备份。测试服务收尾关闭，测试副本和外部配置保留可复用。

运行资源与许可/体积见 [依赖记录](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-dependencies.md)，增量升级与卸载范围见 [迁移说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-migration.md)，操作入口见 [使用说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round1-user-guide.md)。工作目录未被Git识别，本轮没有提交。

## 边界与未测环境

恢复及迁移只覆盖桌面/Dock/笔记和指定私有库，不包含外观、图片二进制、未保存草稿或整站数据。游客图片仍在本机。结果未知可查询回执；没有回执不能自动认定失败并重发。普通旧客户端编辑未携带版本前提，完整同步冲突与草稿持久化属于第二轮。

390/768/1366/1440px和Chromium CDP触摸是模拟测试。手机真机、软键盘/安全区、Firefox/Safari/独立Edge、最低组合完整浏览器流程、多站点网络模式及真实OneNav主题部署未做实测，未记为通过。源码、生产资源与可安装ZIP已完成，生产站点升级由用户按自己的发布流程安排。
