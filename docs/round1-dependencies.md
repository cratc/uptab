# 第一轮依赖与生产资源

新增运行依赖 htmlparser2 12.0.0，用于不创建HTML文档的Netscape书签token解析。其MIT及传递依赖BSD/MIT许可全文记录在根目录THIRD-PARTY-NOTICES.md，并随安装包提供；原Vue和字体许可也收录。htmlparser2及实际解析依赖被Vite编译，站点不需要Node。

新增测试依赖 fake-indexeddb 6.2.7（Apache-2.0），验证IndexedDB v1→v2保留壁纸、事务完成、快照与pending；不会进入生产资源或安装ZIP。运行依赖锁定于frontend/package-lock.json，最低PHP无新增扩展要求。

生产资源实测：main JS 388.77 kB（gzip132.83 kB）、CSS111.81 kB（gzip15.98 kB），4份字体合计约76.87 kB；Vite统计为十进制kB。未用新增图标库、HTML DOM沙盒或ZIP运行依赖。两份manifest引用全部6份资源，共享Dock和壁纸解析器保持。

构建使用Node22.13.1，浏览器代码以现有Vite默认目标为准。已实测Chromium156；Firefox/Safari/真实手机尚未验证，不据构建目标宣称实测兼容。
