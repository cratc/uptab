# 前台设置整理

沿用首页的玻璃材质与强调蓝，将设置整理为「桌面与外观」「搜索与组件」「账号与数据」三组。常用外观设置前置，侧栏补充统一线性图标、选中标记与分组间距；内容区统一标题、说明、分组标题与自动保存状态。

控件集中到 `frontend/src/settings/settings-controls.css`：统一字号、输入框、按钮、开关、分段选择及交互状态。各设置页保留专属预览和列表，不再重复定义通用控件。手机继续使用分类与详情两级视图，滑块与多选项控件按可用宽度换行。

- 搜索历史、联想和翻译配置去重，使用一致的设置行。
- 主题与极简模式改为标准设置行；简化说明，修正壁纸深色模式的过时文案。
- 数据页按备份导出、书签导入、完整恢复与恢复点分组；保留旧版 JSON 直接恢复入口。
- 组件以卡片呈现，显示已添加数量和独立设置入口。
- 切换分类回到内容顶部；保留搜索定位、按项重置与按页重置确认。

在 `frontend` 目录运行 `npm run dev` 后，执行 `npm run test:browser:settings-preview`，使用隔离的浏览器上下文和本地游客数据，禁用外部请求。覆盖全部 12 页在 360 / 390 / 768 / 1024 / 1440px 的横向溢出、搜索去重与定位、保存后刷新、重置确认、旧版恢复入口、引擎弹窗、深色主题、移动返回焦点和 Escape 关闭。

截图见 `settings-refresh-desktop.png`、`settings-refresh-data.png`、`settings-refresh-search.png`、`settings-refresh-dark.png`、`settings-refresh-mobile-nav.png`、`settings-refresh-mobile.png`；测试结果见 `settings-preview-results.json`。本地游客预览不代替 WordPress 登录态和真机验收。
