"""Replace one bundled wallpaper from a local image; dry-run unless --apply."""
import argparse
import hashlib
import io
import json
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path


def image_bytes(image, size, quality):
    from PIL import Image, ImageOps

    result = ImageOps.fit(image, size, Image.Resampling.LANCZOS)
    output = io.BytesIO()
    result.save(output, format="WEBP", quality=quality, method=6)
    return output.getvalue()


def cell(value):
    return str(value).replace("|", "&#124;").replace("\n", " ").replace("\r", " ")


def licenses(items):
    lines = [
        "# 内置壁纸许可",
        "",
        "图片的作者、来源和许可逐项记录如下；原图与缩略图使用相同许可。",
        "清单中的 CC0-1.0 表示提供者明确将对应作品按 CC0 1.0 Universal 提供。",
        "",
        "CC0 许可全文：https://creativecommons.org/publicdomain/zero/1.0/legalcode",
        "",
        "| 稳定 ID | 作品 | 分类 | 许可 | 作者与来源 |",
        "| --- | --- | --- | --- | --- |",
    ]
    for row in items:
        lines.append("| " + " | ".join(cell(row.get(key, "")) for key in ("id", "title", "category", "license", "credit")) + " |")
    lines += ["", "原图为 2560×1440 WebP，缩略图为 480×270 WebP。替换图片保留稳定 ID；文件名中的内容摘要用于更新浏览器缓存。完整备份保存 builtin: 引用，目标安装使用随包资源解析。", ""]
    return "\n".join(lines).encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description="用本地图片替换一张现有内置壁纸；默认仅预览，--apply 才写入。需要 Pillow。")
    parser.add_argument("source", type=Path, help="本地 JPEG、PNG 或 WebP 图片")
    parser.add_argument("--id", required=True, help="manifest.json 中已有的稳定 ID")
    parser.add_argument("--title", required=True, help="图片名称")
    parser.add_argument("--credit", required=True, help="真实作者与来源，不会自动推断许可")
    parser.add_argument("--license", required=True, choices=["CC0-1.0"], help="当前内置包的验证契约要求 CC0-1.0，须明确提供")
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1], help="插件根目录，默认由脚本位置确定")
    parser.add_argument("--apply", action="store_true", help="备份清单和原图片后，写入替换结果")
    args = parser.parse_args()
    from PIL import Image, ImageOps, features

    if not features.check("webp"):
        raise ValueError("当前 Pillow 未启用 WebP 支持")
    if not re.fullmatch(r"uptab-(abstract|nature|city|minimal)-[0-9]{3}", args.id):
        raise ValueError("ID 格式不正确")
    if not args.title.strip() or not args.credit.strip():
        raise ValueError("名称、作者与来源不能为空")
    root = args.root.resolve()
    catalog = root / "assets" / "wallpapers"
    manifest_path = catalog / "manifest.json"
    license_path = catalog / "LICENSES.md"
    original_manifest = manifest_path.read_bytes()
    manifest = json.loads(original_manifest.decode("utf-8-sig"))
    if manifest.get("schema") != 1 or not isinstance(manifest.get("items"), list):
        raise ValueError("壁纸清单格式不正确")
    matches = [row for row in manifest["items"] if row.get("id") == args.id]
    if len(matches) != 1:
        raise ValueError("必须指定清单中唯一存在的 ID；本脚本不增加或删除条目")
    row = matches[0]
    old_files = []
    for key, folder in (("full", "full"), ("thumb", "thumbs")):
        relative = row.get(key, "")
        if not re.fullmatch(folder + r"/[a-z0-9-]+[.]webp", relative):
            raise ValueError("原清单含不安全的文件路径")
        old_file = (catalog / relative).resolve()
        if not old_file.is_relative_to(catalog.resolve()) or not old_file.is_file():
            raise ValueError("原图片不存在或超出资源目录")
        old_files.append(old_file)
    with Image.open(args.source.resolve()) as image:
        if image.format not in {"JPEG", "PNG", "WEBP"} or getattr(image, "is_animated", False):
            raise ValueError("仅接受静态 JPEG、PNG、WebP 图片")
        image = ImageOps.exif_transpose(image).convert("RGB")
        source_size = image.size
        full = image_bytes(image, (2560, 1440), 85)
        thumb = image_bytes(image, (480, 270), 80)
    digest = hashlib.sha256(full + thumb).hexdigest()[:12]
    stem = args.id.removeprefix("uptab-") + "-" + digest
    row.update(title=args.title.strip(), credit=args.credit.strip(), license=args.license,
               full="full/" + stem + ".webp", thumb="thumbs/" + stem + ".webp",
               width=2560, height=1440)
    manifest_bytes = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    license_bytes = licenses(manifest["items"])
    total = len(full) + len(thumb)
    for other in manifest["items"]:
        if other["id"] != args.id:
            total += sum((catalog / other[key]).stat().st_size for key in ("full", "thumb"))
    if total >= 12 * 1024 * 1024:
        raise ValueError("替换后的清单引用资源达到 12 MiB 上限，请先压缩素材")
    result = dict(mode="apply" if args.apply else "dry-run", id=args.id, source_size=source_size,
                  full=row["full"], thumb=row["thumb"], bytes=len(full) + len(thumb),
                  catalog_bytes=total, title=row["title"], license=row["license"], credit=row["credit"])
    if args.apply:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        backup = root / "release" / "wallpaper-backups" / (stamp + "-" + args.id)
        backup.mkdir(parents=True)
        for path in (manifest_path, license_path, *old_files):
            target = backup / path.relative_to(catalog)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, target)
        for relative, content in ((row["full"], full), (row["thumb"], thumb),
                                  ("manifest.json", manifest_bytes), ("LICENSES.md", license_bytes)):
            target = catalog / relative
            temporary = target.with_suffix(target.suffix + ".tmp")
            temporary.write_bytes(content)
            temporary.replace(target)
        result["backup"] = str(backup)
        result["retained_previous_files"] = [str(path.relative_to(catalog)) for path in old_files]
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    try:
        main()
    except (OSError, ValueError, ImportError) as error:
        print("替换失败：" + str(error), file=sys.stderr)
        sys.exit(1)
