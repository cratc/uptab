# 第三轮 0.4.0 升级与恢复

从 0.3.1 增量覆盖安装，保留全部数据。数据库版本仍为 1.2.0，IndexedDB、schema1 导入和 schema2 ZIP 备份格式不变；无需重装、清表或清空浏览器数据。

2026-10-30 修正了安装 ZIP 的文件权限。此前打包使用 Python `writestr()` 的默认 0600，某些 Linux/宝塔解压方式保留后，PHP 运行用户可能无法读取另一个用户上传的文件。修正版仍为 0.4.0，显式记录 Unix 文件 0644、目录 0755，并逐项验证；运行代码与数据格式不变。

如果已在宝塔解压旧包，首页出现入口文件 `Permission denied`，可在宝塔终端仅修正插件目录（路径按实际站点调整）：

```bash
find /www/wwwroot/updh.cn/wp-content/plugins/uptab-nav -type d -exec chmod 755 {} \;
find /www/wwwroot/updh.cn/wp-content/plugins/uptab-nav -type f -exec chmod 644 {} \;
```

执行后刷新页面，无需卸载或清理数据库。若仍报同一读取错误，查看 `namei -l /www/wwwroot/updh.cn/wp-content/plugins/uptab-nav/uptab-nav.php` 的逐级目录权限、ACL 与 PHP 运行用户；不要仅隐藏 Warning。

内置壁纸不写管理员图片表，不增加个人媒体文件。12 个稳定 ID 和图片随插件部署，设置保存 `builtin:uptab-类别-编号`，由首屏与 Vue 共享解析器映射到当前插件目录。升级、换域名、schema2 恢复均保留 ID；不序列化 blob 地址，也不把内置图片复制到私有媒体目录。旧 URL、local: 和 account: 继续兼容。缺图时不重写用户壁纸设置；运行中换图读取失败会保留原背景。

插件卸载继续使用默认保留、明确清除自有表和已登记个人文件的规则。随包内置图由 WordPress 删除插件文件时移除，不属于个人媒体清除范围，也不删除主题资源。

原设置分区 account/search/engine/hot/icon/dock/clock/wallpaper/other/data 均保留，新增 components/help，别名映射详见字段清单。默认值继续以 PHP/游客原契约为准。重置页或单项设置不删除书签、笔记、页签、当前壁纸、壁纸收藏/分类、自定义搜索引擎或图片；全站 Dock 与导航页共用同一份设置。

扩展是独立 Manifest V3 包，版本 0.4.0，无独立远端账号。导航配置存在扩展本地存储，收藏意图存在 session storage，10 分钟有效。网页暂存只包含当前身份的提交内容与操作 ID，用于刷新核对，不含认证数据。浏览器扩展的更新或移除不修改 WordPress 数据。

修改前的 304 文件恢复点：`D:/webenv/tmp/uptab-nav-tests/round3-source-before.zip`，同名 JSON 保存每个文件的 SHA256。此目录原本没有 Git 仓库，本次仍以验证过的源码快照作为回退依据。若回退插件，先导出需要保留的数据，避免旧版无法解析 builtin: 引用时缺图；重新选择旧图库或本机图片即可。
