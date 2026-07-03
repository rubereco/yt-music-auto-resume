#!/usr/bin/env python3
"""Generate a play-triangle icon as raw PNG bytes. No dependencies."""
import struct, zlib, os

def write_png(path, size, bg=(15,15,15), fg=(255,0,0)):
    w = h = size
    # Triangle vertices (play icon)
    # x in [w*0.32, w*0.72], y centered
    cx, cy = w/2, h/2
    r = w*0.30
    tri = [
        (cx - r*0.6, cy - r),
        (cx - r*0.6, cy + r),
        (cx + r*0.85, cy),
    ]

    def in_triangle(x, y):
        (x1,y1),(x2,y2),(x3,y3) = tri
        d1 = (x-x2)*(y1-y2) - (x1-x2)*(y-y2)
        d2 = (x-x3)*(y2-y3) - (x2-x3)*(y-y3)
        d3 = (x-x1)*(y3-y1) - (x3-x1)*(y-y1)
        neg = (d1<0) or (d2<0) or (d3<0)
        pos = (d1>0) or (d2>0) or (d3>0)
        return not (neg and pos)

    pixels = bytearray()
    for y in range(h):
        pixels.append(0)  # filter type none
        for x in range(w):
            if in_triangle(x, y):
                pixels += bytes(fg)
            else:
                pixels += bytes(bg)

    raw = bytes(pixels)
    compressed = zlib.compress(raw, 9)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff))

    sig = b'\x89PNG\r\n\x1a\n'
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)  # 8-bit RGB
    png = sig + chunk(b'IHDR', ihdr) + chunk(b'IDAT', compressed) + chunk(b'IEND', b'')

    with open(path, 'wb') as f:
        f.write(png)

if __name__ == '__main__':
    icons_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icons')
    os.makedirs(icons_dir, exist_ok=True)
    for size in (48, 96):
        out = os.path.join(icons_dir, f'icon-{size}.png')
        write_png(out, size)
        print(f'wrote {out}')