"""Export how each costume, and each normal headgear and garment, looks for the Stylist tab into data/costumelooks.js and
img/costume-*.png, from your installed Ragnarok Zero client (official Global client, read-only).

    python tools/export_costume_sprites.py                                  # client in C:\\Gravity\\RagnarokZero
    python tools/export_costume_sprites.py --client "D:\\Games\\RagnarokZero"

Which: data/costumes.js's costumes (their slots: upper, middle, lower, garment), and the headgear and garments of data/equipment.js and
data/client.js's gear (those named "[Costume] ..." are costumes too) (normal gear shows on the character too, under a costume in the same slot). Each one's view number is its ClassNum in the client's
System\\itemInfo_data.lub. A headgear's view is an accessory: data.grf's accessoryid.lub and accname.lub (compiled Lua, read with
tools/lua51.py) name its sprite, data\\sprite\\악세사리\\<남|여>\\<남|여><name>.spr/.act, one per gender. A garment's view is a robe:
spriterobeid.lub and spriterobename.lub name its folder, data\\sprite\\로브\\<name>\\<남|여>\\<body>_<남|여>.spr/.act, one per job (and
transcendent look) and gender (the newer ones have only the .act there, and one <name>\\<name>.spr they all share); spriterobename_f.lub's IsTopLayer says which robes the client draws over the headgear too when it draws
them in front (from the back; facing you, its spreditinfo layer tables put every garment behind the body).
Weapons and shields (data/equipment.js's and data/client.js's) are listed too, by their view (a weapon's in weapontable.lub's
WeaponNameTable, a shield's 1 Guard to 4 Mirror Shield): only the Stylist's moving preview draws them (tools/export_look_frames.py), so
no sheet here. A two-handed weapon takes the shield's slot too.
Each is drawn as the game draws it standing and facing you (action 0, frame 0), in its own colours, like tools/export_sprites.py's
bodies: a headgear placed from the body's head anchor (as hair is), a garment from the feet, moved by the body's anchor less its own.
Many entries are DES-encoded; export_minimaps' DesGrf reads them.

Writes data/costumelooks.js (COSTUME_LOOKS: items {item id: ["h" | "r" | "w" | "s", view]} (headgear, garment, weapon, shield), gear {item
id: [slots]} for the normal gear among them,
the headgear sheet with each view's [x, y, w, h on the
sheet, left, top from the head anchor] per gender (all 0 for one that draws nothing facing you: a ponytail behind the head), and per body (job, "<job>+" for the transcendent look, "<job>~" riding the Halter
Lead's mount, "<job>+~" both, "<job>@" / "<job>+@" riding a Peco Peco: export_sprites.BODIES) a garment sheet with each
robe's [x, y, w, h, left, top from the feet] per gender, plus the robes on the client's top layer), img/costume-head.png and
img/costume-robe-<job>.png (RGBA, packed in rows). Standard library only.
"""
import json, os, re, struct, sys, zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export_minimaps, export_sprites, pixels  # noqa: E402
from export_sprites import ROOT, BODIES, SEX, ONE_SEX, draw, crop, pack  # noqa: E402
from export_minimaps import DesGrf  # noqa: E402
from export_spawns import lua_data  # noqa: E402
from lua51 import run, call  # noqa: E402

LUA = "data\\luafiles514\\lua files\\datainfo\\"
ACC = "data\\sprite\\악세사리\\"
ROBE = "data\\sprite\\로브\\"
WEAPON, SHIELD = "data\\sprite\\인간족\\", "data\\sprite\\방패\\"
# a shield's view -> its sprite, data\\sprite\\방패\\<job>\\<job>_<남|여><name>.spr/.act (the client's own names; no table has them)
SHIELD_NAMES = {1: "_가드", 2: "_버클러", 3: "_쉴드", 4: "_미러쉴드"}
# costumes with no view that the client draws as an effect (data.grf's hateffectinfo.lub, whose effects are named as the items' pictures are:
# HAT_EF_NightSkyOfRutie; the Bound versions have the same one): item id -> effect id
HAT_EFFECTS = {20240: 149, 421063: 149, 480097: 150, 481037: 150, 420304: 225, 421071: 225}  # Gift of Snow, Snow Powder, Night Sky over Lutie


