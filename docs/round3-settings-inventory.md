# 0.4.0 设置字段与回归清单

默认值以 PHP 和游客默认契约为准。自动验证涵盖默认字段齐全、搜索索引、单项/分组重置边界；浏览器验证圆角实际保存、导入定位、壁纸应用、四种屏宽、账号与游客保存及原有完整流程。组件自身的字段由 widgets 注册表加入设置搜索，进入组件设置后仍使用各组件 defaults 和保存接口。

| 分区 | 键 | 名称 | 类型 | 范围/依赖 | 原默认值 | 重置 |
| --- | --- | --- | --- | --- | --- | --- |
| 其它设置 | theme | 主题 | select | light/dark/system | "light" | 支持 |
| 其它设置 | minimal | 极简模式 | boolean | — | false | 支持 |
| 壁纸设置 | wall_favorites | 壁纸收藏 | text | — | "[]" | 保留数据 |
| 壁纸设置 | wall_categories | 壁纸分类 | text | — | "{}" | 保留数据 |
| 搜索框 | search_history | 保存本地搜索历史 | boolean | — | true | 支持 |
| 搜索框 | search_suggest | Bing 在线联想 | boolean | —；依赖 searchServices | false | 支持 |
| 搜索框 | search_translate | 快捷翻译 | boolean | —；依赖 searchServices | false | 支持 |
| 图标设置 | radius_smooth | 更好的圆角 | boolean | — | true | 支持 |
| 图标设置 | icon_radius | 图标圆角 | number | 0–40 | 15 | 支持 |
| 图标设置 | icon_size | 图标大小 | number | 40–160 | 81 | 支持 |
| 图标设置 | icon_opacity | 图标不透明度 | number | 10–100 | 100 | 支持 |
| 图标设置 | gap_link | 行列联动 | boolean | — | false | 支持 |
| 图标设置 | gap_row | 行间距 | number | 0–90 | 45 | 支持 |
| 图标设置 | gap_col | 列间距 | number | 0–90 | 45 | 支持 |
| 图标设置 | auto_wrap | 图标自动换行 | boolean | — | true | 支持 |
| 图标设置 | layout_mode | 布局模式 | select | compact/free | "compact" | 支持 |
| 图标设置 | label_size | 名称大小 | number | 10–24 | 14 | 支持 |
| 图标设置 | label_hidden | 无字模式 | boolean | — | false | 支持 |
| 图标设置 | spread_width | 图标分布宽度 | number | 1–2000；依赖 spread_unit | 81 | 支持 |
| 图标设置 | spread_unit | 分布宽度单位 | select | percent/pixel | "percent" | 支持 |
| 图标设置 | search_gap | 与搜索框间隔 | number | 0–20 | 2 | 支持 |
| 搜索引擎 | search_engine | 当前搜索引擎 | text | — | "bing" | 支持 |
| 搜索引擎 | search_engines | 自定义搜索引擎 | text | — | "" | 保留数据 |
| 搜索引擎 | search_disabled | 内置引擎开关 | text | — | "[]" | 支持 |
| 搜索框 | search_radius | 框体圆角 | number | 0–25 | 20 | 支持 |
| 搜索框 | search_height | 框体高度 | number | 38–60 | 40 | 支持 |
| 搜索框 | search_width | 框体长度 | number | 400–1200 | 687 | 支持 |
| 搜索框 | search_opacity | 搜索框不透明度 | number | 0–100 | 100 | 支持 |
| 搜索框 | search_blur | 搜索框毛玻璃 | number | 0–100 | 20 | 支持 |
| 搜索框 | search_text | 文字颜色 | select | dark/light | "dark" | 支持 |
| 搜索框 | search_visible | 显示搜索框 | boolean | — | true | 支持 |
| 搜索框 | search_dark_follow | 搜索框跟随深色模式 | boolean | — | true | 支持 |
| 时间设置 | clock_time | 时间显示 | boolean | — | true | 支持 |
| 时间设置 | clock_lunar | 农历显示 | boolean | — | true | 支持 |
| 时间设置 | clock_week | 星期显示 | boolean | — | true | 支持 |
| 时间设置 | clock_date | 日期显示 | boolean | — | true | 支持 |
| 时间设置 | clock_24h | 24 小时制 | boolean | — | true | 支持 |
| 时间设置 | clock_second | 精确到秒 | boolean | — | true | 支持 |
| 时间设置 | clock_font | 时间字体 | select | default/mono/serif/round/aileron/corben/frick/dseg | "default" | 支持 |
| 时间设置 | clock_size | 时间大小 | number | 24–160 | 64 | 支持 |
| 时间设置 | clock_color | 时钟文字颜色 | text | — | "#1c1c1e" | 支持 |
| 热榜来源 | hot_override | 热榜来源个人开关 | text | — | "{}" | 支持 |
| 其它设置 | page_cycle | 页面循环滚动 | boolean | — | true | 支持 |
| 其它设置 | menu_hidden | 隐藏侧边菜单 | boolean | — | false | 支持 |
| 其它设置 | menu_pos | 页面菜单位置 | select | left/right | "right" | 支持 |
| 其它设置 | add_button | 新增图标按钮 | boolean | — | true | 支持 |
| 其它设置 | open_new_tab | 始终新页面打开 | boolean | — | true | 支持 |
| 其它设置 | remember_scroll | 记住滚动位置 | boolean | — | true | 支持 |
| 壁纸设置 | wallpaper | 当前壁纸 | text | — | "" | 保留数据 |
| 壁纸设置 | wallpaper_dim | 壁纸遮罩 | number | 0–80 | 20 | 支持 |
| 壁纸设置 | wallpaper_bright | 壁纸亮度 | number | 0–100 | 100 | 支持 |
| 壁纸设置 | wallpaper_blur | 壁纸模糊 | number | 0–40 | 0 | 支持 |
| 壁纸设置 | wallpaper_dark_dim | 深色模式自动压暗 | boolean | — | false | 支持 |
| 壁纸设置 | wall_auto_switch | 壁纸自动随机切换 | select | never/load/hour/day | "never" | 支持 |
| 壁纸设置 | wall_oneclick | 一键换壁纸 | boolean | — | false | 支持 |
| 壁纸设置 | wall_hold_visible | 前台不自动切换 | boolean | — | true | 支持 |
| 底栏设置 | dock_on_page | 书签页显示底栏 | boolean | — | true | 支持 |
| 底栏设置 | dock_home | 首页按钮 | boolean | — | true | 支持 |
| 底栏设置 | dock_on_global | 全站显示底栏 | boolean | — | true | 支持 |
| 底栏设置 | dock_reserve | 页面底部预留高度 | boolean | — | false（0.4.1 起） | 支持 |
| 底栏设置 | dock_exclude | 不显示的页面 | text | — | "" | 支持 |
| 底栏设置 | dock_hide_below | 窄屏隐藏阈值 | number | 320–1920 | 768 | 支持 |
| 底栏设置 | dock_size | 底栏图标大小 | number | 50–100 | 60 | 支持 |
| 底栏设置 | dock_gap | 底栏图标间距 | number | 4–28 | 15 | 支持 |
| 底栏设置 | dock_padding | 内边距 | number | 4–28 | 10 | 支持 |
| 底栏设置 | dock_radius | 底栏圆角 | number | 0–40 | 22 | 支持 |
| 底栏设置 | dock_icon_radius | 底栏图标圆角 | number | 0–26 | 12 | 支持 |
| 底栏设置 | dock_opacity | 背景不透明度 | number | 0–100 | 68 | 支持 |
| 底栏设置 | dock_blur | 底栏毛玻璃 | number | 0–60 | 36 | 支持 |
| 底栏设置 | dock_tint | 玻璃色调 | select | auto/white/blue/dark | "auto" | 支持 |
| 底栏设置 | dock_glass | 玻璃风格 | select | liquid/frost | "liquid" | 支持 |
| 底栏设置 | dock_pos | 底栏位置 | select | center/left/right | "center" | 支持 |
| 底栏设置 | dock_bottom | 距底边 | number | 4–120 | 20 | 支持 |

分布宽度随单位变化：百分比最大 100，像素最大 2000。搜索服务依赖管理员启用；不会新增默认在线请求。

操作入口：

- 登录 / 注册 / 退出 → 个人中心。
- 游客数据主动迁移 → 个人中心。
- 完整备份 / 恢复 ZIP → 数据管理。
- HTML / JSON 合并导入 → 数据管理。
- 最近恢复点 → 数据管理。
- 内置壁纸与我的上传 → 壁纸设置。
- 使用帮助与键盘快捷键 → 使用帮助与扩展。
- Chrome / Edge 轻量扩展 → 使用帮助与扩展。

旧 account/search/engine/hot/icon/dock/clock/wallpaper/other/data ID 均保留；appearance→other、wallpapers→wallpaper、import→data、widgets→components。保存仍走原队列、草稿、版本与错误反馈。图库收藏/分类与引擎集合在对应库里编辑；重置设置不会删除这些集合。
