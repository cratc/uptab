# 第二轮依赖与兼容

新增运行依赖有实际功能用途；安装 ZIP 不包含 Node、node_modules、vendor 或测试夹具。站点运行仍只需 PHP/WordPress 与编译好的 assets/dist。

| 依赖 | 固定安装版本 | 用途 | 许可 |
| --- | --- | --- | --- |
| fflate | 0.8.3 | ZIP 创建/读取、展开前路径和大小过滤 | MIT |
| pinyin-pro | 3.29.5 | 中文拼音/首拼，仅 Latin 查询时动态加载字典 | MIT |
| @noble/hashes | 2.4.0 | SHA256 图片摘要，支持普通 HTTP 上没有 crypto.subtle 的环境 | MIT |

完整许可已随 THIRD-PARTY-NOTICES.md 打包。开发时 fflate 0.8.2 被审计识别为有漏洞，已升级 0.8.3，最终安装依赖审计另见验收。不依赖 Node crypto polyfill，不使用 eval。

最终 Vite 主 JS 约 454 kB（gzip 159 kB），CSS 约 113 kB（gzip 16.4 kB），拼音字典独立约 287 kB（gzip 142 kB）。准确哈希/字节以 release 清单为准，初次不使用拼音不会下载字典。ZIP 导出/展开使用内存，110 MiB 限制防止超额解压；大备份对手机内存仍有压力。

WordPress/PHP 兼容目标继续为 6.0/7.4；主验证为 WordPress 7.1.3/PHP 8.3.36，MySQL 5.7.44/InnoDB。客户端需现代浏览器支持 IndexedDB、Blob、fetch、ES module 和 TextEncoder。随机操作 ID 在普通 HTTP 不要求 randomUUID；SHA256 也不要求安全上下文。通知须浏览器权限/安全上下文，声音须用户操作。极简、暗色跟随系统与图片 decode 在 Chromium 自动化中验证；Firefox/Safari 与手机真机未冒充已验收。
