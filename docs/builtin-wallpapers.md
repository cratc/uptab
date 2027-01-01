# 如何更换壁纸

## 只更换自己的桌面

在导航页打开「设置 → 壁纸设置 → 打开壁纸库」，选择图片并应用。壁纸库支持从本机选图；「仅本机」保存在当前浏览器，登录后也可主动选择同步到账号。选择新图不会更改其他用户的桌面。

## 给整个站点提供新壁纸

在 WordPress 后台「uptab 导航 → 壁纸图库」新增图片，使用媒体库或图片地址，保存并启用。前台壁纸库的「站点图库」中会显示这些图片。这个方式不需要改插件源码，插件升级时也容易维护。图片应使用自己拥有或获准使用的素材。

## 替换随插件发布的 12 张内置壁纸

这些图片在 `assets/wallpapers/`：

- `manifest.json` 记录稳定 ID、名称、分类、原图/缩略图路径、尺寸与许可。
- `full/` 保存 2560×1440 WebP 原图。
- `thumbs/` 保存 480×270 WebP 缩略图。
- `LICENSES.md` 记录作者、来源与许可。

不要只覆盖同名图片：浏览器和服务器可能继续使用旧缓存。项目提供本地替换脚本，自动生成两种尺寸并用内容摘要作为新文件名；稳定 ID 保持不变，所以原先选择了这张内置壁纸的用户会看到替换后的图片。完整备份也通过这个 ID 在目标站点解析图片，不包含内置原图。

脚本需要 Python 和 Pillow，当前本机环境已具备。它只读取本地图片，不会下载素材。先在插件根目录预览：

```powershell
python scripts/replace-builtin-wallpaper.py 'E:/图片/新壁纸.png' --id uptab-abstract-001 --title '晨光薄雾' --license CC0-1.0 --credit '真实作者及来源'
```

确认输出的 ID、图片名称、作者与来源正确后，重复命令并加上 `--apply`：

```powershell
python scripts/replace-builtin-wallpaper.py 'E:/图片/新壁纸.png' --id uptab-abstract-001 --title '晨光薄雾' --license CC0-1.0 --credit '真实作者及来源' --apply
```

脚本会居中裁切为 16:9；小图会放大，建议使用至少 2560×1440 的横向图片。默认命令只预览，不写文件；`--apply` 会先把旧清单、许可和对应原图/缩略图备份到 `release/wallpaper-backups/`，然后更新两张图片及清单、许可。旧图片会保留，方便回退；`release/` 不进入 Git。

当前内置包验证要求保留 12 个条目、四个既有分类以及 CC0-1.0 许可，因此脚本只替换已有 ID，且必须明确传入 `--license CC0-1.0`。不要将来源不明或仅允许个人使用的图片标为 CC0；其他许可的图片可使用上面的「站点图库」方式。若以后调整内置包的数量或许可规则，应同步调整 `frontend/scripts/verify-dist.mjs` 与 `tests/phpunit/test-builtin-wallpapers.php` 中的发布约束。

替换静态图片后无需重新打包 JavaScript。执行资源校验即可：

```powershell
npm.cmd run verify:dist --prefix frontend
```

部署时同步 `assets/wallpapers/` 的清单、许可、新原图和新缩略图，再刷新页面。清单由 WordPress 读取，无需手动操作数据库。如果站点使用了额外的 CDN 或整页缓存，也应清理其页面/接口缓存。

回退时，将对应备份目录的 `manifest.json`、`LICENSES.md`、`full/` 和 `thumbs/` 复制回 `assets/wallpapers/` 并刷新页面；脚本默认保留的旧图片仍可使用。
