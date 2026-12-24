"""Export every frame of the Stylist's looks, so its preview can turn and move: each job's body (and transcendent look), each hair style,
each headgear, garment, weapon and shield, from your installed Ragnarok Zero client (official Global client, read-only).

    python tools/export_look_frames.py                                  # client in C:\\Gravity\\RagnarokZero
    python tools/export_look_frames.py --client "D:\\Games\\RagnarokZero"
    python tools/export_look_frames.py --only body                      # one kind: body, hair, head, robe, weapon, shield or effect

The sprites are the ones tools/export_sprites.py (bodies, hair) and tools/export_costume_sprites.py (headgear, garments, with the views
in data/costumelooks.js) draw standing; here each one's SPR images go on a sheet and its ACT's frames are kept for the actions in
ACTIONS, in all 8 directions (S, SW, W, NW, N, NE, E, SE): stand, walk, sit, pick up, ready, the three attacks, cast, hurt and dead (the
client's action types, action = type x 8 + direction; the two frozen poses are left out). A frame is its layers [image, x, y, mirror, scale x, scale y] from the sprite's origin and its anchor (where a head, headgear
or garment attaches: the client draws each so its anchor is on the body's). The ACT's delay per action is in client ticks of 25 ms.

Bodies and hair keep palette indices (a grey sheet, grey level = index) so the page colours them with any clothes or hair colour, and
their sheets go in the data file as data: URLs (the page reads their pixels, refused for an image from a file opened from disk);
headgear and garments are drawn in their own colours, from RGBA PNGs beside. One file a piece, loaded when the preview first shows it:
data/looks/<kind>/<key>.js, which calls LOOKS_ADD("<kind>/<key>", {...}), and for headgear and garments its sheet,
img/looks/<kind>/<hash of its contents>.png: many pieces share one (a garment's pictures are the same on most jobs, a headgear's on both
genders), so each is stored once.
Weapons and shields (their views in data/costumelooks.js too) are only drawn here: data\\sprite\\인간족\\<job>\\<job>_<남|여><name> for a
weapon (WeaponNameTable's name for its view, else its weapon type's; a transcendent look holds its job's, so has no piece of its own,
a Peco Peco has its own folder,
and the Halter Lead's mounts none), data\\sprite\\방패\\<job>\\<job>_<남|여><name> for a shield (the transcendent look holds its job's
too; none mounted). Neither has an anchor: the client draws them from the feet, the body's place in each frame built in.
Keys: body <job>-<m|f> (<job>+-<m|f> for the transcendent look, <job>~ / <job>+~ riding the Halter Lead's mount, <job>@ / <job>+@ a Peco Peco), hair <style>-<m|f>, head <view>-<m|f>, robe <view>-<job>-<m|f>, weapon
<view>-<job>-<m|f>, shield <view>-<job>-<m|f>.
Effect costumes (data/costumelooks.js's "e" items: Gift of Snow) are the client's own effect files, data\\texture\\effect\\<folder>\\<name>.str: layers
of moving pictures, each with keyframes. effect/<id>: fps, max (the frames in a loop), img and sheet as above (a picture that's added to
what's behind it has its black turned see-through), and layers [[picture ...], [key ...], added], a key [frame, type (0 a pose, 1 what
changes per frame from it), x, y (from the effect's middle), left, right, top, bottom, picture, how pictures play, their speed, turn in
degrees, opacity 0-255].
Writes data/looks/index.js too (LOOK_FILES: which keys exist). Standard library only.
"""
import base64, functools, hashlib, json, os, struct, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export_minimaps, export_sprites, pixels  # noqa: E402
from export_sprites import ROOT, BODIES, SEX, ONE_SEX, JOBS, PECO, spr_read, png_gray, pack  # noqa: E402
from export_minimaps import DesGrf  # noqa: E402
from export_costume_sprites import png_rgba, robe_spr, LUA, ACC, ROBE, WEAPON, SHIELD, SHIELD_NAMES  # noqa: E402
from export_costume_sprites import hat_effects  # noqa: E402
from lua51 import run, call  # noqa: E402

# the client's action types, by the keys js/lookanim.js's LOOK_ACTS names them with ("attack" is the first of the three attack
# motions). Riding the Halter Lead's mount, ready, the three attacks and cast are each one still pose in the client's sprites, and
# dead is one frame for every body
ACTIONS = {"stand": 0, "walk": 1, "sit": 2, "pickup": 3, "ready": 4, "attack": 5, "hurt": 6, "dead": 8, "attack2": 10, "attack3": 11,
           "cast": 12}
