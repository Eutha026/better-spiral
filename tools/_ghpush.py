# -*- coding: utf-8 -*-
import base64, json, subprocess, pathlib, sys
root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
REPO = "Eutha026/better-spiral"
SKIP_DIRS = {".git", "_out", "_archive", "node_modules"}
files = []
for p in sorted(root.rglob("*")):
    if not p.is_file():
        continue
    rel = p.relative_to(root)
    parts = set(rel.parts)
    if parts & SKIP_DIRS:
        continue
    if rel.name.endswith(".bak") or ".bak" in rel.name:
        continue
    if p.stat().st_size > 2_000_000:
        continue
    files.append(rel)

def api(path, payload=None):
    cmd = ["gh", "api", "--method", "POST", "repos/" + REPO + path]
    if payload is not None:
        cmd += ["--input", "-"]
    r = subprocess.run(cmd, input=(json.dumps(payload) if payload is not None else None),
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        print("API FAIL", path, r.stderr[:300]); sys.exit(1)
    return json.loads(r.stdout or "{}")

print("files:", len(files))
tree = []
for rel in files:
    data = (root/rel).read_bytes()
    blob = api("/git/blobs", {"content": base64.b64encode(data).decode(), "encoding": "base64"})
    tree.append({"path": rel.as_posix(), "mode": "100644", "type": "blob", "sha": blob["sha"]})
    print("  ok", rel.as_posix(), len(data))
t = api("/git/trees", {"tree": tree})
c = api("/git/commits", {"message": "更好的螺旋 1.0.0：首个正式版（含检查更新通道）", "tree": t["sha"]})
api("/git/refs", {"ref": "refs/heads/main", "sha": c["sha"]})
print("commit", c["sha"])
