import pathlib
p = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
s = p.read_text(encoding="utf-8")
s = s.replace("var thNew = st.cutThetaPrev + (st.ccw ? -dth : dth);", "var thNew = st.cutThetaPrev - dth;")
p.write_text(s, encoding="utf-8")
print("reverted to old sign (control)")