def hat_effects(grf):
    """The client's hat effects by id: {id: {resourceFileName, hatEffectPos, hatEffectPosX, isRenderBeforeCharacter ...}}."""
    g = {}
    for f in ("hateffectids.lub", "hateffectinfo.lub"):  # the ids first: the table is keyed by their names
        run(grf.read("data\\luafiles514\\lua files\\hateffectinfo\\" + f), g)
    return g["hatEffectTable"]


# data/equipment.js's two-handed weapon types (build.js's TWO_H): they take the shield's slot too
TWO_HANDED = {"sword_2h", "spear_2h", "axe_2h", "mace_2h", "staff_2h", "bow", "katar"}


def robe_spr(grf, name, path):
    """The SPR for a garment's ACT at path (no extension): its own beside it, or for the newer garments (Wings of Raguel, the collab
    bags) the one SPR all the garment's ACTs share, data\\sprite\\로브\\<name>\\<name>.spr."""
    return path + ".spr" if grf.has(path + ".spr") else f"{ROBE}{name}\\{name}.spr"


def png_rgba(w, h, px):
    """An RGBA PNG, each row filtered by the difference from the pixel to its left (smaller for sprites' flat colours)."""
    raw = pixels.filtered(w, h, px)
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b""))


def write_sheet(images, path):
    """Pack the images (w, h, RGBA, ...) and write them; where each went, and the file's checksum."""
    at, px, H = pack(images)
    data = png_rgba(export_sprites.SHEET_W, H, px)
    open(path, "wb").write(data)
    return at, f"{zlib.crc32(data) & 0xFFFFFFFF:08x}", len(data)


def drawn(path, spr=None):
    """The sprite at path (no extension; spr: its SPR, if not beside it) standing, cropped, and its anchor; None if the client has
    no such sprite, "blank" if it has one that draws nothing standing and facing you."""
    grf = export_minimaps.GRF; spr = spr or path + ".spr"
    if not grf.has(spr) or not grf.has(path + ".act"):
        return None
    try:
        img, anchor = draw(grf.read(spr), grf.read(path + ".act"))
    except Exception:
        return None
    return (crop(img), anchor) if img and img[0] and img[1] else "blank"


