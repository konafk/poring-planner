"""tools/pixels.py's fast picture functions against the plain pixel-by-pixel way of doing each. Run: python -m unittest discover tests/tools"""
import os, random, struct, sys, unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools"))
import pixels  # noqa: E402


def picture(rnd, w, h, alphas=(0, 0, 255, 255, 127, 128, 60)):
    return w, h, bytearray(v for _ in range(w * h) for v in (rnd.randrange(256), rnd.randrange(256), rnd.randrange(256), rnd.choice(alphas)))


def slow_shrink(img, W, H):
    w, h, px = img; out = bytearray(W * H * 4)
    for oy in range(H):
        y0, y1 = oy * h // H, max(oy * h // H + 1, (oy + 1) * h // H)
        for ox in range(W):
            x0, x1 = ox * w // W, max(ox * w // W + 1, (ox + 1) * w // W); r = g = b = a = n = 0
            for y in range(y0, y1):
                for x in range(x0, x1):
                    o = (y * w + x) * 4; al = px[o + 3]
                    r += px[o] * al; g += px[o + 1] * al; b += px[o + 2] * al; a += al; n += 1
            if a:
                out[(oy * W + ox) * 4:(oy * W + ox) * 4 + 4] = bytes([r // a, g // a, b // a, a // n])
    return W, H, out


class Pixels(unittest.TestCase):
    def each(self, n=60):
        rnd = random.Random(7)
        for _ in range(n):
            yield rnd, rnd.randint(1, 23), rnd.randint(1, 19)

    def test_shrink(self):
        for rnd, w, h in self.each():
            img = picture(rnd, w, h); W, H = rnd.choice([(w, h), (rnd.randint(1, w), rnd.randint(1, h)), (rnd.randint(1, 30), rnd.randint(1, 30))])
            self.assertEqual(pixels.shrink(img, W, H), slow_shrink(img, W, H))

    def test_layers(self):
        for rnd, w, h in self.each():
            img = picture(rnd, w, h); W, H, m = rnd.randint(1, 30), rnd.randint(1, 30), rnd.random() < .5
            if rnd.random() < .4:
                W, H = w, h
            tint = rnd.choice([(255, 255, 255), (rnd.randrange(256), 40, 255)]); OW, OH = W + 5, H + 4; px = img[2]
            base = picture(rnd, OW, OH, (0, 255))[2]; slow, fast = bytearray(base), bytearray(base)
            for y in range(H):
                for x in range(W):
                    s = ((y * h // H) * w + ((W - 1 - x) if m else x) * w // W) * 4
                    if px[s + 3] >= 128:
                        o = ((y + 3) * OW + x + 2) * 4; slow[o:o + 4] = bytes([*(px[s + c] * tint[c] // 255 for c in range(3)), 255])
            pixels.over(fast, OW, 2, 3, W, H, *pixels.layer(pixels.resample(img, W, H, m), tint))
            self.assertEqual(fast, slow)

    def test_bounds(self):
        for rnd, w, h in self.each():
            img = picture(rnd, w, h, (0,) * 30 + (9,)); px = img[2]
            on = [(x, y) for y in range(h) for x in range(w) if px[(y * w + x) * 4 + 3]]
            self.assertEqual(pixels.bounds(img), on and (min(x for x, _ in on), min(y for _, y in on), max(x for x, _ in on) + 1, max(y for _, y in on) + 1) or None)

    def test_paste(self):
        for rnd, w, h in self.each():
            src = picture(rnd, w, h)[2]; W, H, OW = 12, 10, 40; slow, fast = bytearray(OW * 25 * 4), bytearray(OW * 25 * 4); cx, cy = 14, 12
            for y in range(h):
                for x in range(w):
                    tx, ty = cx + (W - w) // 2 + x, cy + (H - h) // 2 + y
                    if cx <= tx < cx + W and cy <= ty < cy + H:
                        slow[(ty * OW + tx) * 4:(ty * OW + tx) * 4 + 4] = src[(y * w + x) * 4:(y * w + x) * 4 + 4]
            pixels.paste(fast, OW, (cx, cy, W, H), (w, h, src))
            self.assertEqual(fast, slow)

    def test_png_rows(self):
        for rnd, w, h in self.each():
            px = picture(rnd, w, h)[2]; slow, grey = b"", b""
            for y in range(h):
                r = px[y * w * 4:(y + 1) * w * 4]
                slow += b"\1" + bytes(r[i] if i < 4 else (r[i] - r[i - 4]) & 255 for i in range(len(r)))
                grey += b"\0" + bytes(r[x * 4] if r[x * 4 + 3] else 0 for x in range(w))
            self.assertEqual(pixels.filtered(w, h, px), slow); self.assertEqual(pixels.grey(w, h, px), grey)

    def test_sprite_pictures(self):
        for rnd, w, h in self.each():
            idx = bytes(rnd.choice([0, 0, 0, rnd.randrange(256)]) for _ in range(w * h)); pal = rnd.randbytes(1024); packed = bytearray(); i = 0
            while i < len(idx):
                n = 1
                while idx[i] == 0 and i + n < len(idx) and idx[i + n] == 0 and n < 255:
                    n += 1
                packed += bytes([0, n]) if idx[i] == 0 else idx[i:i + 1]; i += n
            self.assertEqual(pixels.runs(bytes(packed)), idx)
            px, grey = pixels.paletted(idx, pal, w * h)
            self.assertEqual(px, b"".join(pal[c * 4:c * 4 + 3] + b"\xff" if c else bytes(4) for c in idx))
            self.assertEqual(grey, b"".join(bytes([c, c, c, 255]) if c else bytes(4) for c in idx))
            raw = rnd.randbytes(w * h * 4)
            self.assertEqual(pixels.abgr_flipped(raw, w, h), b"".join(raw[((h - 1 - y) * w + x) * 4:][:4][::-1] for y in range(h) for x in range(w)))

    def test_bmp(self):
        for rnd, w, h in self.each():
            for bpp in (8, 24, 32):
                n = bpp // 8; stride = (w * n + 3) // 4 * 4; pal = bytearray(rnd.randbytes(1024)) if n == 1 else b""
                if n == 1:
                    pal[4:8] = b"\xff\x00\xff\0"                                     # colour 1: magenta
                rows = [bytes(rnd.choice([1, rnd.randrange(256)]) for _ in range(w)) if n == 1
                        else b"".join(rnd.choice([b"\xff\x02\xfe\0", rnd.randbytes(4)])[:n] for _ in range(w)) for _ in range(h)]
                off = 54 + len(pal); down = rnd.choice([1, -1])
                b = b"BM" + struct.pack("<IIIIiiHHIIIIII", 0, 0, off, 40, w, h * down, 1, bpp, 0, 0, 0, 0, 0, 0) + pal
                b += b"".join(r.ljust(stride, b"\0") for r in (rows[::-1] if down > 0 else rows))
                want = bytearray()
                for r in rows:
                    for x in range(w):
                        bl, g, rd = pal[r[x] * 4:r[x] * 4 + 3] if n == 1 else r[x * n:x * n + 3]
                        want += bytes([rd, g, bl, 0 if rd >= 0xfe and g <= 3 and bl >= 0xfe else 255])
                self.assertEqual(pixels.bmp(b), (w, h, want))

    def test_black_to_clear(self):
        for rnd, w, h in self.each():
            px = picture(rnd, w, h)[2]; want = bytearray()
            for k in range(0, len(px), 4):
                m = max(px[k:k + 3]); want += bytes([*(v * 255 // m for v in px[k:k + 3]), m * px[k + 3] // 255]) if m and px[k + 3] else bytes(4)
            self.assertEqual(pixels.black_to_clear(px), want)

    def test_pool(self):
        self.assertEqual(pixels.pool(abs, range(-5, 5)), [5, 4, 3, 2, 1, 0, 1, 2, 3, 4])


if __name__ == "__main__":
    unittest.main()
