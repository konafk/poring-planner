"""Fast picture work for the client exports, with the standard library only: whole rows and colour channels at a time (slices,
bytes.translate, and big integers as byte vectors) instead of a pixel at a time, and pool() to spread independent pieces over the
computer's cores.

A picture is (w, h, px): px its RGBA bytes, 4 a pixel, top row first. tests/tools/test_pixels.py checks each function against the plain
pixel-by-pixel version it stands in for.
"""
import os, re, struct, zlib
from concurrent.futures import ProcessPoolExecutor
from itertools import accumulate
from operator import add, floordiv, itemgetter, mul, sub

SOLID = bytes(0 if v < 128 else 255 for v in range(256))    # an alpha drawn or not: the client's sprites have no half-seen pixels
SOME = bytes(0 if v == 0 else 255 for v in range(256))


def _getter(ix):
    """The items of a sequence at ix, as a tuple (itemgetter gives a bare item for one index)."""
    return itemgetter(*ix) if len(ix) > 1 else lambda s: (s[ix[0]],)


def _and(a, b):
    """a & b, byte by byte."""
    return (int.from_bytes(a, "little") & int.from_bytes(b, "little")).to_bytes(len(a), "little")


def _spread(a):
    """Each byte of a four times: an alpha channel as a mask over RGBA pixels."""
    out = bytearray(len(a) * 4)
    for c in range(4):
        out[c::4] = a
    return out


def runs(src):
    """An SPR picture's palette indices from its packed form: a 0 is followed by how many 0s it stands for."""
    return re.sub(rb"\0(.)", lambda m: bytes(m[1][0]), src, flags=re.S)


def paletted(idx, pal, n):
    """(RGBA, the indices as grey RGBA) of n pixels from their palette indices, colour 0 see-through; pal has 4 bytes a colour."""
    idx = idx[:n].ljust(n, b"\0")
    px, ipx, alpha = bytearray(n * 4), bytearray(n * 4), idx.translate(SOME)
    for c in range(3):
        px[c::4] = idx.translate(b"\0" + pal[4 + c:1024:4]); ipx[c::4] = idx
    px[3::4] = ipx[3::4] = alpha
    return px, ipx


def abgr_flipped(b, w, h):
    """RGBA, top row first, from ABGR pixels stored bottom row first."""
    b = b"".join(b[y * w * 4:(y + 1) * w * 4] for y in range(h - 1, -1, -1))
    px = bytearray(w * h * 4)
    for c in range(4):
        px[c::4] = b[3 - c::4]
    return px


