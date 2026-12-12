# -*- coding: utf-8 -*-
"""生成「拖过去就能用」的单文件交接包。

输入：test/_out/reltest.html（内含 spiral-core.js + js/main.js 的既生成副页）、
      test/reltest.js（200 条断言的运行器）、桌面那份交接 .md。
输出：桌面 Astra-BetterSpiral-一键包.html

页面四块：
  1 任务与读数（把 .md 原样塞进去）
  2 规范（SEARCH/REPLACE 输出格式）
  3 运行器：贴补丁 → 在本页 iframe 里跑 200 条断言 → 给结论与变化
  4 复现（[36] 的 23 步序列、探针脚本原文）

自测：?auto=1 跑基线；?auto=1&patch=<base64> 先应用补丁再跑。
"""
import base64
import io
import json
import os
import re
import sys

sys.stdout.reconfigure(encoding='utf-8')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # BetterSpiral/
OUT = r'C:\Users\yanzh\Desktop\Astra-BetterSpiral-一键包.html'
DOC = r'C:\Users\yanzh\Desktop\交接-Astra-多钉坐标问题.md'


def read(p):
    return io.open(p, encoding='utf-8').read()


def cut(src, marker, endmarker):
    i = src.find(marker)
    assert i >= 0, marker
    j = src.find(endmarker, i)
    assert j >= 0, endmarker
    return src[i:j]


def js_str(s):
    """JSON 字符串，且转义 </ 以免提前闭合宿主 <script>。"""
    return json.dumps(s, ensure_ascii=False).replace('</', '<\\/')


def main():
    html = read(os.path.join(ROOT, 'test/_out/reltest.html'))
    rtest = read(os.path.join(ROOT, 'test/reltest.js'))
    css = read(os.path.join(ROOT, 'css/main.css'))
    doc = read(DOC)

    # --- core ---
    i_core = html.find('/* ==== inlined src/spiral-core.js ==== */')
    assert i_core > 0
    core = html[i_core + len('/* ==== inlined src/spiral-core.js ==== */'):html.find('\n</script>', i_core)]
    # --- main.js ---
    m = '/* ==== inlined js/main.js ==== */'
    i_main = html.find(m)
    assert i_main > 0
    i_main += len(m) + 1
    j_main = html.find('\n\n</script>\n<pre id="out"', i_main)
    assert j_main > 0
    mainjs = html[i_main:j_main]
    # --- body markup（<body> 到第一个 script 之前）---
    i_body = html.find('<body>') + len('<body>')
    i_s1 = html.find('<script>', i_body)
    body = html[i_body:i_s1]

    assert 'function pinsForSolve' in mainjs, 'main.js 切片没取到函数'
    assert 'runRelTests' in rtest, 'reltest.js 不对'
    ver = re.search(r"var VER = '([^']+)'", mainjs)
    ver = ver.group(1) if ver else '?'

    tpl = {
        'css': css,
        'core': core,
        'main': mainjs,
        'rtest': rtest,
        'body': body,
        'ver': ver,
        'doc': PREFACE + doc,
    }

    page = PAGE.replace('__TPLDICT__', '{\n' + ',\n'.join(
        '  %s: %s' % (k, js_str(tpl[k])) for k in ('css', 'core', 'main', 'rtest', 'body', 'ver', 'doc')
    ) + '\n}')

    io.open(OUT, 'w', encoding='utf-8', newline='\n').write(page)
    print('wrote', OUT, os.path.getsize(OUT), 'bytes  (main.js', len(mainjs), 'B, ver', ver + ')')


