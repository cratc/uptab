# 搜索引擎 SVG 图标

这些图标随前端构建打包，用于搜索框、引擎菜单与设置列表。运行时无需向图标 CDN 发起请求。

来源与仓库许可核对日期：2027-01-01。

| 本地文件 | 上游资源 | 上游仓库许可 | 本地处理 |
| --- | --- | --- | --- |
| `google.svg` | [gilbarbara/logos — google-icon.svg](https://raw.githubusercontent.com/gilbarbara/logos/main/logos/google-icon.svg) | CC0 1.0 Universal | 随项目本地打包 |
| `bing.svg` | [gilbarbara/logos — bing.svg](https://raw.githubusercontent.com/gilbarbara/logos/main/logos/bing.svg) | CC0 1.0 Universal | 随项目本地打包 |
| `baidu.svg` | [Simple Icons — baidu.svg](https://raw.githubusercontent.com/simple-icons/simple-icons/develop/icons/baidu.svg) | CC0 1.0 Universal | 增加蓝色 `fill="#2932E1"`，保留路径 |

## 许可记录

- logos 的原始许可：[LICENSE.txt](https://github.com/gilbarbara/logos/blob/main/LICENSE.txt)，全文保存在本目录的 [LICENSE-logos.txt](LICENSE-logos.txt)。
- Simple Icons 的原始许可：[LICENSE.md](https://github.com/simple-icons/simple-icons/blob/develop/LICENSE.md)。已读取确认其为 CC0 1.0 Universal；CC0 全文亦可参阅本目录的 `LICENSE-logos.txt`。
- 项目分发说明另见根目录 `THIRD-PARTY-NOTICES.md`。

这里记录的是上游图标仓库声明的许可，并非品牌方授予的商标许可。CC0 不放弃、许可或影响商标权和专利权；品牌图形及名称的相关权利仍归各自权利人。Google、Bing、百度图标仅用于识别用户选择的搜索服务，不表示本项目获得其赞助、认可或存在合作关系。

## 后续维护

替换图标时同步更新来源和许可记录，保持 SVG 为不含脚本、外链及事件处理器的静态资源。自定义搜索引擎使用通用 SVG 图标，不根据用户输入加载外部 SVG。
