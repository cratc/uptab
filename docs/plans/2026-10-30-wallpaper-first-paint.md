# Wallpaper First Paint Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 从其他页面进入导航页时，尽早显示用户当前设置的壁纸，消除默认渐变到自定义图片的闪现。

**Architecture:** 在页面 head 中输出登录用户当前的壁纸设置，游客读取现有 `uptab.guest.data`。一个不依赖 Vue 的背景控制器提前加载当前图片；本地壁纸按 ID 从现有 IndexedDB 单独读取。背景层位于 Vue 挂载点之外，加载提示和桌面共用它；设置加载完成后由 Vue 更新同一个控制器。

**Tech Stack:** WordPress 6.0+ / PHP 7.4+、原生浏览器 JavaScript、IndexedDB、Vue 3、Vite、Vitest、Playwright。

---

用户已选择「尽早显示已设置的壁纸」。保持现有壁纸存储格式、默认渐变、提亮蒙版、亮度、模糊和自动换壁纸设置。已知选择图片而图片尚未就绪时使用主题底色；未设壁纸或初次图片加载失败时才显示默认渐变。之后换图片时保留当前背景，直到下一张可显示；过期的异步请求不得覆盖新选择。

### Task 1: 首屏背景控制器与回归

**Files:**
- Create: `assets/wallpaper.js`
- Create: `assets/wallpaper.css`
- Create: `frontend/tests/wallpaper-first-paint.test.js`

1. 写回归，覆盖 head 恢复服务器设置、游客设置、默认背景、图片解码前后、挂载期间保留壁纸、连续换图、加载失败和存储不可读。
2. 用原生 JS 提前恢复设置并加载图片。只读取当前本地图片，不等待整个图库；释放控制器创建的 object URL。
3. 将默认渐变和独立图片滤镜移入共享 CSS。图片和内容处于独立的层。
4. 运行 `npm.cmd test -- wallpaper-first-paint.test.js`，预期全部通过。

### Task 2: WordPress / Vue 接入

**Files:**
- Modify: `templates/uptab-nav-page.php`
- Modify: `frontend/src/App.vue`
- Modify: `frontend/src/styles.css`
- Modify: `frontend/scripts/verify-dist.mjs`
- Modify: `README.md`

1. 模板在构建资源之前内联背景控制器，仅通过 JSON 输出当前用户的四项壁纸设置。
2. 背景节点放在 `#uptab-app` 外，移除模板与 Vue 的默认背景重复绘制。
3. Vue 在设置初始化后同步背景和三个滤镜参数；初始化前保持 head 恢复的背景。
4. 校验并发布控制器和共享样式，更新背景维护约定。

### Task 3: 生产构建验证

1. `npm.cmd test`：全部业务回归通过。
2. `npm.cmd run build` 与 `npm.cmd run verify:dist`：清单匹配，资源完整。
3. 用 PHP 8.3 与 7.4 对模板执行 `php -l`。
4. 将运行文件复制到现有隔离测试站点，用 Playwright 延迟主应用脚本和 bootstrap，请求完成前检查首屏已使用自定义背景；覆盖游客外链、IndexedDB 本地图、登录用户与恢复默认背景。
5. 记录浏览器结果，关闭本次启动的测试服务。

工作区没有 Git 仓库，修改前保存所改原文件和现有生产构建的 ZIP 快照。

### 完成记录

三项任务已完成。前端 119 项测试、生产构建的 15 项浏览器检查通过，模板在 PHP 8.3.36 / 7.4.33 下语法有效。两份 manifest 和全部 6 个引用资源及共享背景文件均已校验。结果见 `docs/wallpaper-first-paint-browser-results.json` 和 `docs/testing.md`。

原文件与旧构建快照：`C:/Users/zhang/.codex/backups/uptab-nav/wallpaper-first-paint-2026-10-30-88af4c59.zip`。