BODY = "data\\sprite\\인간족\\"


def act_read(b):
    """Every action of an ACT file: [frames, delay], each frame (layers, anchor), a layer [image, x, y, mirror, scale x, scale y] (the
    image numbered as the SPR has them: palette images first, then RGBA ones), the anchor [x, y] or None; delay in 25 ms ticks."""
    if b[:2] != b"AC":
        raise ValueError("not an ACT file")
    ver = struct.unpack_from("<H", b, 2)[0]; nact = struct.unpack_from("<H", b, 4)[0]; p = 16
    acts = []
    for _ in range(nact):
        nfr = struct.unpack_from("<I", b, p)[0]; p += 4; frames = []
        for _ in range(nfr):
            p += 32; nl = struct.unpack_from("<I", b, p)[0]; p += 4; layers = []
            for _ in range(nl):
                x, y, spr, flags = struct.unpack_from("<iiiI", b, p); p += 16
                sx = sy = 1.0; typ = 0
                if ver >= 0x200:
                    p += 4                                           # tint
                    if ver >= 0x204:
                        sx, sy = struct.unpack_from("<ff", b, p); p += 8
                    else:
                        sx = sy = struct.unpack_from("<f", b, p)[0]; p += 4
                    p += 4                                           # rotation
                    typ = struct.unpack_from("<i", b, p)[0]; p += 4
                    if ver >= 0x205:
                        p += 8
                if spr >= 0:
                    layers.append([spr, typ, x, y, flags & 1, round(sx, 3), round(sy, 3)])
            if ver >= 0x200:
                p += 4
            anchor = None
            if ver >= 0x203:
                na = struct.unpack_from("<I", b, p)[0]; p += 4
                for k in range(na):
                    if k == 0:
                        anchor = list(struct.unpack_from("<ii", b, p + 4))
                    p += 16
            frames.append((layers, anchor))
        acts.append([frames, 4.0])
    if ver >= 0x201 and p < len(b):
        ns = struct.unpack_from("<I", b, p)[0]; p += 4 + 40 * ns
    if ver >= 0x202:
        for a in acts:
            if p + 4 <= len(b):
                a[1] = round(struct.unpack_from("<f", b, p)[0], 3); p += 4
    return acts


def write(path, data):
    """Write a file unless it already has these contents. Several processes can write the same sheet: each writes its own copy, then
    puts it in place in one step."""
    try:
        with open(path, "rb") as f:
            if f.read() == data:
                return
    except OSError:
        pass
    os.makedirs(os.path.dirname(path), exist_ok=True); part = f"{path}.{os.getpid()}"
    with open(part, "wb") as f:
        f.write(data)
    for wait in range(20):
        try:
            os.replace(part, path); return
        except PermissionError:      # another process (or OneDrive) has it open just now
            time.sleep(0.05 * (wait + 1))
    os.replace(part, path)


@functools.lru_cache(8)
def images(spr):
    """spr_read(), remembered for the last few: a garment has the same pictures on most jobs, one after the other here."""
    return spr_read(spr)


@functools.lru_cache(8)
def picture_sheet(spr, used, indexed):
    """An SPR's images numbered in used, on one sheet: ([[x, y, w, h] each], the sheet's PNG)."""
    imgs, _ = images(spr); sheet = [(imgs[k][0], imgs[k][1], imgs[k][3] if indexed else imgs[k][2]) for k in used]
    at, px, H = pack(sheet)
    return ([[*at[i], sheet[i][0], sheet[i][1]] for i in range(len(sheet))],
            png_gray(export_sprites.SHEET_W, H, px) if indexed else png_rgba(export_sprites.SHEET_W, H, px))


