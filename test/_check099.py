import pathlib, re, subprocess, os
d = pathlib.Path(os.environ["APPDATA"])/"Adobe/CEP/extensions/com.eutha.betterspiral/index.html"
edge = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
cmd = [edge, "--headless=new", "--disable-gpu", "--window-size=900,1400",
       "--virtual-time-budget=9000", "--dump-dom", d.as_uri()]
r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
t = r.stdout or ""
print("len", len(t), "rc", r.returncode)
print("mixed:", "混装" in t)
print("ver-token:", re.findall(r"ver\s*[0-9]+\.[0-9]+\.[0-9]+", t)[:3])
print("body:", (re.search(r"<body[^>]*>", t) or [None])[0])
print("applyChk:", (re.search(r'id="applyChk"[^>]*', t) or [None])[0])
print("dbg:", (re.search(r'id="dbg"[^>]*', t) or [None])[0])
if len(t) < 200: print("STDERR", r.stderr[:400])
