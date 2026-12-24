"""Run every export that reads your installed Ragnarok Zero client (official Global client, read-only), after a patch: each once what it
reads is up to date, the ones that don't wait for each other side by side. Then tools/check_client.py, and what changed.

    python tools/update_from_client.py                               # client in C:\\Gravity\\RagnarokZero
    python tools/update_from_client.py --client "D:\\Games\\RagnarokZero"
    python tools/update_from_client.py --only client dailies         # these, and nothing they read from
    python tools/update_from_client.py --list                        # the steps, and what each waits for

It stops at the first export that fails: what's running finishes, nothing new starts, and it prints that export's last lines. Nothing is
committed. The data that isn't in the client (prices, drops, monster stats) has its own scripts: see docs/development.md.
"""
import argparse, os, subprocess, sys, time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait

HERE = os.path.dirname(os.path.abspath(__file__))
# export: (the ones whose files it reads, extra arguments)
STEPS = {
    "mapnames": ((), ()),
    "mobnames": ((), ()),
    "tipbox": ((), ()),
    "itemtext": ((), ()),
    "cookbooks": ((), ()),
    "sprites": ((), ()),
    "spawns": (("mapnames", "mobnames"), ()),
    "minimaps": (("mapnames",), ()),
    "navi": (("mapnames", "minimaps", "spawns"), ()),
    "mvps": (("mapnames", "navi"), ()),
    "client": (("mapnames", "mobnames", "itemtext", "navi"), ()),
    "dailies": (("mobnames", "minimaps", "client"), ()),
    "costumes": (("client",), ("--offline",)),
    "costume_sprites": (("sprites", "client", "costumes"), ()),
    "look_frames": (("costume_sprites",), ()),
}


def ready(steps, done, started):
    """The steps that can start: not started, and everything they wait for (of the ones being run) done."""
    return [s for s, (after, _) in steps.items() if s not in started and all(a in done or a not in steps for a in after)]


def run(name, args):
    """One script: (its name, whether it worked, its seconds, what it printed)."""
    t = time.perf_counter()
    r = subprocess.run([sys.executable, os.path.join(HERE, name + ".py"), *args], capture_output=True, env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    return name, r.returncode == 0, time.perf_counter() - t, (r.stdout + r.stderr).decode("utf-8", "replace")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--client", default=r"C:\Gravity\RagnarokZero"); p.add_argument("--only", nargs="+", choices=list(STEPS), metavar="STEP")
    p.add_argument("--list", action="store_true"); a = p.parse_args(); steps = {s: v for s, v in STEPS.items() if not a.only or s in a.only}
    if a.list:
        print("\n".join(f"{s}{' after ' + ', '.join(after) if after else ''}" for s, (after, _) in steps.items())); return
    if not os.path.exists(os.path.join(a.client, "data.grf")):
        raise SystemExit(f"no data.grf in {a.client}: give the client's folder with --client")
    t, done, started, failed, running = time.perf_counter(), set(), set(), [], set()
    with ThreadPoolExecutor(6) as ex:
        while True:
            for s in [] if failed else ready(steps, done, started):
                started.add(s); running.add(ex.submit(run, "export_" + s, ["--client", a.client, *steps[s][1]]))
            if not running:
                break
            over, running = wait(running, return_when=FIRST_COMPLETED)
            for f in over:
                name, ok, secs, text = f.result(); s = name[len("export_"):]
                print(f"{'done  ' if ok else 'FAILED'} {name} ({secs:.1f} s)", flush=True)
                if ok:
                    done.add(s)
                else:
                    failed.append(s); print("\n".join("  " + x for x in text.splitlines()[-15:]))
    left = [s for s in steps if s not in started]
    if failed:
        raise SystemExit(f"stopped: {', '.join(failed)} failed" + (f"; not run: {', '.join(left)}" if left else ""))
    _, ok, _, text = run("check_client", ["--client", a.client])
    print(f"\ncheck_client.py, after {time.perf_counter() - t:.0f} s:\n" + "\n".join("  " + x for x in text.splitlines()[-12:]))
    from data_diff import changed, report
    print("\nWhat changed (python tools/data_diff.py shows more):\n" + ("\n".join(report(changed(), most=4)) or "  nothing"))
    if not ok:
        raise SystemExit("check_client.py found differences")


if __name__ == "__main__":
    main()