PREFACE = u"""# 你要做什么（先读这一段）

这个 .html 是**自包含**的：里面嵌着 BetterSpiral v0.9.34 的完整源码（`js/main.js` + 内核
`src/spiral-core.js`）、200 条离线断言、以及一条能稳定跑红的复现。你不需要我在旁边跑任何测试。

## 你的输出只有一种东西：SEARCH / REPLACE 块

```
<<<<<<< SEARCH
（main.js 里被替换的原文，逐字节一致，含缩进）
=======
（替换后的文本）
>>>>>>> REPLACE
```

可以给多块，按顺序应用。**不要**输出整份 main.js（13 万字节），**不要**改 `test/reltest.js`
（它测的是不变量，不是你的实现）。新函数请整段贴在两个既有函数之间，不要放在文件末尾 `})();` 之后。

## 成功判据（页面会自动验，你不用算）

1. `[36] 随机序列(种子12345)：三颗钉、三根手柄任意时刻都不许重合` 变绿；
2. 下面四条护栏断言**不许变色**：

```
[36] 随机序列（本条的失败点：步 23，minC2=0.00）
0.5.43 手柄标记 == 尾巴控制点（同一臂）        当前 Δ=0.00
连点 6 次绝对：手柄不顺位循环                  当前 worst=0.000
切臂不改任何一颗的手柄锚点                     当前 worst=0.00e+0
```

3. 若你认为某条护栏断言的口径本身错了，请**明确说**：改哪一条、为什么、旧口径为什么不再成立。

## 页面怎么用（若你自己打开它）

顶部四个页签：① 任务（本文 + 交接文档全文）② 规范 ③ 跑断言 ④ 复现。
把 SEARCH/REPLACE 块贴进 ③ 的文本框 → 点「应用并跑 200 条」→ 立刻给出
`ALL PASS 200` 或 `FAILED k / 200`，并列出「新增红 / 变绿」的逐条差异。

---
"""