def bmp(b):
    """A BMP as (w, h, RGBA), magenta (the client's see-through colour) at alpha 0."""
    off, = struct.unpack("<I", b[10:14]); hsize, w, h = struct.unpack("<Iii", b[14:26]); bpp, = struct.unpack("<H", b[28:30])
    if bpp not in (8, 24, 32):
        raise ValueError(f"{bpp}-bit BMP")
    H, stride = abs(h), (w * bpp // 8 + 3) // 4 * 4
    n = bpp // 8; rows = b"".join(b[off + y * stride:off + y * stride + w * n] for y in (range(H - 1, -1, -1) if h > 0 else range(H)))
    if n == 1:
        pal = b[14 + hsize:off].ljust(1024, b"\0"); r, g, bl = (rows.translate(pal[c:1024:4]) for c in (2, 1, 0))
    else:
        r, g, bl = rows[2::n], rows[1::n], rows[0::n]
    hi, lo = bytes(255 if v >= 0xfe else 0 for v in range(256)), bytes(255 if v <= 3 else 0 for v in range(256))
    clear = _and(_and(r.translate(hi), g.translate(lo)), bl.translate(hi))
    px = bytearray(w * H * 4)
    px[0::4], px[1::4], px[2::4], px[3::4] = r, g, bl, clear.translate(bytes(range(255, -1, -1)))
    return w, H, px


def resample(img, W, H, mirror=False):
    """The picture at W x H by its nearest pixels, turned over left to right when mirrored, as the client draws a scaled layer."""
    w, h, px = img
    if (W, H) == (w, h) and not mirror:
        return px
    src = memoryview(px).cast("I"); out = bytearray(W * H * 4)
    xs = [(W - 1 - x if mirror else x) * w // W for x in range(W)]; pick = struct.Struct(f"{W}I").pack; get = _getter(xs); last = row = None
    for y in range(H):
        sy = y * h // H
        if sy != last:
            row, last = pick(*get(src[sy * w:sy * w + w])), sy
        out[y * W * 4:(y + 1) * W * 4] = row
    return out


def layer(px, tint):
    """A layer's (pixels, mask) for over(): in its tint, only the pixels at least half opaque, and those fully so."""
    alpha = bytes(px[3::4]).translate(SOLID)
    if tint != (255, 255, 255):
        px = bytearray(px)
        for c, t in enumerate(tint):
            px[c::4] = bytes(px[c::4]).translate(bytes(v * t // 255 for v in range(256)))
    mask = _spread(alpha); px = bytearray(_and(bytes(px), mask)); px[3::4] = alpha
    return px, mask


def over(out, OW, x0, y0, W, H, px, mask):
    """Draw a layer() W x H onto out (OW wide) at x0, y0."""
    num = int.from_bytes
    for y in range(H):
        o = ((y0 + y) * OW + x0) * 4; s = y * W * 4; n = W * 4
        m = num(mask[s:s + n], "little")
        if m:
            old = num(out[o:o + n], "little")
            out[o:o + n] = (old ^ ((old ^ num(px[s:s + n], "little")) & m)).to_bytes(n, "little")


def bounds(img):
    """(x0, y0, x1, y1) of what a picture draws, or None when it's empty."""
    w, h, px = img[:3]; a = bytes(px[3::4]); x0, x1, ys = w, 0, []
    for y in range(h):
        r = a[y * w:(y + 1) * w]; k = len(r.lstrip(b"\0"))
        if k:
            ys.append(y); x0 = min(x0, w - k); x1 = max(x1, len(r.rstrip(b"\0")))
    return (x0, ys[0], x1, ys[-1] + 1) if ys else None


def shrink(img, W, H):
    """Area-average img down to W x H (colours weighted by alpha, so transparent edges don't darken)."""
    w, h, px = img; px = bytes(px)
    if (W, H) == (w, h):
        return W, H, bytearray(_and(px, _spread(px[3::4].translate(SOME))))
    out = bytearray(W * H * 4)
    x0 = [ox * w // W for ox in range(W)]; x1 = [max(a + 1, (ox + 1) * w // W) for ox, a in enumerate(x0)]
    lo, hi, wide = _getter(x0), _getter(x1), list(map(sub, x1, x0)); done = {}

    def row(y):
        """A row's sums over each output pixel's columns: alpha, then red, green and blue times alpha."""
        r = px[y * w * 4:(y + 1) * w * 4]; al = r[3::4]; got = []
        for ch in (al, map(mul, r[0::4], al), map(mul, r[1::4], al), map(mul, r[2::4], al)):
            t = list(accumulate(ch, initial=0)); got.append(list(map(sub, hi(t), lo(t))))
        return got

    for oy in range(H):
        a, b = oy * h // H, max(oy * h // H + 1, (oy + 1) * h // H)
        rows = [done.get(y) or row(y) for y in range(a, b)]; done = {b - 1: rows[-1]}
        al, *rgb = rows[0] if len(rows) == 1 else [list(map(sum, zip(*ch))) for ch in zip(*rows)]
        div = [v or 1 for v in al]; o = oy * W * 4; e = o + W * 4
        for c, ch in enumerate(rgb):
            out[o + c:e:4] = bytes(map(floordiv, ch, div))
        out[o + 3:e:4] = bytes(map(floordiv, al, [n * (b - a) for n in wide]))
    return W, H, out


def paste(out, OW, cell, img):
    """Copy a picture as it is into cell (x, y, w, h) of out (OW wide), centred, and cut to it."""
    cx, cy, W, H = cell; w, h, src = img[:3]; dx, dy = (W - w) // 2, (H - h) // 2
    a, b = max(0, -dx), min(w, W - dx)
    for y in range(max(0, -dy), min(h, H - dy)):
        o = ((cy + dy + y) * OW + cx + dx + a) * 4
        out[o:o + (b - a) * 4] = src[(y * w + a) * 4:(y * w + b) * 4]


def filtered(w, h, px):
    """RGBA rows as PNG wants them, each byte the difference from the same colour one pixel to the left (filter 1)."""
    n = w * 4; px = bytes(px)
    if not n * h:
        return b"\1" * h
    left = b"".join(b"\0\0\0\0" + px[y * n:(y + 1) * n - 4] for y in range(h))
    a, b, top = int.from_bytes(px, "little"), int.from_bytes(left, "little"), int.from_bytes(b"\x80" * (n * h), "little")
    # a - b in every byte at once: the top bits are set aside so no byte borrows from its neighbour
    d = (((a | top) - (b & ~top)) ^ ((a ^ ~b) & top)).to_bytes(n * h, "little")
    return b"".join(b"\1" + d[y * n:(y + 1) * n] for y in range(h))


def grey(w, h, px):
    """The red channel in rows as PNG wants them, unfiltered, 0 where the pixel is see-through."""
    raw = _and(bytes(px[0::4]), bytes(px[3::4]).translate(SOME))
    return b"".join(b"\0" + raw[y * w:(y + 1) * w] for y in range(h))


def black_to_clear(px):
    """A picture that's added to what's behind it, as one that's drawn over it: each pixel's brightness becomes its opacity."""
    r, g, b, a = (bytes(px[c::4]) for c in range(4)); m = bytes(map(max, r, g, b)); out = bytearray(len(px)); div = [v or 1 for v in m]
    alpha = bytes(x * y // 255 for x, y in zip(m, a))
    for c, ch in enumerate((r, g, b)):
        out[c::4] = bytes(v * 255 // d for v, d in zip(ch, div))
    out[3::4] = alpha
    return bytearray(_and(bytes(out), _spread(_and(m.translate(SOME), a.translate(SOME)))))


def workers():
    """How many processes to use: most of the cores, two left for everything else; JOBS=1 in the environment runs it all in this one."""
    n = os.environ.get("JOBS")
    return max(1, int(n)) if n else max(1, min(14, (os.cpu_count() or 2) - 2))


_POOL = {}


def pool(work, items, setup=None, args=(), chunk=1):
    """work(item) for every item, in order, on several cores. setup(*args) runs once in each process first (open the archive there: an
    open file can't be handed over). Both must be functions of a module, not lambdas. Calls with the same setup share the processes."""
    items = list(items); n = min(workers(), len(items))
    if n < 2:
        if setup and _POOL.get("here") != (setup, args):
            setup(*args); _POOL["here"] = (setup, args)
        return [work(i) for i in items]
    if _POOL.get("for") != (setup, args):
        if "run" in _POOL:
            _POOL["run"].shutdown()
        _POOL.update({"for": (setup, args), "run": ProcessPoolExecutor(workers(), initializer=setup, initargs=args)})
    return list(_POOL["run"].map(work, items, chunksize=chunk))
