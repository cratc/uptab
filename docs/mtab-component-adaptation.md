# 从 mTab 借鉴组件与界面风格

日期：2026-11-07。对象：uptab-nav 0.4.1 前端（`frontend/src/`），参照物为 mTab 3.2.6 的
前端产物（`public/dist/assets/`，已构建、无 sourcemap）。

这份文档回答两件事：

1. mTab 的界面风格和桌面组件，哪些值得抄、哪些抄了会打架；
2. 怎么按 uptab 自己的契约落地，而不是把 mTab 那套搬过来。

本轮已按下面的结论实装三个组件：**纪念日**、**摸鱼倒计时**、**今日诗词**（见「已落地」一节）。

## 1. 两个产品的设计语言不是一回事

这是最先要认清的一点 —— 直接「照抄 mTab 界面」会让 uptab 变丑，因为底子是两套。

| 维度 | mTab 3.2.6 | uptab 0.4.1 |
|---|---|---|
| UI 基座 | Element Plus（CSS 里大量 `--el-*`、`.el-icon`） | 自研，无 UI 框架 |
| 圆角 | 4 / 8 / 10 / 12 px，最大 16 | 8 / 12 / 16 / 22 px + pill(999)，四档命名 token |
| 材质 | 少量 `backdrop-filter`，多数是实色卡片 | 「浅色玻璃」全局语言，浮层统一毛玻璃 |
| 变量 | 运行期注入 `--iconRadius` 等，命名零散 | `--ut-*` 前缀成体系，浅深两套 |
| 前端 | 压缩产物，**无 sourcemap** | 源码 + Vite，可读可改 |
| 组件注册 | 后端下发 `name/name_en/tips/src`（数据驱动） | 前端 `import.meta.glob` 自动发现（代码驱动） |

**结论**：mTab 值得借的是**组件的功能定义与信息分层**，不是它的像素与类名。
视觉一律走 uptab 既有的 `--ut-*` token，否则深色模式和「更好的圆角」这类全局设置会错乱。

mTab 的圆角实测分布（从压缩 CSS 里数的）：4px 出现 189 次、8px 130 次、2px 125 次 —— 整体比 uptab 更「方」。
uptab 的 22px + 毛玻璃是 iOS 语言，照搬 mTab 的 4px 会失去产品辨识度。

## 2. mTab 的组件清单（实测 21 个）

从压缩 bundle 里的注册表 `{name, name_en, tips}` 提取，按 uptab 是否已有分类：

### 与 uptab 重叠（6 个）——不重复做

| mTab | uptab 现状 |
|---|---|
| weather 天气 | 已有，且比 mTab 更克制（Open-Meteo + 手动选城，不精确定位） |
| calendar 日历 | 已有（含农历、节假日、当天待办） |
| countdown 倒计时 | 已有（内置节日 + 农历春节表） |
| noteApp 记事本 | 已有（笔记/待办一体 + markdown） |
| todo 待办事项 | 已并入笔记组件的「待办」视图 |
| topSearch 热搜 | 已有（管理员维护来源 + 用户开关） |

### uptab 没有、值得借（4 个，本轮已做 3 个）

| mTab | 建议 | 状态 |
|---|---|---|
| commemorate 纪念日 | **做**。纯本地计算，无外部依赖，与倒计时是天然一对 | ✅ 已落地 |
| moyu 摸鱼倒计时 | **做**。纯本地计算，「打工感」强，传播性好 | ✅ 已落地 |
| poetry 今日诗词 | **做**。内置诗句即可，不必联网 | ✅ 已落地 |
| pomodoro 番茄钟 | uptab **已有**，无需借 | — |

### uptab 没有、不建议现在做（14 个）

这些的共同点是**要么重外部依赖，要么重后端，要么与 uptab 定位冲突**：

