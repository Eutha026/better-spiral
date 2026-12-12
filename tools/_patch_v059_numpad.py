# -*- coding: utf-8 -*-
# 0.5.9：中文输入法（全角/组字态）会吞掉数字 → 不再依赖 type=number 与 e.key，改用物理键位 e.code 手动落字
import io, os, sys

ROOT = r"D:\deepseek harness\GongZuoQv"
BS = os.path.join(ROOT, "BetterSpiral")
BR = os.path.join(ROOT, "BetterRotate")


def load(p):
    with io.open(p, "r", encoding="utf-8", newline="") as f:
        return f.read().replace("\r\n", "\n")


def save(p, s):
    with io.open(p, "w", encoding="utf-8", newline="") as f:
        f.write(s.replace("\n", "\r\n"))


def sub(s, name, old, new, cnt=1):
    if s.count(old) != cnt:
        print("MISS [%s] found=%d expect=%d" % (name, s.count(old), cnt))
        print(old[:300])
        sys.exit(1)
    print("ok   [%s]" % name)
    return s.replace(old, new)


# ---------------------------------------------------------------- BetterSpiral
M = load(os.path.join(BS, "js", "main.js"))

HELPER = """/* 0.5.9：中文输入法（全角数字 / 组字态）会把数字吃掉。
   type=number 遇到全角直接丢弃，keydown 的 e.key 在组字时是 "Process"，
   所以这两条路都不可靠 —— 改由物理键位 e.code 手动落字，落完再统一提交。 */
function numKeys(inp, allowDot, allowMinus, commit) {
  inp.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = null, code = e.code || '';
    var m = /^(?:Digit|Numpad)([0-9])$/.exec(code);
    if (m) k = m[1];
    else if (e.key && /^[0-9]$/.test(e.key)) k = e.key;
    else if (e.key && /^[\\uFF10-\\uFF19]$/.test(e.key)) k = String.fromCharCode(e.key.charCodeAt(0) - 0xFEE0);
    else if (allowDot && (e.key === '.' || e.key === '\\uFF0E' || e.key === '\\u3002')) k = '.';
    else if (allowMinus && (e.key === '-' || e.key === '\\uFF0D' || e.key === '\\u2212')) k = '-';
    if (k == null) return;
    e.preventDefault();
    e.stopPropagation();
    if (inp.readOnly) return;
    var v = inp.value, a = inp.selectionStart, b = inp.selectionEnd;
    if (typeof a !== 'number') { a = v.length; b = v.length; }
    inp.value = v.slice(0, a) + k + v.slice(b);
    try { inp.setSelectionRange(a + 1, a + 1); } catch (e0) {}
    trace('数字输入 “' + k + '” → ' + inp.value);
  });
  // 只在失焦 / 回车时提交，边打边提交会被 clamp 抢走（"0.5" 打到 "0" 就被改成 0.1）
  inp.addEventListener('blur', function () { if (commit) commit(); });
  inp.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (commit) commit();
    try { inp.blur(); } catch (e0) {}
  });
}

function bindUI() {"""

M = sub(M, "helper", "function bindUI() {", HELPER)

M = sub(M, "wire",
        "  [['in-turns', 0.25, 0.1, 20, 1], ['in-arms', 1, 1, 8, 0], ['in-growth', 0.1, 1.02, 400, 3]].forEach(function (cfg) {\n"
        "    var el = $(cfg[0]);\n",
        "  [['in-turns', 0.25, 0.1, 20, 1], ['in-arms', 1, 1, 8, 0], ['in-growth', 0.1, 1.02, 400, 3]].forEach(function (cfg) {\n"
        "    var el = $(cfg[0]);\n"
        "    numKeys(el, cfg[0] !== 'in-arms', false, function () {\n"
        "      el.dispatchEvent(new Event('change'));\n"
        "    });\n")

M = sub(M, "blur.commit",
        "    el.addEventListener('change', function () {\n"
        "      var v = clamp(+el.value || cfg[2], cfg[2], cfg[3]);",
        "    el.addEventListener('blur', function () {\n"
        "      el.dispatchEvent(new Event('change'));\n"
        "    });\n"
        "    el.addEventListener('change', function () {\n"
        "      var v = clamp(+el.value || cfg[2], cfg[2], cfg[3]);")

M = sub(M, "ver", "var VER = '0.5.8';", "var VER = '0.5.9';")
save(os.path.join(BS, "js", "main.js"), M)

H = load(os.path.join(BS, "index.html"))
H = sub(H, "in-turns", 'id="in-turns" type="number" step="0.25" min="0.1" max="20"',
        'id="in-turns" type="text" inputmode="decimal"')
H = sub(H, "in-growth", 'id="in-growth" type="number" step="0.1" min="1.02" max="400"',
        'id="in-growth" type="text" inputmode="decimal"')
H = sub(H, "in-arms", 'id="in-arms" type="number" step="1" min="1" max="8"',
        'id="in-arms" type="text" inputmode="numeric"')
H = H.replace("?v=0.5.8", "?v=0.5.9")
save(os.path.join(BS, "index.html"), H)
print("ok   [bs.html.v]")

# ---------------------------------------------------------------- BetterRotate
R = load(os.path.join(BR, "js", "main.js"))
OLD = """      inp.addEventListener('keydown', function (e) {
        if (state.composing || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
        var k = e.key;
        if (e.code && /^Numpad[0-9]$/.test(e.code)) k = e.code.charAt(5);
        var allowExtra = (inp === el.angle && (k === '.' || k === '-'));
        if (!/^[0-9]$/.test(k) && !allowExtra) return;
        e.preventDefault();"""
NEW = """      inp.addEventListener('keydown', function (e) {
        /* 0.5.9：不再因为「组字中」就放手 —— 中文输入法正是靠组字把数字吃掉的。
           数字一律用物理键位 e.code 认，认出来就自己落字，输入法拿不到这个键。 */
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        var k = null;
        var mm = /^(?:Digit|Numpad)([0-9])$/.exec(e.code || '');
        if (mm) k = mm[1];
        else if (e.key && /^[0-9]$/.test(e.key)) k = e.key;
        else if (e.key && /^[\\uFF10-\\uFF19]$/.test(e.key)) k = String.fromCharCode(e.key.charCodeAt(0) - 0xFEE0);
        else if (inp === el.angle && (e.key === '.' || e.key === '\\uFF0E' || e.key === '\\u3002')) k = '.';
        else if (inp === el.angle && (e.key === '-' || e.key === '\\uFF0D' || e.key === '\\u2212')) k = '-';
        if (k == null) return;
        e.preventDefault();
        e.stopPropagation();"""
R = sub(R, "br.keydown", OLD, NEW)
save(os.path.join(BR, "js", "main.js"), R)
print("ALL PATCHED")