PAGE = r'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>BetterSpiral 一键包 · 多钉坐标问题（Astra）</title>
<style>
  :root{--bg:#1b1b1b;--bg2:#232323;--bg3:#2b2b2b;--line:#3d3d3d;--fg:#d8d8d8;--fg2:#9a9a9a;--accent:#3f8cff;--ok:#57c46b;--bad:#ff6b6b;--warn:#ffb454}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font:13px/1.6 "Segoe UI","Microsoft YaHei UI",sans-serif}
  header{display:flex;align-items:center;gap:10px;padding:8px 12px;background:var(--bg2);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5}
  header b{font-size:14px}
  header .sp{flex:1}
  .tab{padding:4px 10px;border:1px solid var(--line);background:var(--bg3);color:var(--fg2);border-radius:4px;cursor:pointer}
  .tab.on{background:#2d5fa8;border-color:#3f7bd0;color:#fff}
  main{padding:14px 18px;max-width:1100px}
  section{display:none}
  section.on{display:block}
  pre.md{white-space:pre-wrap;font:12px/1.55 Consolas,"Microsoft YaHei UI",monospace;background:#151515;border:1px solid var(--line);border-radius:4px;padding:12px;max-height:70vh;overflow:auto}
  pre.out{white-space:pre-wrap;font:12px/1.5 Consolas,monospace;background:#101010;border:1px solid var(--line);border-radius:4px;padding:10px;max-height:44vh;overflow:auto;margin:8px 0}
  textarea{width:100%;height:300px;background:#101010;color:#cfcfcf;border:1px solid var(--line);border-radius:4px;padding:10px;font:12px/1.5 Consolas,monospace}
  button{background:#2d5fa8;border:1px solid #3f7bd0;color:#fff;padding:6px 14px;border-radius:4px;cursor:pointer;font:13px inherit}
  button.ghost{background:var(--bg3);border-color:var(--line);color:var(--fg)}
  .verdict{margin:10px 0;padding:10px 12px;border-radius:4px;border:1px solid var(--line);background:#161616;font:13px/1.6 Consolas,monospace;white-space:pre-wrap}
  .verdict.ok{border-color:#2f6b3a;background:#14251a}
  .verdict.bad{border-color:#6b2f2f;background:#251414}
  .hint{color:var(--fg2)}
  iframe{width:900px;height:1300px;opacity:.01;position:fixed;left:-3000px;top:0;border:0}
  h3{margin:18px 0 6px;font-size:13px;color:var(--fg2);font-weight:600}
  .kv{display:grid;grid-template-columns:180px 1fr;gap:2px 12px;font:12px/1.6 Consolas,monospace}
  .kv i{color:var(--fg2);font-style:normal}
</style>
</head>
<body>
<header>
  <b>BetterSpiral 一键包</b>
  <span class="hint" id="hdrver"></span>
  <span class="sp"></span>
  <button class="tab on" data-tab="t1">① 任务</button>
  <button class="tab" data-tab="t2">② 规范</button>
  <button class="tab" data-tab="t3">③ 跑断言</button>
  <button class="tab" data-tab="t4">④ 复现</button>
</header>

<main>
<section id="t1" class="on">
  <h3>这一步不用你做任何事：下面就是全部背景与读数（交接文档原文）</h3>
  <pre class="md" id="docbox"></pre>
</section>

<section id="t2">
  <h3>你只需要输出一种东西：SEARCH / REPLACE 块</h3>
  <p class="hint">格式照下面，可以给多块，按顺序应用；每块必须能在原文里<b>精确找到且只找到一次</b>。
     页面会自动应用、跑 200 条断言、并告诉你哪几条变色。不需要你写测试。</p>
  <textarea id="fmt" readonly></textarea>
  <h3>规则</h3>
  <div class="kv">
    <i>允许</i><span>改任意函数体、改数据结构、加新函数（新函数请整段放在既有函数之间，不要放在文件末尾 <code>})();</code> 之后）</span>
    <i>不要</i><span>改断言文件 <code>test/reltest.js</code>；它测的是不变量，不是你的实现</span>
    <i>不要</i><span>输出整份 main.js（13 万字节），只给 SEARCH/REPLACE 块</span>
    <i>必须交代</i><span>四条护栏断言（见 ① 第 6.3 节）为什么不会变色；若变色，提前说明是契约需改还是真回归</span>
  </div>
</section>

<section id="t3">
  <h3>把 Astra 给的 SEARCH/REPLACE 块贴进来，然后点「应用并跑 200 条」</h3>
  <textarea id="patch" placeholder="<<<<<<< SEARCH&#10;    var _kF = (st.pinIdx == null) ? 0 : st.pinIdx;&#10;=======&#10;    var _kF = 0;&#10;>>>>>>> REPLACE"></textarea>
  <p>
    <button id="run">应用并跑 200 条</button>
    <button class="ghost" id="runbase">只跑基线（不贴补丁）</button>
    <button class="ghost" id="copy">复制失败清单</button>
    <button class="ghost" id="dl" disabled>下载打好补丁的 main.js</button>
    <span class="hint" id="status"></span>
  </p>
  <div class="verdict" id="verdict">尚未运行。基线会在页面打开后自动跑一次。</div>
  <pre class="out" id="dump">（这里显示断言页原始输出最后 4000 字符）</pre>
</section>

<section id="t4">
  <h3>失败复现（机器可跑，种子 12345）</h3>
  <pre class="md" id="rep"></pre>
</section>
</main>

<iframe id="fr"></iframe>
<div id="diag" style="display:none"></div>

<script>
var T = __TPLDICT__;
var BASE = null;   // 基线结果 {verdict, fail:[names], text}

document.getElementById('hdrver').textContent = '基座 v' + T.ver;
document.getElementById('docbox').textContent = T.doc;
document.getElementById('rep').textContent =
  'python test/_out/runprobe.py probe_fuzzA   // 种子 12345，40~60 步随机操作\n\n' +
  '失败点：步 23  minPin=807.94  minC2=0.00\n' +
  '序列：21:toggle k=1 ->true ; 22:toggle k=1 ->false ; 23:toggle k=2 ->true\n' +
  '同一步：TRUTH #1 c2Abs=83.13,398.19 offdoc=-487.90,36.44 d=675.97\n' +
  '        TRUTH #2 c2Abs=110.90,-277.20 offdoc=-487.90,36.44 d=675.97\n' +
  '675.97 = 半径≈390 转 120° 的弦长 → 存的文档坐标与偏移现算的差了一个臂角，绘制吃的是偏移。\n';
document.getElementById('fmt').value =
  '<<<<<<< SEARCH\n' +
  '被替换的原文（必须与源码逐字节一致，含缩进）\n' +
  '=======\n' +
  '替换后的文本\n' +
  '>>>>>>> REPLACE\n\n' +
  '<<<<<<< SEARCH\n' +
  '（可以有多块，按顺序应用）\n' +
  '=======\n' +
  '……\n' +
  '>>>>>>> REPLACE\n';

// ---------- SEARCH/REPLACE ----------
function parseBlocks(txt) {
  var out = [], re = /<{7}[^\n]*\r?\n([\s\S]*?)\r?\n={7}[^\n]*\r?\n([\s\S]*?)\r?\n>{7}[^\n]*/g, m;
  while ((m = re.exec(txt))) out.push({ search: m[1], replace: m[2] });
  return out;
}
function applyBlocks(src, blocks) {
  var log = [], bad = 0;
  for (var i = 0; i < blocks.length; i++) {
    var s = blocks[i].search, r = blocks[i].replace;
    var at = src.indexOf(s), n2 = at < 0 ? -1 : src.indexOf(s, at + 1);
    if (at < 0) { log.push('块' + (i + 1) + ' 未找到'); bad++; continue; }
    if (n2 >= 0) { log.push('块' + (i + 1) + ' 找到多处（不唯一）'); bad++; continue; }
    src = src.slice(0, at) + r + src.slice(at + s.length);
    log.push('块' + (i + 1) + ' 已应用');
  }
  return { src: src, log: log, bad: bad };
}

// ---------- 跑断言 ----------
function frameHTML(mainSrc) {
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>' + T.css + '</style>' +
    '<script>window.__errs=[];window.addEventListener("error",function(e){window.__errs.push(String(e.message)+" @ "+(e.filename||"?")+":"+(e.lineno||0));},true);<\/script>' +
    '</head><body>' + T.body +
    '<script>' + T.core + '<\/script>' +
    '<script>' + mainSrc + '<\/script>' +
    '<pre id="out">跑测试中…</pre>' +
    '<script>' + T.rtest + '<\/script>' +
    '</body></html>';
}

function runWith(mainSrc, cb) {
  var fr = document.getElementById('fr');
  fr.srcdoc = frameHTML(mainSrc);
  var t0 = Date.now(), ticks = 0;
  var iv = setInterval(function () {
    ticks++;
    var d;
    try { d = fr.contentDocument; } catch (e) { d = null; }
    var el = d && d.getElementById('out');
    var txt = el ? el.textContent : '';
    var done = txt && txt !== '跑测试中…' && /(ALL PASS \d+|FAILED \d+ \/ \d+)/.test(txt);
    if (done || Date.now() - t0 > 60000) {
      clearInterval(iv);
      cb(txt || '（没拿到输出：' + (Date.now() - t0 > 60000 ? '60 秒超时' : '空') + '）');
    }
  }, 120);
}

function summarize(txt) {
  var m = txt.match(/(ALL PASS \d+|FAILED \d+ \/ \d+)/);
  var verdict = m ? m[1] : '未完成';
  var fail = [];
  txt.split('\n').forEach(function (l) {
    if (/^FAIL\s/.test(l)) fail.push(l.replace(/^FAIL\s+/, '').trim());
  });
  var errs = [];
  txt.split('\n').forEach(function (l) {
    if (/Uncaught|启动期错误|NO __bs|is not defined|is not a function|Cannot read/.test(l)) errs.push(l.trim());
  });
  return { verdict: verdict, fail: fail, errs: errs, text: txt };
}

function render(res, logLines) {
  var v = document.getElementById('verdict');
  var ok = /^ALL PASS/.test(res.verdict);
  v.className = 'verdict ' + (ok ? 'ok' : 'bad');
  var lines = [];
  lines.push('结论：' + res.verdict);
  if (logLines && logLines.length) lines.push('补丁：' + logLines.join('；'));
  if (BASE) {
    var bset = {}, nnew = 0, nfix = 0, add = [], fix = [];
    BASE.fail.forEach(function (f) { bset[f] = 1; });
    var nset = {};
    res.fail.forEach(function (f) { nset[f] = 1; if (!bset[f]) { add.push(f); nnew++; } });
    BASE.fail.forEach(function (f) { if (!nset[f]) { fix.push(f); nfix++; } });
    lines.push('相对基线：新增红 ' + nnew + ' 条，变绿 ' + nfix + ' 条');
    var targetGreen = !nset['[36] 随机序列(种子12345)：三颗钉、三根手柄任意时刻都不许重合'] &&
      !/\[36\]/.test(res.fail.join('|'));
    if (targetGreen && nnew === 0) lines.push('✅ 达标：目标红已变绿，且没有新增红。');
    if (nnew > 0) lines.push('❌ 不达标：新增了红，见下面清单。');
    if (add.length) lines.push('  新增红：\n    ' + add.join('\n    '));
    if (fix.length) lines.push('  变绿：\n    ' + fix.join('\n    '));
  }
  if (res.errs.length) lines.push('运行期错误：\n  ' + res.errs.slice(0, 10).join('\n  '));
  if (res.fail.length) lines.push('当前红（' + res.fail.length + '）：\n  ' + res.fail.join('\n  '));
  v.textContent = lines.join('\n');
  document.getElementById('dump').textContent = res.text.slice(-4000);
  window.__last = { verdict: res.verdict, fail: res.fail, errs: res.errs };
}

function setStatus(s) { document.getElementById('status').textContent = s; }

function doRun(baselineOnly, cb) {
  var blocks = baselineOnly ? [] : parseBlocks(document.getElementById('patch').value);
  var applied;
  if (blocks.length) {
    applied = applyBlocks(T.main, blocks);
    if (applied.bad) {
      var v = document.getElementById('verdict');
      v.className = 'verdict bad';
      v.textContent = '补丁没应用上：\n  ' + applied.log.join('\n  ') +
        '\n\nSEARCH 段必须与源码逐字节一致（含缩进、空格、换行）。请对照 ① 第 5 节的代码原文重给。';
      return;
    }
    setStatus('补丁已应用，跑断言中…');
  } else {
    applied = { src: T.main, log: baselineOnly ? ['（基线）'] : ['（没找到 SEARCH/REPLACE 块，按基线跑）'] };
    setStatus('跑断言中…');
  }
  window.__lastSrc = applied.src;
  document.getElementById('dl').disabled = false;
  runWith(applied.src, function (txt) {
    var res = summarize(txt);
    if (baselineOnly && !BASE) BASE = res;
    render(res, applied.log);
    setStatus('完成 ' + (new Date()).toTimeString().slice(0, 8));
    document.getElementById('diag').textContent = '##V ' + res.verdict + '##D' + (window.__lastSrc ? 1 : 0) + '##';
    if (cb) cb();
  });
}

document.getElementById('run').onclick = function () { doRun(false); };
document.getElementById('runbase').onclick = function () { doRun(true); };
document.getElementById('dl').onclick = function () {
  if (!window.__lastSrc) return;
  var blob = new Blob([window.__lastSrc], { type: 'text/javascript;charset=utf-8' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'main.js';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  setStatus('已下载打过补丁的 main.js —— 把它发回给我即可');
};

document.getElementById('copy').onclick = function () {
  var o = window.__last;
  if (!o) return;
  var t = '结论：' + o.verdict + '\n' + (o.fail.length ? '失败：\n' + o.fail.join('\n') : '') +
    (o.errs.length ? '\n错误：\n' + o.errs.join('\n') : '');
  var ta = document.createElement('textarea');
  ta.value = t; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) { }
  document.body.removeChild(ta);
  setStatus('失败清单已复制到剪贴板');
};

// tabs
[].forEach.call(document.querySelectorAll('.tab'), function (b) {
  b.onclick = function () {
    [].forEach.call(document.querySelectorAll('.tab'), function (x) { x.classList.remove('on'); });
    [].forEach.call(document.querySelectorAll('section'), function (x) { x.classList.remove('on'); });
    b.classList.add('on');
    document.getElementById(b.dataset.tab).classList.add('on');
  };
});

// 自动跑基线 / 自测
(function boot() {
  var q = location.search;
  if (/auto=1/.test(q)) {
    var mm = /patch=([^&]+)/.exec(q);
    if (mm) {
      try {
        var dec = decodeURIComponent(escape(atob(decodeURIComponent(mm[1]))));
        document.getElementById('patch').value = dec;
      } catch (e) { }
      doRun(true, function () { doRun(false); });   // 先量基线，再量补丁
    } else {
      doRun(true);
    }
  } else {
    doRun(true);
  }
})();
</script>
</body>
</html>
'''

if __name__ == '__main__':
    main()
