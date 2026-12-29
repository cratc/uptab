"""Build a reviewed WordPress runtime ZIP and verify each archived file."""
from pathlib import Path, PurePosixPath
import hashlib, json, re, stat, time, zipfile


def runtime_entry(name, directory=False):
    """Set portable Linux permissions instead of writestr's owner-only default."""
    entry = zipfile.ZipInfo(name, date_time=time.localtime()[:6])
    entry.create_system = 3  # Unix attributes, even when built on Windows.
    entry.compress_type = zipfile.ZIP_DEFLATED
    mode = (stat.S_IFDIR | 0o755) if directory else (stat.S_IFREG | 0o644)
    entry.external_attr = mode << 16
    if directory:
        entry.external_attr |= 0x10  # DOS directory flag for Windows extractors.
    return entry


def write_runtime_file(package, name, data):
    # Explicit directory entries prevent extractors from choosing private modes.
    for parent in reversed(PurePosixPath(name).parents):
        if parent == PurePosixPath('.'):
            continue
        directory = parent.as_posix() + '/'
        if directory not in package.namelist():
            package.writestr(runtime_entry(directory, directory=True), b'', compresslevel=9)
    package.writestr(runtime_entry(name), data, compresslevel=9)


def verify_runtime_permissions(package):
    names = set(package.namelist())
    for entry in package.infolist():
        expected = (stat.S_IFDIR | 0o755) if entry.is_dir() else (stat.S_IFREG | 0o644)
        assert entry.create_system == 3, f'Non-Unix ZIP attributes: {entry.filename}'
        assert entry.external_attr >> 16 == expected, f'Unsafe ZIP permissions: {entry.filename}'
        for parent in PurePosixPath(entry.filename.rstrip('/')).parents:
            if parent != PurePosixPath('.'):
                assert parent.as_posix() + '/' in names, f'Missing directory entry: {parent}'
    return {'files': '0644', 'directories': '0755', 'directory_entries': sum(entry.is_dir() for entry in package.infolist())}


root = Path(__file__).resolve().parent.parent
source = (root / 'uptab-nav.php').read_text(encoding='utf-8')
version = re.search(r"define\( 'UPTAB_NAV_VERSION', '([^']+)'", source).group(1)
assert re.search(r'Version:\s+([^\s]+)', source).group(1) == version, 'Plugin header version mismatch'
assert json.loads((root / 'frontend/package.json').read_text(encoding='utf-8'))['version'] == version, 'Frontend version mismatch'
output = root / 'release'
output.mkdir(exist_ok=True)
files = [root / name for name in ['uptab-nav.php', 'uninstall.php', 'README.md', 'THIRD-PARTY-NOTICES.md']]
for folder in ['includes', 'templates', 'assets']:
    files.extend(p for p in (root / folder).rglob('*') if p.is_file())
for name in ['round1-user-guide.md', 'round1-migration.md', 'round1-dependencies.md', 'user-guide.md', 'round2-migration.md', 'round2-dependencies.md', 'round2-acceptance.md', 'round2-holiday-source.json', 'round2-service-checks.json', 'round2-weather-live.json', 'extension-install.md', 'round3-migration.md', 'round3-settings-inventory.md', 'round3-acceptance.md']:
    files.append(root / 'docs' / name)
release_notes = root / 'docs' / f'release-{version}.md'
if release_notes.is_file():
    files.append(release_notes)
manifest1 = (root / 'assets/dist/manifest.json').read_bytes()
assert manifest1 == (root / 'assets/dist/.vite/manifest.json').read_bytes(), 'Manifest mismatch'
archive = output / f'uptab-nav-{version}.zip'
records = []
with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as package:
    for path in sorted(set(files)):
        relative = path.relative_to(root).as_posix()
        assert not any(part in relative.split('/') for part in ['node_modules', 'vendor', 'tests', 'release'])
        data = path.read_bytes()
        write_runtime_file(package, 'uptab-nav/' + relative, data)
        records.append({'path': relative, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
with zipfile.ZipFile(archive) as package:
    assert package.testzip() is None
    archive_permissions = verify_runtime_permissions(package)
    for row in records:
        assert hashlib.sha256(package.read('uptab-nav/' + row['path'])).hexdigest() == row['sha256']
result = {'version': version, 'archive': archive.name, 'bytes': archive.stat().st_size, 'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(), 'archive_permissions': archive_permissions, 'files': records}
(output / f'uptab-nav-{version}-manifest.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'Package verified: {len(records)} files, {archive_permissions["directory_entries"]} directories, modes 0644/0755, {result["bytes"]} bytes, SHA256 {result["sha256"]}')

catalog = json.loads((root / 'assets/wallpapers/manifest.json').read_text(encoding='utf-8'))
assert len(catalog['items']) == 12 and len(set(w['id'] for w in catalog['items'])) == 12
with zipfile.ZipFile(archive) as package:
    for row in catalog['items']:
        for key in ['full', 'thumb']:
            assert package.read('uptab-nav/assets/wallpapers/' + row[key])
    assert package.read('uptab-nav/assets/wallpapers/LICENSES.md')
extension_manifest = json.loads((root / 'browser-extension/manifest.json').read_text(encoding='utf-8'))
assert extension_manifest['manifest_version'] == 3
assert sorted(extension_manifest['permissions']) == ['activeTab', 'scripting', 'storage']
assert 'host_permissions' not in extension_manifest and 'externally_connectable' not in extension_manifest
for relative in [extension_manifest['background']['service_worker'], extension_manifest['chrome_url_overrides']['newtab'], extension_manifest['options_ui']['page'], extension_manifest['action']['default_popup'], *extension_manifest['icons'].values()]:
    assert (root / 'browser-extension' / relative).is_file(), f'Missing extension asset: {relative}'
extension_archive = output / f'uptab-nav-extension-{extension_manifest["version"]}.zip'
extension_records = []
with zipfile.ZipFile(extension_archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as package:
    for path in sorted((root / 'browser-extension').rglob('*')):
        if not path.is_file(): continue
        name = path.relative_to(root / 'browser-extension').as_posix()
        assert not any(part in ['node_modules', 'tests', 'profiles'] for part in path.parts)
        data = path.read_bytes(); write_runtime_file(package, 'uptab-nav-extension/' + name, data)
        extension_records.append({'path': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
with zipfile.ZipFile(extension_archive) as package:
    assert package.testzip() is None
    extension_permissions = verify_runtime_permissions(package)
    for row in extension_records:
        assert hashlib.sha256(package.read('uptab-nav-extension/' + row['path'])).hexdigest() == row['sha256']
result = {'version': extension_manifest['version'], 'archive': extension_archive.name, 'bytes': extension_archive.stat().st_size, 'sha256': hashlib.sha256(extension_archive.read_bytes()).hexdigest(), 'archive_permissions': extension_permissions, 'permissions': extension_manifest['permissions'], 'optional_host_permissions': extension_manifest['optional_host_permissions'], 'files': extension_records}
(output / f'uptab-nav-extension-{extension_manifest["version"]}-manifest.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(f'Extension package verified: {len(extension_records)} files, {extension_permissions["directory_entries"]} directories, modes 0644/0755, {result["bytes"]} bytes')
