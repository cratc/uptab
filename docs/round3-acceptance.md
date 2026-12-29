# 第三轮 D18–D20 验收（0.4.0）

日期：2026-10-30。第三轮三项已实施，未扩展到 PWA、视频壁纸、在线图库、额外网址来源或通用后台配置中心。保留 0.3.1 取消自动引导、右上角悬停极简入口与搜索聚焦配色修正。

| 任务 | 交付 | 验证 |
| --- | --- | --- |
| D18 | 独立 Manifest V3 扩展、新标签页配置/跳转、工具栏收藏、同源预填确认、真实身份保存、稳定操作 ID 与未知回执查询、教程与 ZIP | Chrome 156.0.8078.49 / Edge 151.0.4129.101 的 28 项检查：来源/标签页/过期约束、游客私有库、账号桌面、丢响应刷新核对、不重复创建 |
| D19 | 12 张 2560×1440 原创 WebP、480×270 缩略图、四类目录、稳定 builtin: 引用与 CC0 记录、图库/首屏共享解析、分类/收藏/随机/应用/下载 | 新装数据库匿名目录 12 项；游客与账号、禁止外部网络、缩略图解码、Vue 入口阻塞首屏、下载实际字节、换图失败保留旧背景、旧资源与备份引用回归 |
| D20 | 四组设置导航、73 个字段及 8 个操作清单、旧 ID 映射、具体设置搜索/定位/高亮、统一页重置与单项重置、保存反馈、组件配置入口和键盘焦点 | 搜索圆角/壁纸/导入、真实保存、重置不删数据或当前图片；390/768/1366/1440px 双 REST 检查；全部既有流程与共享 Dock 回归 |

## 自动验证

- 前端：31 文件，160 测试通过。命令 `npm.cmd run test --prefix frontend -- --maxWorkers=4`。
- WordPress 主环境：7.1.3 / PHP 8.3.36 / MySQL 5.7.44，129 测试、701 断言通过。
- 最低组合：WordPress 6.0 / PHP 7.4.33 / MySQL 5.7.44，129 测试、701 断言通过。两套顺序使用 3309 独立可丢弃库。
- PHP 7.4 运行文件语法检查：31 文件通过。生产构建、两份 manifest、7 个构建引用资源、全部内置原图和缩略图校验通过。运行依赖审计 0 个已知漏洞，无新增 npm 运行依赖。
- 原浏览器回归：phase1 6 项及 8 个来源场景、phase2 9 项、phase4 28 项、首屏壁纸 15 项、round1 50 项、round2 28 项、appearance 32 项，共 168 项检查通过。当前第三轮 24 项、Chrome/Edge 扩展 28 项，共 220 项检查通过。每套先重新生成隔离夹具，公开接口速率计数只在测试库按套清理，生产限流不修改。

最终报告分别为 `docs/round3-*-regression.json`。第三轮专项使用 Chromium 156.0.8078.4；扩展另用实际安装的 Chrome 和 Edge、临时 profile、真实工具栏 action 与正式扩展目录。原生可选权限弹窗未自动点击：测试在临时 profile 通过浏览器 developerPrivate 接口预授予精确测试来源，再操作正式 options 页面，最终授权只有 `http://uptab.test:8898/*`。首次新标签页确认也需实际用户在浏览器提示中选择；没有伪造该人工点击结果。

## 资源、升级与交付

内置原图与缩略图合计 699,980 字节（约 0.67 MiB），含目录和许可约 0.68 MiB，低于 12 MiB 目标。资源由原创程序绘制，无外部图片下载或第三方图片许可依赖；许可逐项记录在 `assets/wallpapers/LICENSES.md`。

数据库仍为 1.2.0，IndexedDB 与导入/完整备份 schema 不变。不清空旧数据，旧 URL / local: / account: 引用继续可读。源码恢复点为 `D:/webenv/tmp/uptab-nav-tests/round3-source-before.zip`，304 文件 SHA256 清单位于同名 JSON。完整边界见 [升级说明](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-migration.md)，字段见 [设置清单](D:/webenv/www/wp-content/plugins/uptab-nav/docs/round3-settings-inventory.md)。

发布包为 `release/uptab-nav-0.4.0.zip` 与 `release/uptab-nav-extension-0.4.0.zip`，各有逐文件 SHA256 manifest。插件与扩展分别安装，运行包不包含开发依赖、测试凭据、浏览器资料、源码快照或临时数据库。

交付后用户在 Linux/宝塔解压遇到入口文件 `Permission denied`，已将文件归属从 root 改为 www。检查发现原 ZIP 文件属性为 0600，原打包验证遗漏了跨用户读取权限。2026-10-30 重新生成两个 0.4.0 包，显式写入 Unix 文件 0644、目录 0755，并验证全部条目及父目录；旧包 0600 被新增校验拒绝。此修正只涉及打包和说明，运行代码与数据版本不变。ZIP 属性另用 Windows 的 libarchive/tar 读取验证，未将此检查描述为远程 Linux 重装实测。

本机正式导航 `http://nav.updh.cn/nav` 返回 200，读取当前生产资源。没有为扩展修改正式站点 HTTPS、服务器或 WordPress 账号配置；扩展生产地址须已有 HTTPS。隔离测试 PHP 8898/8899 与 MySQL 3309 已关闭，日常服务保留。

临时浏览器 profile 的递归删除被自动审批拒绝，返回 `blocked by policy`，未提供更具体原因。目录保留在 `D:/webenv/tmp/uptab-nav-tests/round3-tools/`，不进入任何安装包；相关临时浏览器进程已退出。

## 实测边界

390/768px 是浏览器视口/CDP 模拟，手机真机、Firefox/Safari、生产 HTTPS/CDN、额外缓存插件、其他 OneNav 组合和多站点未验证。Chrome/Edge 102 为最低声明目标，实际只验证上述较新版本。外部付费服务及原生浏览器权限提示的人工操作不计入自动验收。
