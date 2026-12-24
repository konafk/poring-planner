"""What changed in the data files, by id, against a commit: what an export added, removed and changed, for a look before committing.

    python tools/data_diff.py                       # every changed data/*.js, against HEAD
    python tools/data_diff.py client navi           # only these
    python tools/data_diff.py --against main~3 -n 30 mobs

A table (const NAME={...}) is compared by key, down to a second level where the values are tables too (CLIENT's gear, items, text ...);
a list by each row's id (its "id", else its first value). Line endings don't count. Files are read as data, nothing in them is run.
"""
import argparse, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONST = re.compile(r"^const (\w+)=", re.M)
ROW = re.compile(r'(\[\s*(\d+|"[^"]*"),(?:"(?:[^"\\]|\\.)*"|\[[^\[\]]*\]|[^\[\]"])*\])')    # [1251,"Hatii",{...}], one list deep
BARE = re.compile(r'"(?:[^"\\]|\\.)*"|([{,]\s*)(\d+):')    # a string, passed over, or an id as a bare key: {2617:{...}


def tables(src):
    """{const: its value}, for the ones that are plain data; a list with a row a line that isn't quite JSON (mobs.js) by its lines."""
    src, out = src.replace("\r\n", "\n"), {}
    for m in CONST.finditer(src):
        body = src[m.end():]
        for text in (body, None):
            if text is None:    # bare ids quoted, for a second try
                text = BARE.sub(lambda k: f'{k[1]}"{k[2]}":' if k[1] else k[0], body)
            try:
                out[m[1]] = json.JSONDecoder().raw_decode(text)[0]; break
            except ValueError:
                pass
        else:
            end = CONST.search(body); rows = ROW.findall(body, 0, end.start() if end else len(body))
            if rows:
                out[m[1]] = {i.strip('"'): line for line, i in rows}
    return out


def keyed(v):
    """A list as {row id: row} when every row has one of its own, else as it is."""
    if isinstance(v, list) and v and all(isinstance(r, dict) and "id" in r or isinstance(r, list) and r for r in v):
        ids = [r["id"] if isinstance(r, dict) else r[0] for r in v]
        if len(set(map(str, ids))) == len(ids):
            return dict(zip(map(str, ids), v))
    return v


def compare(a, b, name="", deep=2):
    """[(name, added {id: value}, removed, changed {id: (before, after)})] for two values of one table."""
    table = isinstance(a, dict) and isinstance(b, dict); a, b = keyed(a), keyed(b)
    if a == b:
        return []
    if not (isinstance(a, dict) and isinstance(b, dict)):
        return [(name, {}, {}, {"": (a, b)})]
    a, b = ({str(k): v for k, v in x.items()} for x in (a, b))
    # a table of tables that both have (CLIENT): each on its own
    both = [k for k in b if k in a and a[k] != b[k]]
    if table and deep > 1 and both and len(b) < 60 and all(isinstance(keyed(b[k]), dict) or isinstance(b[k], list) for k in both):
        out = [r for k in both for r in compare(a[k], b[k], f"{name}.{k}", deep - 1)]
        added, removed = {k: b[k] for k in b if k not in a}, {k: a[k] for k in a if k not in b}
        return ([(name, added, removed, {})] if added or removed else []) + out
    return [(name, {k: b[k] for k in b if k not in a}, {k: a[k] for k in a if k not in b}, {k: (a[k], b[k]) for k in both})]


def short(v, n=150):
    s = v if isinstance(v, str) else json.dumps(v, ensure_ascii=False, separators=(",", ":")); return s if len(s) <= n else s[:n] + "…"


def differs(a, b, n=70):
    """Both values from a little before where they part, so a long text shows its change."""
    a, b = short(a, 10 ** 9), short(b, 10 ** 9); i = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b))); i = max(0, i - 25)
    return f"{'…' if i else ''}{short(a[i:], n)} => {'…' if i else ''}{short(b[i:], n)}"


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True).stdout.decode("utf-8", "replace")


def report(names, against="HEAD", most=12):
    """The report's lines for these data files (their names without .js)."""
    out = []
    for f in names:
        path = os.path.join(ROOT, "data", f + ".js")
        old, new = tables(git("show", f"{against}:data/{f}.js")), tables(open(path, encoding="utf-8").read()) if os.path.exists(path) else {}
        for c in dict.fromkeys([*old, *new]):
            for name, add, gone, chg in compare(old.get(c, {}), new.get(c, {}), c):
                out.append(f"{f}.js {name}: {len(add)} added, {len(gone)} removed, {len(chg)} changed")
                for sign, d, text in (("+", add, short), ("-", gone, short), ("~", chg, lambda v: differs(*v))):
                    out += [f"  {sign} {k} {text(v)}" for k, v in list(d.items())[:most]]
                    if len(d) > most:
                        out.append(f"  {sign} ... and {len(d) - most} more (-n)")
        if not any(line.startswith(f + ".js ") for line in out) and git("diff", "--ignore-cr-at-eol", "--numstat", against, "--", f"data/{f}.js"):
            out.append(f"{f}.js: changed, in a part that isn't a table (git diff shows it)")
    return out


def changed(against="HEAD"):
    return sorted(m[1] for m in re.finditer(r"^data/(\w+)\.js$", git("diff", "--name-only", against, "--", "data") + git("ls-files", "-o", "--exclude-standard", "data"), re.M))


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("files", nargs="*"); p.add_argument("--against", default="HEAD"); p.add_argument("-n", type=int, default=12, help="the most rows of a kind to show")
    a = p.parse_args(); names = [re.sub(r"^data/|\.js$", "", f) for f in a.files] or changed(a.against)
    print("\n".join(report(names, a.against, a.n)) or "no data changed")


if __name__ == "__main__":
    main()
