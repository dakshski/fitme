"""Draws the PNG app icons (a weight plate that is also a roti) with the standard library only."""
import struct, zlib, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / 'public/icons'; OUT.mkdir(parents=True, exist_ok=True)
BG, GOLD, BROWN = (19, 17, 22), (245, 165, 36), (184, 111, 10)
SPOTS = [(24, 23, 2.6, 1.8), (41, 26, 2, 2.8), (38, 41, 3, 1.8), (22.5, 37, 1.8, 2.4)]
def colour(x, y, k):  # 64-unit space; k shrinks the art into the maskable safe zone
    x, y = 32 + (x - 32) / k, 32 + (y - 32) / k
    r = ((x - 32) ** 2 + (y - 32) ** 2) ** .5
    if r > 22 or r < 5: return BG
    if 15.5 <= r <= 17.5 or any(((x - a) / c) ** 2 + ((y - b) / d) ** 2 <= 1 for a, b, c, d in SPOTS): return BROWN
    return GOLD
def make(name, n, k, ss=3):
    rows = []
    for j in range(n):
        row = bytearray([0])
        for i in range(n):
            s = [colour((i + (a + .5) / ss) * 64 / n, (j + (b + .5) / ss) * 64 / n, k) for a in range(ss) for b in range(ss)]
            row += bytes(sum(c[t] for c in s) // len(s) for t in range(3))
        rows.append(bytes(row))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    (OUT / name).write_bytes(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(b''.join(rows), 9)) + ch(b'IEND', b''))
make('icon-192.png', 192, 1.25); make('icon-512.png', 512, 1.25, 2); make('maskable-512.png', 512, 1, 2)
