#!/usr/bin/env python3
"""Package the extension into both .xpi (Firefox/Zen) and .zip (Chrome/Edge/Brave/Arc)."""
import os, sys, zipfile, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_XPI = os.path.join(ROOT, 'yt-music-auto-resume.xpi')
OUT_ZIP = os.path.join(ROOT, 'yt-music-auto-resume-chrome.zip')

# Files / dirs that must be in the package.
REQUIRED = [
    'manifest.json',
    'content.js',
    'background.js',
    'popup.html',
    'popup.css',
    'popup.js',
    'icons',
]

def should_skip(path):
    base = os.path.basename(path)
    if base.startswith('.'): return True
    if base.endswith('.xpi'): return True
    if base == 'build.py': return True
    if base == 'build_icons.py': return True
    if base == 'README.md': return True
    if base == '__pycache__': return True
    return False

def collect_files():
    files = []
    for entry in REQUIRED:
        full = os.path.join(ROOT, entry)
        if os.path.isfile(full):
            files.append((full, entry))
        elif os.path.isdir(full):
            for dirpath, dirnames, filenames in os.walk(full):
                # skip hidden
                dirnames[:] = [d for d in dirnames if not d.startswith('.')]
                for fn in filenames:
                    if fn.startswith('.'): continue
                    fp = os.path.join(dirpath, fn)
                    rel = os.path.relpath(fp, ROOT).replace(os.sep, '/')
                    files.append((fp, rel))
    return files

def main():
    files = collect_files()
    if not os.path.exists(os.path.join(ROOT, 'manifest.json')):
        print('ERROR: manifest.json missing', file=sys.stderr)
        return 1

    # sanity: required entries
    have = {rel for _, rel in files}
    for r in REQUIRED:
        if r != 'icons' and r not in have:
            print(f'ERROR: missing {r}', file=sys.stderr)
            return 1

    # Build the zip once, then copy/rename.
    tmp_zip = os.path.join(ROOT, '.build-tmp.zip')
    if os.path.exists(tmp_zip):
        os.remove(tmp_zip)

    with zipfile.ZipFile(tmp_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        # manifest.json first
        manifest_path = os.path.join(ROOT, 'manifest.json')
        z.write(manifest_path, 'manifest.json')
        for full, rel in files:
            if rel == 'manifest.json':
                continue
            z.write(full, rel)

    if os.path.exists(OUT_XPI):
        os.remove(OUT_XPI)
    if os.path.exists(OUT_ZIP):
        os.remove(OUT_ZIP)
    shutil.copy(tmp_zip, OUT_XPI)
    shutil.copy(tmp_zip, OUT_ZIP)
    os.remove(tmp_zip)

    for label, path in [('Firefox .xpi', OUT_XPI), ('Chrome .zip', OUT_ZIP)]:
        print(f'Built {label}: {path} ({os.path.getsize(path)} bytes, {len(files)} entries)')
    for _, rel in sorted(files):
        if rel != 'manifest.json':
            print(f'  + {rel}')

if __name__ == '__main__':
    sys.exit(main())