def garment_sheet(job):
    """One body's garments, (the sheet's file, [(garment's view, gender, its folder, the body's sprite name, the body's row in
    data/sprites.js)]), on their sheet: (its checksum, its size, {view: {gender: [x, y, w, h, left, top]}}), or None with nothing to draw."""
    file, pieces = job; images, at = [], {}; grf = export_minimaps.GRF
    for view, sx, name, body, bj in pieces:
        path = f"{ROBE}{name}\\{SEX[sx]}\\{body}_{SEX[sx]}"
        r = drawn(path, robe_spr(grf, name, path))
        if not isinstance(r, tuple) or not bj:
            continue
        (w, h, px, L, T), a = r
        dx, dy = (bj[6] - a[0], bj[7] - a[1]) if a else (0, 0)
        images.append((w, h, px)); at.setdefault(view, {})[sx] = (len(images) - 1, L + dx, T + dy)
    if not images:
        return None
    export_sprites.SHEET_W = 512
    where, v, size = write_sheet(images, os.path.join(ROOT, *file.split("/")))
    return v, size, {str(view): {sx: [*where[k], images[k][0], images[k][1], l, t] for sx, (k, l, t) in g2.items()} for view, g2 in at.items()}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    client = sys.argv[sys.argv.index("--client") + 1] if "--client" in sys.argv else r"C:\Gravity\RagnarokZero"
    grf = DesGrf(os.path.join(client, "data.grf"))
    src = open(os.path.join(ROOT, "data", "costumes.js"), encoding="utf-8").read()
    costumes = {int(k): json.loads(v) for k, v in re.findall(r"(\d+):(\[[^\]]*\])", src[src.index("const COSTUMES="):])}
    # normal headgear and garments: the database's gear and the client's own additions, their slots named as the costumes' are
    SLOT = {"head_upper": "upper", "head_middle": "middle", "head_lower": "lower", "garment": "garment", "weapon": "weapon", "shield": "shield"}
    e = open(os.path.join(ROOT, "data", "equipment.js"), encoding="utf-8").read()
    rows = json.JSONDecoder().raw_decode(e, e.index("[", e.index("const EQUIP=")))[0]
    c = open(os.path.join(ROOT, "data", "client.js"), encoding="utf-8").read()
    rows += json.JSONDecoder().raw_decode(c, c.index("{", c.index("const CLIENT=")))[0].get("gear", [])
    rows = [r for r in rows if isinstance(r, dict) and r.get("id") and r["id"] not in costumes]
    gear = {r["id"]: [SLOT[s] for s in r.get("slot", []) if s in SLOT] + (["shield"] if r.get("type") in TWO_HANDED else []) for r in rows}
    # a few costumes are only in the gear data ("[Costume] Mr. Smile"): costumes, with their slots from there
    extra = {i: s for i, s in gear.items() if s and any(r["id"] == i and r.get("name", "").startswith("[Costume]") for r in rows)}
    gear = {i: s for i, s in gear.items() if s and i not in extra}
    costumes.update(extra)
    info = lua_data(open(os.path.join(client, "System", "itemInfo_data.lub"), "rb").read(), "utf-8", lenient=True)["tbl_data"]
    g = {}
    for f in ("accessoryid.lub", "accname.lub", "spriterobeid.lub", "spriterobename.lub", "spriterobename_f.lub", "weapontable.lub", "weapontable_f.lub"):
        run(grf.read(LUA + f), g)
    acc_names, robe_names = g["AccNameTable"], g["RobeNameTable"]
    # the body's head anchor per job and gender, from data/sprites.js (export_sprites.py's): a garment moves by it less its own
    s = open(os.path.join(ROOT, "data", "sprites.js"), encoding="utf-8").read()
    sprites = json.JSONDecoder().raw_decode(s, s.index("{", s.index("const JOB_SPRITES=")))[0]

    items, heads, robes, missing = {}, {}, {}, []
    for i, slots in sorted({**costumes, **gear}.items()):
        if i in HAT_EFFECTS:
            items[i] = ["e", HAT_EFFECTS[i]]
            continue
        view = (info.get(i) or {}).get("ClassNum")
        if not view:
            if i in costumes:      # most normal gear shows nothing on the character (a Manteau, a Ribbon …): only costumes are missed
                missing.append(f"{i} (no view)")
            continue
        kind = "w" if "weapon" in slots else "s" if "shield" in slots else "r" if "garment" in slots else "h"
        if kind in "ws":
            # drawn only moving (tools/export_look_frames.py); a view with no sprite name shows nothing (a shield past the four)
            if (g["WeaponNameTable"].get(view) if kind == "w" else SHIELD_NAMES.get(view)):
                items[i] = [kind, view]
            continue
        # a garment costume whose view is only an accessory's (Shield of Scorn) is drawn as one, on the head's anchor
        if kind == "r" and robe_names.get(view) is None and acc_names.get(view) is not None:
            kind = "h"
        if (acc_names if kind == "h" else robe_names).get(view) is None:
            missing.append(f"{i} (view {view} unnamed)"); continue
        items[i] = [kind, view]
        (heads if kind == "h" else robes).setdefault(view, None)

    # headgear: one sprite per gender
    images, head_at = [], {}
    archive = export_minimaps.open_client, (os.path.join(client, "data.grf"),)
    pics = iter(pixels.pool(drawn, [f"{ACC}{ko}\\{ko}{acc_names[view]}" for view in heads for ko in SEX.values()], *archive, 16))
    for view in heads:
        name = acc_names[view]
        for sx, ko in SEX.items():
            r = next(pics)
            if not r:
                missing.append(f"{ko}{name}"); continue
            # behind the head (Low Ponytails), an effect starting blank (Ifrit's Breath) or seen only sitting (Pool, Sunbeds): nothing
            # here, an empty cell, but the Stylist offers it and its turning preview (tools/export_look_frames.py) draws it
            if r == "blank":
                head_at.setdefault(view, {})[sx] = None; continue
            (w, h, px, L, T), a = r
            a = a or (0, 0)
            images.append((w, h, px)); head_at.setdefault(view, {})[sx] = (len(images) - 1, L - a[0], T - a[1])
    export_sprites.SHEET_W = 1024
    at, v, size = write_sheet(images, os.path.join(ROOT, "img", "costume-head.png"))
    cell = lambda e: [0, 0, 0, 0, 0, 0] if e is None else [*at[e[0]], images[e[0]][0], images[e[0]][1], e[1], e[2]]
    head = {"file": "img/costume-head.png", "v": v, "at": {str(view): {sx: cell(e) for sx, e in g2.items()} for view, g2 in head_at.items()}}
    print(f"headgear: {len(head_at)} views, {len(images)} sprites, sheet {export_sprites.SHEET_W} wide, {size // 1024} KB")

    # garments: per body (each job, and each 2nd job's transcendent look) and gender
    names = {view: call(g["ReqRobSprName_V2"], [view, False])[0] if "ReqRobSprName_V2" in g else robe_names[view] for view in robes}
    files = {key: f"img/costume-robe-{key.lower().replace('+', '-trans').replace('~', '-ride').replace('@', '-peco')}.png" for key, *_ in BODIES}
    done = pixels.pool(garment_sheet, [(files[key], [(view, sx, names[view], body, sprites[kind].get(job, {}).get(sx)) for view in robes for sx in SEX
                                                     if ONE_SEX.get(job, sx) == sx]) for key, job, body, kind in BODIES], *archive)
    robe_sheets = {key: {"file": files[key], "v": r[0], "at": r[2]} for (key, *_), r in zip(BODIES, done) if r}
    total = sum(r[1] for r in done if r)
    top = [view for view in robes if call(g["IsTopLayer"], [view])[0]]
    print(f"garments: {len(robes)} robes, {len(robe_sheets)} body sheets, {total // 1024} KB in all")
    # where each effect goes: hatEffectPos up from the head (-11 is the feet), hatEffectPosX to the side, behind the character or over it
    table = hat_effects(grf)
    effects = {str(e): [t.get("hatEffectPosX", 0), t.get("hatEffectPos", 0), bool(t.get("isRenderBeforeCharacter"))]
               for e in sorted(set(HAT_EFFECTS.values())) for t in [table[e]]}
    out = {"items": {str(k): v for k, v in items.items()}, "gear": {str(i): gear[i] for i in items if i in gear},
           "cos": {str(i): extra[i] for i in items if i in extra}, "effect": effects, "head": head,
           "robe": {"top": top, "bodies": robe_sheets}}
    with open(os.path.join(ROOT, "data", "costumelooks.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// How costumes, and normal headgear and garments, look in the Stylist (tools/export_costume_sprites.py, from the game client).\n"
                "// items: {item id: [\"h\" (headgear) | \"r\" (garment) | \"e\" (an effect), view]}; effect: {effect id: [x, y, behind the character]}; gear: the normal gear among them {item id: [slots]}; cos: the\n"
                "// costumes only the gear data has, with their slots (the rest are data/costumes.js's); head: the headgear sheet and per view and gender (m/f) [x,y,w,h on the sheet, left,top from the\n"
                "// body's head anchor]; robe.bodies: per job (\"<job>+\": its transcendent look, \"<job>~\"\n"
                "// riding the Halter Lead's mount, \"<job>+~\" both, \"<job>@\" / \"<job>+@\" riding a Peco Peco) a garment sheet and per robe and gender\n"
                "// [x,y,w,h, left,top from the feet]; robe.top: the robes that, when drawn in front (seen from the back), go over the headgear too. Sheets are RGBA.\n")
        f.write("const COSTUME_LOOKS=" + json.dumps(out, separators=(",", ":"), ensure_ascii=False) + ";\n")
    print(f"{sum(i in costumes for i in items)} of {len(costumes)} costumes and {sum(i in gear for i in items)} of {len(gear)} normal headgear, garments, weapons and shields have a look")
    if missing:
        print(f"not drawn ({len(missing)}): " + ", ".join(missing[:40]) + (" …" if len(missing) > 40 else ""))


if __name__ == "__main__":
    main()
