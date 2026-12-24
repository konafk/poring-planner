"""Look something up in your installed Ragnarok Zero client (official Global client, read-only).

    python tools/client_find.py text "Crystal of Blue Light"        # NPC dialogue: a regular expression, any case, with the lines around it
    python tools/client_find.py text "Hatii|Stormy Knight" -B 0 -A 8 -n 100
    python tools/client_find.py rows 9f74177c:41-67                 # those lines of one dialogue file, named by the start of its name
    python tools/client_find.py ids 15223 25475                     # which of the client's tables mention these ids, and how
    python tools/client_find.py files "iguazu|canyon"               # the archive's files whose name matches
    --client "D:\\Games\\RagnarokZero"                                # the client's folder (default C:\\Gravity\\RagnarokZero)

text and rows read the English of data.grf's data\\i18n\\sc\\*.csv: what NPCs say, menu choices and the names the server sends, a file per
script, in the script's order. Amounts aren't there: the server fills them in ("x {2}"). ids looks in every table and text file of
data.grf and of the System folder, for the id as a Lua number (n) or as text (t); a short id turns up in map coordinates too, so the
Navigation tables are left out unless --all is given.
"""
import argparse, os, re, struct, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_dailies import I18N, dialogue_rows  # noqa: E402
from export_minimaps import DesGrf  # noqa: E402

TABLES = (".lub", ".lua", ".txt", ".csv", ".xml", ".json")


def dialogue(grf):
    """{file name: [its English lines in order]}"""
    out = {}
    for name, _, line in dialogue_rows([(n, grf.read(n)) for n in sorted(grf.ents) if n.startswith(I18N) and n.endswith(".csv")]):
        out.setdefault(name[len(I18N):], []).append(line)
    return out


def around(hits, before, after, last):
    """The line numbers to show for these hits, each once and in order: before lines ahead of each, after lines behind it."""
    return sorted({j for i in hits for j in range(max(0, i - before), min(last, i + after + 1))})


def mentions(b, i):
    """How a file mentions an id: "n" as a Lua number, "t" as text on its own ("15223", not "115223")."""
    return ("n" if struct.pack("<d", i) in b else "") + ("t" if re.search(rb"(?<!\d)%d(?!\d)" % i, b) else "")


def one_line(s):
    return re.sub(r"\s*\r?\n\s*", " / ", re.sub(r"\^[0-9a-fA-F]{6}", "", s))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("what", choices=["text", "rows", "ids", "files"]); p.add_argument("find", nargs="+")
    p.add_argument("--client", default=r"C:\Gravity\RagnarokZero"); p.add_argument("-B", type=int, default=2, help="lines before a hit")
    p.add_argument("-A", type=int, default=4, help="lines after it"); p.add_argument("-n", type=int, default=40, help="the most hits to show")
    p.add_argument("--all", action="store_true", help="ids: the Navigation tables too")
    a = p.parse_args(); grf = DesGrf(os.path.join(a.client, "data.grf"))
    if a.what == "text":
        rx, left = re.compile("|".join(a.find), re.I), a.n
        for name, ls in dialogue(grf).items():
            hits = [i for i, l in enumerate(ls) if rx.search(l)]
            if hits and left > 0:
                print(f"== {name[:8]}: {len(hits)} of {len(ls)} lines"); show = hits[:left]; left -= len(show)
                for j in around(show, a.B, a.A, len(ls)):
                    print(f"{j:5}{'*' if j in hits else ' '} {one_line(ls[j])}")
        if left == a.n:
            print("nothing in the dialogue matches")
    elif a.what == "rows":
        files = dialogue(grf)
        for f in a.find:
            pre, _, span = f.partition(":"); lo, _, hi = span.partition("-")
            for name, ls in files.items():
                if name.startswith(pre):
                    print(f"== {name[:8]}: {len(ls)} lines")
                    for j in range(int(lo or 0), min(len(ls), int(hi or lo or len(ls)) + 1)):
                        print(f"{j:5}  {one_line(ls[j])}")
    elif a.what == "files":
        rx = re.compile("|".join(a.find), re.I); names = [n for n in sorted(grf.ents) if rx.search(n)]
        print("\n".join(names[:a.n]) or "no file by that name"); print(f"... and {len(names) - a.n} more (-n)" if len(names) > a.n else "", end="")
    else:
        ids, bad = [int(i) for i in a.find], 0
        files = [(n, lambda n=n: grf.read(n)) for n in sorted(grf.ents) if n.endswith(TABLES) and (a.all or "\\navigation\\" not in n)]
        for d, _, fs in os.walk(os.path.join(a.client, "System")):
            files += [(os.path.relpath(os.path.join(d, f), a.client), lambda q=os.path.join(d, f): open(q, "rb").read()) for f in fs if f.lower().endswith(TABLES)]
        for name, read in files:
            try:
                b = read()
            except Exception:
                bad += 1; continue
            got = {i: m for i in ids if (m := mentions(b, i))}
            if got:
                print(f"{name}: " + ", ".join(f"{i} ({m})" for i, m in got.items()))
        if bad:
            print(f"{bad} files could not be read (the client has empty ones)")


if __name__ == "__main__":
    main()
