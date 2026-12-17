#!/usr/bin/env python3
"""Cross-compile and package the Windows preview; cargo-xwin and LLVM must be installed."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'app/src-tauri/Cargo.toml'
TARGET = 'x86_64-pc-windows-msvc'
VERSION = json.loads((ROOT / 'app/src-tauri/tauri.conf.json').read_text())['version']
OUT = ROOT / 'dist/v0.1'


def metadata():
    command = ['cargo', 'metadata', '--locked', '--format-version', '1', '--filter-platform', TARGET, '--manifest-path', str(MANIFEST)]
    return json.loads(subprocess.check_output(command, text=True))


def notices(meta):
    license_dir = Path(__file__).resolve().parent / 'licenses'
    upstream = json.loads((license_dir / 'sources.json').read_text(encoding='utf-8'))
    lines = ['Windowseat Desktop third-party dependency notices', 'This list includes target and build dependencies resolved by Cargo.', '']
    missing = []
    for pkg in sorted((p for p in meta['packages'] if p['source']), key=lambda p: (p['name'], p['version'])):
        parent = Path(pkg['manifest_path']).parent
        files = sorted(
            p for p in parent.iterdir()
            if p.name.casefold().startswith(('license', 'licence', 'copying', 'notice'))
            and p.is_file() and 0 < p.stat().st_size < 100000
        )
        if pkg.get('license_file'):
            candidate = parent / pkg['license_file']
            if candidate.is_file() and candidate not in files:
                files.append(candidate)
        lines.extend([f"===== {pkg['name']} {pkg['version']} =====", 'License: ' + (pkg.get('license') or 'See license file'), 'Repository: ' + (pkg.get('repository') or 'Not specified')])
        key = f"{pkg['name']}@{pkg['version']}"
        if not files and key in upstream and pkg['source'] == 'registry+https://github.com/rust-lang/crates.io-index':
            fallback = upstream[key]
            files.append(license_dir / fallback['file'])
            lines.append('License text source: ' + fallback['text_url'])
            if 'source_code_url' in fallback:
                lines.append('Exact crate source code: ' + fallback['source_code_url'])
        texts = [(file.name, file.read_text(encoding='utf-8', errors='replace')) for file in files]
        if not any(text.strip() for _, text in texts):
            missing.append(key)
        for name, text in texts:
            lines.extend(['--- ' + name + ' ---', text])
        lines.append('')
    return '\n'.join(lines), missing


def main():
    manifest = str(MANIFEST)
    subprocess.run(['cargo', 'xwin', 'build', '--locked', '--release', '--target', TARGET, '--manifest-path', manifest], check=True)
    meta = metadata()
    executable = Path(meta['target_directory']) / TARGET / 'release/windowseat.exe'
    if not executable.is_file():
        raise FileNotFoundError(executable)
    text, missing = notices(meta)
    if missing:
        sys.exit('Cannot package: missing third-party license text for ' + ', '.join(missing))
    OUT.mkdir(parents=True, exist_ok=True)
    archive = OUT / f'windowseat-v{VERSION}-win64.zip'
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as package:
        package.write(executable, 'windowseat.exe')
        for name in ('LICENSE', 'README.zh-CN.md', 'README.en.md', 'README.ja.md'):
            package.write(ROOT / name, name)
        package.writestr('THIRD-PARTY-NOTICES.txt', text)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    checksum = archive.with_name(archive.name + '.sha256')
    checksum.write_text(digest + '  ' + archive.name + '\n', encoding='ascii')
    with zipfile.ZipFile(archive) as package:
        if package.testzip() is not None:
            raise RuntimeError('zip integrity failure')
    print(f'{archive}: {archive.stat().st_size} bytes; sha256 {digest}')


if __name__ == '__main__':
    main()
