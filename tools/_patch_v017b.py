# -*- coding: utf-8 -*-
"""0.1.17 第二批：导出 inShell/outerPts/gripPts/curParams/loadPreset，供离线断言用。"""
import sys, pathlib

M = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral\js\main.js")
raw = M.read_bytes(); crlf = b"\r\n" in raw
t = raw.decode("utf-8")
if crlf: t = t.replace("\r\n", "\n")

old = """  outerPt: outerPt, distToArms: distToArms, enterAdjust: enterAdjust, exitAdjust: exitAdjust,
  tmpArms: function () { return TMP.arms; }, tmpSol: function () { return TMP.sol; } };"""
new = """  outerPt: outerPt, outerPts: outerPts, inShell: inShell, gripPts: gripPts,
  distToArms: distToArms, enterAdjust: enterAdjust, exitAdjust: exitAdjust,
  curParams: curParams, loadPreset: loadPreset, dirtyNow: dirtyNow,
  tmpArms: function () { return TMP.arms; }, tmpSol: function () { return TMP.sol; } };"""
if t.count(old) != 1:
    print("FAIL hits=%d" % t.count(old)); sys.exit(1)
t = t.replace(old, new, 1)
if crlf: t = t.replace("\n", "\r\n")
M.write_bytes(t.encode("utf-8"))
print("ok exports")