| mTab | 为什么先不做 |
|---|---|
| ai AI 助手 | 需要模型 key、流式对话、对话表，是独立子产品，不是磁贴 |
| devTools 开发者工具箱 | 20+ 工具，体量等于一个小站点，该单开页面而非塞进磁贴 |
| imageConversion 图片格式转换 | 需要 canvas/wasm 处理，重客户端，桌面导航页不该承担 |
| jsonFormat / amountConversion | 单页工具，做成磁贴价值低，可从开发者工具箱衍生 |
| food 今天吃什么 | 轻，但没有数据支撑就是随机数，可后置 |
| veryu/muyu 电子木鱼 | 有情绪价值，但需要音效与动画素材，可后置 |
| wallpaper 壁纸小组件 | uptab 壁纸系统更完整（分类/收藏/上传/随机），不需要小组件 |
| bookmarkImport 导入书签 | uptab **已有** HTML/JSON 合并导入，做得比 mTab 细 |
| searchEngine 搜索引擎 | uptab 已有独立的引擎设置分区 |
| announcement 公告栏 | 依赖站长的公告后台与表结构，属管理侧而非用户组件 |
| addIcon 添加标签 | uptab 用「+」按钮与右键菜单，不需要独立磁贴 |

## 3. uptab 的组件契约（照这个写，零后端改动）

关键点：**纯前端组件不需要动 PHP**。`frontend/src/widgets/index.js` 用
`import.meta.glob('./*/index.js', { eager: true })` 自动发现，网格、右键菜单、市场都只读
这份说明。后端 `includes/widgets/index.php` 只登记**需要外部数据**的组件（目前 weather、hot）。

一个目录里放这些：

```
frontend/src/widgets/<type>/
  index.js        说明：type/label/desc/category/order/sizes/defaults/fields/hint/component/window/onOpen
  <Type>Tile.vue  磁贴（必须包在 WidgetFrame 里）
  <Type>Window.vue 可选：大窗口，走 state.dailyWindow
  <algo>.js       可选：纯逻辑，便于单测
```

### 硬性约定（踩过的坑）

1. **磁贴必须用 `WidgetFrame` 包住**，拖拽、右键、勾选、圆角、名称全在它里面，别自己写。
2. `WidgetFrame` 已提供 `data-item-id` / `data-item-kind` / `data-drop-kind` —— 手工加会与拖拽冲突。
3. **字号跟着 `--ut-icon-size` 走**：`font-size: calc(var(--ut-icon-size) * 0.155)`，
   这样改外观设置时整块等比缩放，不用另配一套。
4. **别引用 mTab 的 `--el-*` 或 `--iconRadius`**，用 `--ut-*`。
5. 大窗口统一用 `.daily-mask` / `.daily-window` 两个类（已在 `styles.css` 定义），
   窗口组件里不要再写弹窗外壳。
6. 需要外部数据才去 `includes/widgets/<type>.php` 自登记；纯本地组件一个字都不用加。
7. `fields` 支持 `select` / `number` / `datetime` / `text`，表单由 `WidgetSettings.vue` 自动渲染 ——
   加设置项只改 `index.js`，不动任何视图文件。

## 4. 已落地：三个新组件

### 纪念日 `anniversary`

- 文件：`widgets/anniversary/{index.js,AnniversaryTile.vue,AnniversaryWindow.vue,anniversary.js}`
- 两种口径：`countup` 正数第几天（起始当天算第 1 天）、`anniversary` 倒数到下一个周年。
- 尺寸：1×1 只报数字；1×2 / 2×1 报名字+数字+日期；2×2 起展开归属信息。
- 边界处理：起始日在未来不报负数；2 月 29 日在无 29 日的年份**顺延到 3 月 1 日**（不往前挪到 28 日）；
  日期解析不了返回 `null` 而不是抛异常。
- 相对 mTab 的改进：区分「第几天」与「第几周年」两种语义；跨零点自动走一步（30 秒轮询）。

### 摸鱼倒计时 `moyu`

- 文件：`widgets/moyu/{index.js,MoyuTile.vue,moyu.js}`
- 报三件事：离下班还有多久、今天过了多少、已到手多少钱。
- 尺寸：1×1 单数字；1×2 / 2×1 倒计时+进度条；2×2 起三块+进度条。
- 边界处理：**夜班**（下班早于上班）按次日算；空档时段（如 22:00→06:00 的下午 3 点）算
  「还没上班」，`left` 报距上班时长；下班整点算 `after`，不落到空档。
