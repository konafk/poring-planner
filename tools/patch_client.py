"""Build a stand-in game client from the game's public patch server, for the client exports to read where no client is installed (the
weekly Refresh data workflow).

    python tools/patch_client.py                                     # writes tools/cache/patchclient/
    python tools/export_spawns.py --client tools/cache/patchclient

It takes every live client patch in the launcher's list (tools/check_patch.py's patch_list), oldest first, and keeps each file's newest
copy: the .gpf patches' files go in a data.grf (GRF 0x300, the form the exports read), and the .rgz patches' files (System\\iteminfo_enUS.lub
...) are written as they are under the folder, as the launcher writes them in the client's.

The patch server only has the patches since Global opened (15 April 2026), so a file no patch has carried since isn't there: an export
that needs one stops, and one that reads a whole folder (the i18n name tables, the cookbooks, the sprites) sees only the files patches
carried. The workflow runs only the exports whose output from it is the same as from the installed client (docs/development.md).

Text and tables are stored unscrambled (flag 1), as every GRF reader here wants; pictures, sprites and models keep the patch's DES
scrambling (flag 2 or 4), which export_minimaps' DesGrf undoes when it reads them (undoing it here for all of them takes too long).
The whole .gpf and .rgz files are downloaded once into tools/cache/patches/ (about 1.1 GB). Patch files are read as data; nothing in
them is run. Standard library only.
"""
import os, shutil, struct, sys, urllib.request, zlib

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_patch as cp  # noqa: E402
from export_minimaps import grf_decode  # noqa: E402

OUT = os.path.join(cp.CACHE, "..", "patchclient")
# stored unscrambled; the rest keeps the patch's scrambling
TEXT = (".lub", ".lua", ".txt", ".csv", ".xml", ".bson", ".json")
# GRF 0x102 scrambles only the first blocks of these (rAthena grfio's isFullEncrypt), and the first blocks and some others of the rest
HEADER_ONLY = (".gnd", ".gat", ".act", ".str")


def download(name):
    """A whole patch file, into tools/cache/patches/ (once)."""
    path = os.path.join(cp.CACHE, name)
    if not os.path.exists(path):
        os.makedirs(cp.CACHE, exist_ok=True)
        req = urllib.request.Request(cp.BASE + "patchfile/" + name, headers={"User-Agent": "curl/8"})
        with urllib.request.urlopen(req, timeout=300) as r, open(path + ".part", "wb") as f:
            shutil.copyfileobj(r, f, 1 << 20)
        os.replace(path + ".part", path)
    return path


def main():
    out = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else OUT
    rows = [(n, f) for n, f in cp.patch_list() if "live_client" in f]
    print(f"{len(rows)} client patches, {rows[0][0]} to {rows[-1][0]}")
    grf, loose = {}, {}
    for n, f in rows:
        if f.endswith(".gpf"):
            for e in cp.gpf_table(f):
                grf[e[0].lower()] = (f, e)
        elif f.endswith(".rgz"):
            for nm in cp.rgz_files(f):
                loose[nm.replace("/", "\\").lower()] = (f, nm)
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(out)
    by_patch = {}
    for name, (f, e) in grf.items():
        by_patch.setdefault(f, []).append(e)
    table, pos = bytearray(), 0
    with open(os.path.join(out, "data.grf"), "wb") as g:
        g.write(bytes(46))
        for f, ents in by_patch.items():
            with open(download(f), "rb") as src:
                for nm, cs, al, rs, at in ents:
                    src.seek(at)
                    raw = src.read(al)
                    flag = 4 if nm.lower().endswith(HEADER_ONLY) else 2
                    if nm.lower().endswith(TEXT):
                        raw, al, flag = grf_decode(raw, flag, cs)[:cs], cs, 0
                    g.write(raw)
                    table += nm.encode("cp949") + b"\0" + struct.pack("<iiiBQ", cs, al, rs, 1 | flag, pos)
                    pos += len(raw)
        packed = zlib.compress(bytes(table))
        g.write(bytes(4) + struct.pack("<II", len(packed), len(table)) + packed)
        g.seek(0)
        g.write(b"Master of Magic\0" + bytes(14) + struct.pack("<QII", pos, len(grf) + 7, 0x300))
    files = {}
    for key, (f, nm) in loose.items():
        files.setdefault(f, []).append(nm)
    for f, names in files.items():
        got = cp.rgz_files(f)
        for nm in names:
            path = os.path.join(out, *nm.replace("/", "\\").split("\\"))
            os.makedirs(os.path.dirname(path), exist_ok=True)
            open(path, "wb").write(got[nm])
    print(f"{out}: data.grf with {len(grf)} files ({pos >> 20} MB), {len(loose)} other files")


if __name__ == "__main__":
    main()
