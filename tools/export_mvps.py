"""Write data/mvps.js: the MVP rooms of your installed Ragnarok Zero client (official Global client, read-only).

    python tools/export_mvps.py                                  # client in C:\\Gravity\\RagnarokZero
    python tools/export_mvps.py --client "D:\\Games\\RagnarokZero"

On Global every MVP lives in a room of its own, a map called b_<map> (the normal channels) with a PvP copy b_<map>_z, entered through
a portal on the map it's named after. The client's navigation table (navi_mob.lub, the one export_spawns.py reads) puts one MVP in
each room (its boss type, 301); a room it doesn't list has no MVP in the game yet and is printed, not written. The way in (the portal
on the map outside) is already in data/navi.js (NAVI_WARPS), so it isn't repeated here.

A room is a copy of a map the client already has: data\\resnametable.txt points the room's files at that map's (b_prt_d04.gat is
prt_sewb4.gat), so the room's picture is that map's minimap, img/maps/<map> (tools/export_minimaps.py), and its size in cells comes
from that map's .gat (width and height after the 6-byte header).
How long an MVP takes to come back is the server's and isn't in the client: js/mvp.js holds the times players report.
Standard library only.
"""
import json, os, struct, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_spawns import DATA, NAVI, grf_file, js_object, lua_data
from export_sprites import Grf


def main():
    client = sys.argv[sys.argv.index("--client") + 1] if "--client" in sys.argv else r"C:\Gravity\RagnarokZero"
    grf = Grf(os.path.join(client, "data.grf"))
    navi = lua_data(grf_file(os.path.join(client, "data.grf"), NAVI))["Navi_Mob"]
    # entries: [map, uid, 300 mob / 301 boss, count << 16 | monster id, ...]
    boss = {}
    for e in navi.values():
        if str(e[1]).startswith("b_") and e[3] == 301:
            boss.setdefault(e[1], set()).add(e[4] & 0xFFFF)
    res = {}
    for line in grf.read("data\\resnametable.txt").decode("cp949", "replace").splitlines():
        p = line.split("#")
        if len(p) >= 2 and p[0].lower().endswith(".gat"):
            res[p[0].lower()[:-4]] = p[1].lower()[:-4]
    # the room's map as data/maps.js keys it (the source map code), by any of its codes there
    names = js_object("maps", "MAPNAMES")
    key = {c.lower(): k for k, row in names.items() for c in [k, row[0], *row[2:]]}
    rooms, empty = [], []
    for room in sorted(r for r in boss if not r.endswith("_z")) + sorted(r[:-2] for r in boss if r.endswith("_z") and r[:-2] not in boss):
        mobs = sorted(boss.get(room, set()) | boss.get(room + "_z", set()))
        if len(mobs) > 1:
            raise SystemExit(f"{room}: more than one MVP in the client ({mobs}); data/mvps.js holds one a room")
        src = res.get(room, room)
        gat = grf.read(f"data\\{src}.gat") if grf.has(f"data\\{src}.gat") else grf.read(f"data\\{room}.gat")
        w, h = struct.unpack("<ii", gat[6:14])
        rooms.append([room, mobs[0], key.get(src) or key.get(room[2:]), [w, h], 1 if room + "_z" in boss else 0])
    empty = sorted({n[5:-4] for n in grf.ents if n.startswith("data\\b_") and n.endswith(".gat") and n.count("\\") == 1
                    and not n.endswith("_z.gat")} - {r[0] for r in rooms})
    with open(os.path.join(DATA, "mvps.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// The MVP rooms in the official Global client (tools/export_mvps.py): [room map, the MVP's monster id, the map it copies (data/maps.js "
                "key: its name and picture), size in cells [width, height], 1 when it has a PvP copy (<room>_z)]. The way in is the room's portal in "
                "data/navi.js (NAVI_WARPS). Respawn times aren't in the client: js/mvp.js\n")
        f.write("const MVP_ROOMS=" + json.dumps(rooms, separators=(",", ":")) + ";\n")
    print(f"{len(rooms)} MVP rooms: " + ", ".join(f"{r[0]} ({r[1]}, {r[2]})" for r in rooms))
    if empty:
        print("in the client with no MVP in the navigation table yet, left out:", " ".join(empty))


if __name__ == "__main__":
    main()
