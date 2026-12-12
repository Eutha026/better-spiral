# -*- coding: utf-8 -*-
import base64, json, subprocess, pathlib, sys
root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
REPO = "Eutha026/better-spiral"
KEEP_EXT = {".html",".js",".css",".json",".md",".py",".xml",".ps1",".txt",".bat",".jsx",".ai",".zip",".gitignore"}
SKIP_DIRS = {".git", "_out", "_archive", "node_modules"}
files = []
for p in sorted(root.rglob("*")):
    if not p.is_file(): continue
    rel = p.relative_to(root)
    if set(rel.parts) & SKIP_DIRS: continue
    if ".bak" in rel.name: continue
    if rel.name == ".gitignore" or rel.suffix.lower() in KEEP_EXT:
        if p.stat().st_size <= 2_000_000: files.append(rel)

def api(path, payload=None):
    cmd = ["gh","api","--method","POST","repos/"+REPO+path]
    if payload is not None: cmd += ["--input","-"]
    r = subprocess.run(cmd, input=(json.dumps(payload) if payload is not None else None),
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        print("FAIL", path, r.stderr[:400]); sys.exit(1)
    return json.loads(r.stdout or "{}")

print("files:", len(files))
# bootstrap：空仓库先用 contents API 落一个文件
readme = (root/"README.md").read_bytes()
boot = {"message":"init","content":base64.b64encode(readme).decode()}
r = subprocess.run(["gh","api","--method","PUT","repos/"+REPO+"/contents/README.md","--input","-"],
                   input=json.dumps(boot), capture_output=True, text=True, encoding="utf-8", errors="replace")
print("bootstrap rc", r.returncode, r.stderr[:200] if r.returncode else "ok")

tree = []
for rel in files:
    data = (root/rel).read_bytes()
    blob = api("/git/blobs", {"content": base64.b64encode(data).decode(), "encoding": "base64"})
    tree.append({"path": rel.as_posix(), "mode": "100644", "type": "blob", "sha": blob["sha"]})
print("blobs done")
t = api("/git/trees", {"tree": tree})
c = api("/git/commits", {"message":"更好的螺旋 1.0.0：首个正式版（含检查更新通道）","tree": t["sha"], "parents": []})
ref = subprocess.run(["gh","api","--method","PATCH","repos/"+REPO+"/git/refs/heads/main","--input","-"],
                     input=json.dumps({"sha": c["sha"], "force": True}), capture_output=True, text=True, encoding="utf-8", errors="replace")
print("ref rc", ref.returncode, ref.stderr[:300] if ref.returncode else "ok")
print("commit", c["sha"])