def export(job):
    """Write one piece, (path: its SPR/ACT without the extension, indexed, the data file, its sheet's folder, its key, spr: its SPR if not
    beside it), as data/looks/<key>.js (+ its sheet, named by its contents): (the data file's size, the sheet's path or None, the sheet's
    size), or None when the client has no such sprite."""
    path, indexed, out_js, png_dir, key, spr = job; grf = export_minimaps.GRF
    spr = spr or path + ".spr"
    if not grf.has(spr) or not grf.has(path + ".act"):
        return None
    try:
        raw = grf.read(spr); imgs, npal = images(raw); acts = act_read(grf.read(path + ".act"))
    except Exception:
        return None
    # the images the kept actions use, renumbered onto the sheet; bodies and hair keep only their palette images, as indices
    keep = {t: [acts[t * 8 + d] if t * 8 + d < len(acts) else [[], 4.0] for d in range(8)] for t in ACTIONS.values()}
    used = sorted({(l[1] == 1) * npal + l[0] for dirs in keep.values() for fr, _ in dirs for ls, _ in fr for l in ls})
    used = [k for k in used if k < len(imgs) and (not indexed or imgs[k][3] is not None) and imgs[k][0] and imgs[k][1]]
    if not used:
        return None
    num = {k: i for i, k in enumerate(used)}
    cells, data = picture_sheet(raw, tuple(used), indexed)
    act = {}
    for name, t in ACTIONS.items():
        dirs = []
        for frames, delay in keep[t]:
            fr = []
            for layers, anchor in frames:
                ls = [[num[k], x, y, m, sx, sy] for spr, typ, x, y, m, sx, sy in layers
                      for k in [(typ == 1) * npal + spr] if k in num]
                fr.append([ls, anchor])
            dirs.append({"d": delay, "f": fr})
        act[name] = dirs
    piece = {"img": cells, "act": act}
    if indexed:
        piece["sheet"] = "data:image/png;base64," + base64.b64encode(data).decode()
    else:
        # the same pictures go on many pieces (a garment's on most jobs, a headgear's on both genders): one file for each, named by its
        # contents, so a new picture is a new name and an old one isn't read from a cache
        out_png = os.path.join(png_dir, hashlib.sha1(data).hexdigest()[:16] + ".png")
        write(out_png, data)
        piece["sheet"] = os.path.relpath(out_png, ROOT).replace(os.sep, "/")
    js = "LOOKS_ADD(" + json.dumps(key) + "," + json.dumps(piece, separators=(",", ":")) + ");\n"
    write(out_js, js.encode("utf-8"))
    return (len(js), None, 0) if indexed else (len(js), out_png, len(data))


