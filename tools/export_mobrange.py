"""Build data/mobrange.js: each monster's attack range in cells (MOBRANGE), for the cards that cut ranged damage taken (Horn,
Alligator, Jeniffer) and reflect melee damage (High Orc, Orc Lord).

    python tools/export_mobrange.py            # fetch mob_db.yml if it isn't cached, then write data/mobrange.js
    python tools/export_mobrange.py --refresh  # fetch it again

The client has no monster attack ranges (they live on the game server). They come from rAthena's pre-renewal mob_db.yml
(AttackRange), the file tools/export_mobskills.py reads for MOBASSIST, cached in tools/cache/ (gitignored). A normal attack from 4
cells or more is ranged (rAthena: a range under 4 is short). Only the monsters the planner shows are kept: data/mobs.js's and
the ones only the client has (data/client.js, the Clock Tower boss versions ...). A monster rAthena doesn't have takes the range
on its divine-pride page (the stats' default table; the page tools/export_mobskills.py cached, else fetched and cached), and
REPORTED, players' word, wins over both. A monster none of them has gets no range (null: neither card
counts against it).
"""
import os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_mobskills import dp_page, fetch, our_ids  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "data", "mobrange.js")
# reported by players: every Nordfeld monster attacks in melee (Boulder Dwarves, Gem Poring, Nordium Golem)
REPORTED = {mid: 1 for mid in [*range(25321, 25330), 25336]}


def ranges(text, ids):
    """{id: attack range} for the ids rAthena has (a missing AttackRange is rAthena's default, 0)"""
    out = {}
    for block in re.split(r"\n  - Id: ", text)[1:]:
        mid = int(block.split("\n", 1)[0])
        if mid in ids:
            r = re.search(r"\n    AttackRange: (\d+)", block)
            out[mid] = int(r.group(1)) if r else 0
    return out


def client_ids():
    """the monsters only the client has (data/client.js CLIENT.mobs: id, name, lv ...)"""
    with open(os.path.join(ROOT, "data", "client.js"), encoding="utf-8") as f:
        return {int(x) for x in re.findall(r'\{"id":(\d+),"name":"[^"]*","lv":', f.read())}


def dp_range(mid):
    """the attack range on a monster's divine-pride page (its stats' default table); None with no page or no number"""
    m = re.search(r'<tbody class="monster-version-block" data-version="default"[^>]*>(.*?)</tbody>', dp_page(mid, False), re.S)
    r = m and re.search(r">\s*(\d+) Range\s*<", m.group(1))
    return int(r.group(1)) if r else None


def main():
    ids = our_ids() | client_ids()
    rng = ranges(fetch("mob_db.yml", "--refresh" in sys.argv), ids)
    for mid in sorted(ids - set(rng)):
        r = dp_range(mid)
        if r is not None:
            rng[mid] = r
            print(f"{mid}: range {r} from its divine-pride page", file=sys.stderr)
    rng.update(REPORTED)
    body = ",".join(f"{k}:{v}" for k, v in sorted(rng.items()))
    with open(PATH, "w", encoding="utf-8", newline="\n") as f:
        f.write("// Monster attack range in cells (tools/export_mobrange.py): rAthena's pre-renewal mob_db.yml, else the monster's page, with\n")
        f.write("// players' reports winning. 4 or more is a ranged attack. A monster that isn't listed has no known range\n")
        f.write("const MOBRANGE={" + body + "};\n")
    print(f"{len(rng)} monsters, {sum(1 for v in rng.values() if v >= 4)} ranged", file=sys.stderr)


if __name__ == "__main__":
    main()
