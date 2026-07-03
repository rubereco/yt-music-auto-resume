#!/usr/bin/env python3
"""Package the source folder (no .xpi, no build scripts) for sharing."""
import os, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'yt-music-auto-resume-source.zip')

EXCLUDE = {
    'build.py', 'build_icons.py', 'build_source.py',
    'web-ext-config.cjs', '.web-ext-ignore',
    'yt-music-auto-resume.xpi', 'yt-music-auto-resume-source.zip',
    '__pycache__',
}
EXCLUDE_DIRS = {'.git', '__pycache__', 'node_modules', 'scripts'}

def collect():
    out = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in EXCLUDE_DIRS and not d.startswith('.')]
        for fn in filenames:
            if fn in EXCLUDE or fn.startswith('.'): continue
            fp = os.path.join(dirpath, fn)
            rel = os.path.relpath(fp, ROOT).replace(os.sep, '/')
            out.append((fp, rel))
    return out

def main():
    files = collect()
    if os.path.exists(OUT): os.remove(OUT)
    with zipfile.ZipFile(OUT, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for full, rel in sorted(files):
            z.write(full, rel)
    print(f'Built {OUT} ({os.path.getsize(OUT)} bytes, {len(files)} entries)')
    for _, rel in sorted(files):
        print(f'  + {rel}')

if __name__ == '__main__':
    main()