def texture(b, added, tint=(255, 255, 255)):
    """An effect's picture, a BMP or a TGA, in its layer's tint, as (w, h, RGBA); added: its brightness becomes its opacity, as it's added to what's behind."""
    if b[:2] == b"BM":
        w, h, px = pixels.bmp(b)
    else:
        w, h, bpp, desc = struct.unpack_from("<HHBB", b, 12); n = bpp // 8; o = 18 + b[0]
        if b[2] != 2:
            raise ValueError("not a plain TGA")
        px = bytearray(w * h * 4); px[3::4] = b"\xff" * (w * h); line = w * n
        b = b"".join(b[o + y * line:o + (y + 1) * line] for y in (range(h) if desc & 0x20 else range(h - 1, -1, -1)))
        for c, at in enumerate((2, 1, 0, 3)[:n]):
            px[c::4] = b[at::n]
    if tint != (255, 255, 255):
        for c, v in enumerate(tint):
            px[c::4] = bytes(x * v // 255 for x in px[c::4])
    if added:
        px = pixels.black_to_clear(px)
    return w, h, px


def export_effect(grf, res, out_js, png_dir, key):
    """Write one effect (res: its STR, under data\\texture\\effect\\) as data/looks/<key>.js and its sheet; its size, or None if the client lacks it."""
    low = {n.lower(): n for n in grf.ents}
    find = lambda f: low.get(("data\\texture\\effect\\" + f).lower())
    if not find(res):
        return None
    b = grf.read(find(res)); folder = res.rsplit("\\", 1)[0]
    if b[:4] != b"STRM":
        return None
    fps, last, count = struct.unpack_from("<3i", b, 8); p = 36
    raw = []
    for _ in range(count):
        nt, = struct.unpack_from("<i", b, p); p += 4
        tex = [b[p + 128 * i:p + 128 * i + 128].split(b"\0")[0].decode("cp949") for i in range(nt)]; p += 128 * nt
        nk, = struct.unpack_from("<i", b, p); p += 4
        keys = [struct.unpack_from("<2i2f8f8ff i 2f 4f 3i", b, p + 124 * i) for i in range(nk)]; p += 124 * nk
        if keys:
            tint = tuple(round(min(255, max(0, v))) for v in keys[0][24:27])   # a layer keeps one all through
            raw.append((tex, keys, (keys[0][29] == 7, tint)))   # blend: source alpha, destination alpha (7: added) or 1 - source alpha (6)
    # each picture once, no bigger than it's ever drawn
    size = {}
    for tex, keys, how in raw:
        w = max(abs(k[13] - k[12]) for k in keys if k[1] == 0); h = max(abs(k[19] - k[16]) for k in keys if k[1] == 0)
        for t in tex:
            s = size.setdefault((t.lower(), how), [1, 1]); s[0] = max(s[0], w); s[1] = max(s[1], h)
    num, sheet = {}, []
    for (t, how), (w, h) in size.items():
        im = texture(grf.read(find(folder + "\\" + t)), *how); W, H = min(im[0], round(w * 1.5)), min(im[1], round(h * 1.5))
        num[t, how] = len(sheet); sheet.append(pixels.shrink(im, max(1, W), max(1, H)))
    at, px, H = pack(sheet); data = png_rgba(export_sprites.SHEET_W, H, px)
    r = lambda v: round(v, 3)
    layers = [[[num[t.lower(), how] for t in tex],
               [[k[0], k[1], r(k[2] - (320 if k[1] == 0 else 0)), r(k[3] - (240 if k[1] == 0 else 0)), r(k[12]), r(k[13]), r(k[16]), r(k[19]),
                 r(k[20]), k[21], r(k[22]), r(k[23] * 360 / 1024), r(k[27])] for k in keys], int(how[0])] for tex, keys, how in raw]
    out_png = os.path.join(png_dir, hashlib.sha1(data).hexdigest()[:16] + ".png")
    write(out_png, data)
    piece = {"img": [[*at[i], s[0], s[1]] for i, s in enumerate(sheet)], "fps": fps, "max": last, "layers": layers,
             "sheet": os.path.relpath(out_png, ROOT).replace(os.sep, "/")}
    js = "LOOKS_ADD(" + json.dumps(key) + "," + json.dumps(piece, separators=(",", ":")) + ");\n"
    write(out_js, js.encode("utf-8"))
    return len(js) + len(data), out_png


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    client = sys.argv[sys.argv.index("--client") + 1] if "--client" in sys.argv else r"C:\Gravity\RagnarokZero"
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    grf = DesGrf(os.path.join(client, "data.grf"))
    export_sprites.SHEET_W = 512
    js = lambda kind, key: os.path.join(ROOT, "data", "looks", kind, key + ".js")
    png = lambda kind: os.path.join(ROOT, "img", "looks", kind)
    pngs = {"effect": set(), "head": set(), "robe": set(), "weapon": set(), "shield": set()}  # the sheets each kind's pieces use
    index_path = os.path.join(ROOT, "data", "looks", "index.js")
    files = {"body": [], "hair": [], "head": [], "robe": [], "weapon": [], "shield": [], "effect": []}
    if only and os.path.exists(index_path):          # keep the other kinds' lists
        s = open(index_path, encoding="utf-8").read()
        files.update(json.JSONDecoder().raw_decode(s, s.index("{", s.index("const LOOK_FILES=")))[0])
    sizes, jobs = {}, []

    def put(kind, key, path, indexed, spr=None):
        jobs.append((kind, key, (path, indexed, js(kind, key), png(kind), kind + "/" + key, spr)))

    if only in (None, "body"):
        files["body"] = []
        for key, job, name, _ in BODIES:
            for sx, ko in SEX.items():
                if ONE_SEX.get(job, sx) == sx:
                    put("body", f"{key}-{sx}", f"{BODY}몸통\\{ko}\\{name}_{ko}", True)
    if only in (None, "hair"):
        files["hair"] = []
        for sx, ko in SEX.items():
            n = 1
            while grf.has(f"{BODY}머리통\\{ko}\\{n}_{ko}.spr"):
                put("hair", f"{n}-{sx}", f"{BODY}머리통\\{ko}\\{n}_{ko}", True); n += 1
    if only in (None, "head", "robe", "weapon", "shield"):
        g = {}
        for f in ("accessoryid.lub", "accname.lub", "spriterobeid.lub", "spriterobename.lub", "spriterobename_f.lub", "weapontable.lub", "weapontable_f.lub"):
            run(grf.read(LUA + f), g)
        s = open(os.path.join(ROOT, "data", "costumelooks.js"), encoding="utf-8").read()
        looks = json.JSONDecoder().raw_decode(s, s.index("{", s.index("const COSTUME_LOOKS=")))[0]
        if only in (None, "head"):
            files["head"] = []
            for view in sorted({v for k, v in looks["items"].values() if k == "h"}):
                for sx, ko in SEX.items():
                    put("head", f"{view}-{sx}", f"{ACC}{ko}\\{ko}{g['AccNameTable'][view]}", False)
        if only in (None, "robe"):
            files["robe"] = []
            for view in sorted({v for k, v in looks["items"].values() if k == "r"}):
                name = call(g["ReqRobSprName_V2"], [view, False])[0]
                for key, job, body, _ in BODIES:
                    for sx, ko in SEX.items():
                        if ONE_SEX.get(job, sx) == sx:
                            path = f"{ROBE}{name}\\{ko}\\{body}_{ko}"
                            put("robe", f"{view}-{key}-{sx}", path, False, robe_spr(grf, name, path))
        if only in (None, "weapon"):
            files["weapon"] = []
            for view in sorted({v for k, v in looks["items"].values() if k == "w"}):
                # the view's own sprite where the job has one, else its weapon type's (GetRealWeaponId)
                names = [n for n in (g["WeaponNameTable"].get(view), g["WeaponNameTable"].get(call(g["GetRealWeaponId"], [view])[0])) if n]
                # the transcendent look holds its job's weapons: no piece of its own (the page uses the job's)
                for key, job, _, kind in BODIES:
                    folder = {"body": JOBS, "peco": PECO}.get(kind, {}).get(job)
                    for sx, ko in SEX.items():
                        if folder and ONE_SEX.get(job, sx) == sx:
                            path = next((p for n in names for p in [f"{WEAPON}{folder}\\{folder}_{ko}{n}"] if grf.has(p + ".spr")), None)
                            if path:
                                put("weapon", f"{view}-{key}-{sx}", path, False)
        if only in (None, "shield"):
            files["shield"] = []
            for view in sorted({v for k, v in looks["items"].values() if k == "s"}):
                # the transcendent look holds its job's shields too (its own folder has only shields Zero doesn't have)
                for key, job, body, kind in BODIES:
                    for sx, ko in SEX.items():
                        if kind == "body" and ONE_SEX.get(job, sx) == sx:
                            put("shield", f"{view}-{key}-{sx}", f"{SHIELD}{body}\\{body}_{ko}{SHIELD_NAMES[view]}", False)
    # every piece on its own, over the cores; a sheet several pieces share counts once
    done = pixels.pool(export, [j for _, _, j in jobs], export_minimaps.open_client, (os.path.join(client, "data.grf"),), 24)
    for (kind, key, _), got in zip(jobs, done):
        if got:
            n, sheet, size = got; files[kind].append(key)
            if sheet and sheet not in pngs[kind]:
                pngs[kind].add(sheet); n += size
            sizes[kind] = sizes.get(kind, 0) + n
    if only in (None, "effect"):
        s = open(os.path.join(ROOT, "data", "costumelooks.js"), encoding="utf-8").read()
        looks = json.JSONDecoder().raw_decode(s, s.index("{", s.index("const COSTUME_LOOKS=")))[0]
        table = hat_effects(grf); files["effect"] = []
        for e in sorted({v for k, v in looks["items"].values() if k == "e"}):
            got = export_effect(grf, table[e]["resourceFileName"], js("effect", str(e)), png("effect"), f"effect/{e}")
            if got:
                files["effect"].append(str(e)); pngs["effect"].add(got[1]); sizes["effect"] = sizes.get("effect", 0) + got[0]
    # the sheets no piece uses any more (and the ones from before they were named by their contents)
    for kind, used in pngs.items():
        if only in (None, kind) and os.path.isdir(png(kind)):
            for f in os.listdir(png(kind)):
                if os.path.join(png(kind), f) not in used:
                    os.remove(os.path.join(png(kind), f))
    with open(index_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("// The Stylist's animated looks (tools/export_look_frames.py, from the game client): the pieces exported, by kind (body: <job>-<m|f>,\n"
                "// \"<job>+\" the transcendent look, \"<job>~\" / \"<job>+~\" riding the Halter Lead's mount, \"<job>@\" / \"<job>+@\" a Peco Peco; hair: <style>-<m|f>; head: <headgear view>-<m|f>; robe: <garment view>-<job>-<m|f>; weapon /\n"
                "// shield: <view>-<job>-<m|f>; effect: <effect id>). Each is\n"
                "// data/looks/<kind>/<key>.js, loaded when the preview first shows it.\n")
        f.write("const LOOK_FILES=" + json.dumps(files, separators=(",", ":")) + ";\n")
    for k, n in sizes.items():
        print(f"{k}: {len(files[k])} pieces, {n / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
