# -*- coding: utf-8 -*-
"""跑金读数页并把结果存成 test/golden/<ver>.json。

用法：
    python test/make-golden.py
    python test/run-golden.py 0.9.39        # 存基线
    python test/run-golden.py 0.10.0-a1 --diff 0.9.39
"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
PAGE = ROOT / "test" / "_out" / "golden.html"
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
GDIR = ROOT / "test" / "golden"
GDIR.mkdir(parents=True, exist_ok=True)


def run():
    url = PAGE.as_uri()
    out = subprocess.run([EDGE, "--headless=new", "--disable-gpu", "--window-size=1280,900",
                          "--virtual-time-budget=30000", "--dump-dom", url],
                         capture_output=True, timeout=180)
    dom = out.stdout.decode("utf-8", "replace")
    m = re.search(r"@@GOLDEN@@(.*?)@@END@@", dom, re.S)
    if not m:
        err = re.search(r'id="out"[^>]*>(.*?)</pre>', dom, re.S)
        raise SystemExit("没拿到金读数；页面输出：\n" + (err.group(1)[:2000] if err else dom[:2000]))
    return json.loads(m.group(1))


def flat(g):
    idx = {}
    for sc in g["scenarios"]:
        n = sc["name"]
        if "error" in sc:
            idx[n] = {"ERROR": sc["error"]}
            continue
        r = sc["read"]
        for k, v in enumerate(r["pins"]):
            idx[f"{n}|pin{k}"] = v
        for k, v in enumerate(r["handles"]):
            idx[f"{n}|handle{k}"] = v
        for k, v in enumerate(r["sol"]):
            idx[f"{n}|sol{k}"] = v
        idx[f"{n}|meta"] = {"multi": r["multi"], "pinIdx": r["pinIdx"], "kind": r["kind"],
                            "anchors": r["anchors"]}
    return idx


def diff(a, b):
    fa, fb = flat(a), flat(b)
    bad = []
    for k in sorted(set(fa) | set(fb)):
        va, vb = fa.get(k, "<缺>"), fb.get(k, "<缺>")
        if va != vb:
            bad.append((k, va, vb))
    return bad


def main():
    ver = sys.argv[1] if len(sys.argv) > 1 else "unknown"
    g = run()
    p = GDIR / f"{ver}.json"
    p.write_text(json.dumps(g, ensure_ascii=False, indent=1), encoding="utf-8")
    nsc = len(g["scenarios"])
    nerr = sum(1 for s in g["scenarios"] if "error" in s)
    print(f"WROTE {p.name}  scenarios={nsc} errors={nerr}")
    if "--diff" in sys.argv:
        base = json.loads((GDIR / f"{sys.argv[sys.argv.index('--diff') + 1]}.json").read_text(encoding="utf-8"))
        bad = diff(base, g)
        print(f"差异 {len(bad)} 处")
        for k, va, vb in bad[:40]:
            print(f"  {k}\n    旧 {va}\n    新 {vb}")


if __name__ == "__main__":
    main()