- 钱按「月薪 ÷ 当月工作日 × 已工作比例」估，**只算周一~周五，不查法定节假日**（那要年度表，且每年变），
  口径写在 `index.js` 的 hint 里，不假装精确。
- 相对 mTab 的改进：显式处理夜班与空档两个状态机分支；月薪为空时该项不显示，不倒推 0。

### 今日诗词 `poetry`

- 文件：`widgets/poetry/{index.js,PoetryTile.vue,poems.js}`
- 内置 **32 句公有领域**古诗词，**不联网**——外部诗词 API 随时会挂，而组件价值是「打开就有」。
- 每天一句用日期算稳定下标（同一天刷新恒定，换天才换），不用随机数，避免每次刷新跳句。
- 也可在设置里锁定某一句（`fields` 里给了 14 个常用选项）。
- 相对 mTab 的改进：mTab 的诗词走后端接口，uptab 这版把数据放前端，离线可用、零后端。

## 5. 验证

```
cd frontend
npx vitest run --testTimeout=30000   # 34 文件 / 186 测试全过
npm run build                        # 259 modules，产物 495.89 kB（gzip 173.48 kB）
npm run verify:dist                  # Build verified + Builtin catalog verified
```

新增测试 26 个：`tests/anniversary-widget.test.js`(8)、`tests/moyu-widget.test.js`(13)、
`tests/poetry-widget.test.js`(5)。测试过程真实抓出两个缺陷，已修：

1. `shift()` 原先把夜班空档（15:00）也推到次日轴，误判成「已下班」；
2. `earned()` 隐式取 `new Date()`，跨零点时与 `shift()` 的参考日错配，且不可测 —— 改为显式传 `now`。

> 注：`npm test` 默认 5s 超时 + jsdom 每文件重建（34 次、累计 67s），
> `round2-reliability` 与 `session-ui` 两个**既有**测试在满载时会超时，
> 与本轮改动无关，单独跑或加 `--testTimeout=30000` 即通过。可考虑 `pool: 'vmThreads'` 改善。

## 6. 下一步建议（按性价比排序）

1. **「今天吃什么」`food`** —— 纯本地数组，十几行就能做完，与诗词同一个模式。
2. **轻量工具类磁贴**（时间戳转换、编码转换、金额大写）—— 各是一个纯函数 + 一个小表单，
   按 uptab 契约可以各占一个目录，不必做成 mTab 那种重工具箱。
3. **电子木鱼 `muyu`** —— 需要一张图 + WebAudio 一声音，情绪价值明确，但有素材依赖。
4. **不要做** mTab 的 AI 助手与图片格式转换：前者是独立子产品（要模型 key 与对话表），
   后者重客户端处理，都不该由桌面导航页承担。

## 7. 可复核依据

| 结论 | 依据 |
|---|---|
| mTab 是 Element Plus 基座 | mTab 产物 CSS 中 `--el-border-radius-base` 出现 37 次 |
| mTab 圆角分布更方 | 压缩 CSS 中 `border-radius` 取值统计：4px 189 / 8px 130 / 2px 125 |
| mTab 组件共 21 个 | 压缩 JS 中 `{name, name_en, tips}` 注册表匹配 14 条 + 图标路径补齐 |
| uptab 视觉为自研玻璃语言 | `frontend/src/styles.css:11-89`（`--ut-*` 定义）、`:210`（深色覆盖） |
| 纯前端组件零后端改动 | `frontend/src/widgets/index.js:11`（`import.meta.glob`） |
| 后端只登记需外部数据的组件 | `includes/widgets/index.php:120-126`（glob 挂载 + 注释） |
| 大窗口统一走 dailyWindow | `frontend/src/App.vue:147`、`:357`；`styles.css:9`（`.daily-tile`/`.daily-mask`） |
