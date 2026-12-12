# -*- coding: utf-8 -*-
import pathlib, re
root = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterSpiral")
br = pathlib.Path(r"D:\deepseek harness\GongZuoQv\BetterRotate")

# 1) 抄更新模块
u = (br/"js"/"update.js").read_text(encoding="utf-8")
u = u.replace("BRUpdate", "BSUpdate").replace("better-rotate", "better-spiral").replace("更好的旋转", "更好的螺旋")
(root/"js"/"update.js").write_text(u, encoding="utf-8")
print("update.js", len(u), "chars")

# 2) index.html
idx = root/"index.html"; t = idx.read_text(encoding="utf-8")
assert t.count("?v=0.99.2") == 2
t = t.replace("?v=0.99.2", "?v=1.0.0")
old = '<script src="js/main.js?v=1.0.0"></script>'
assert t.count(old) == 1
t = t.replace(old, '<script src="js/update.js?v=1.0.0"></script>\n' + old)
idx.write_text(t, encoding="utf-8")

# 3) main.js
p = root/"js"/"main.js"; s = p.read_text(encoding="utf-8")
assert s.count("var VER = '0.99.2';") == 1
s = s.replace("var VER = '0.99.2';", "var VER = '1.0.0';")

wiring = r"""
/* ---------------- 更新通道（照更好的旋转：js/update.js） ---------------- */
var Upd = (typeof window !== 'undefined' && window.BSUpdate) || null;
var pendingMeta = null;
function updBtn(t) { var b = $('btn-upd'); if (b) b.textContent = t; }
function doCheckUpd(silent) {
  if (!Upd) { if (!silent) toast('更新组件未加载', 3000); return; }
  if (!Upd.NODE) { if (!silent) toast('需要重启 Illustrator 才能联网更新', 3600); return; }
  if (!silent) updBtn('检查中…');
  Upd.check(VER, function (err, meta, hasNew) {
    if (err) { updBtn('检查更新'); if (!silent) toast('检查失败：' + (err && err.message || err), 4200); return; }
    if (!hasNew) { pendingMeta = null; updBtn('检查更新'); if (!silent) toast('已是最新版 v' + VER, 2600); return; }
    pendingMeta = meta;
    updBtn('更新到 v' + meta.version);
    if (!silent) toast('发现新版本 v' + meta.version + '，再点一次更新', 4200);
  });
}
function doUpdate(meta) {
  if (!Upd || !Upd.NODE) { toast('需要重启 Illustrator 才能联网更新', 3600); return; }
  if (!EXT) { toast('定位不到扩展目录，更新中止', 3600); return; }
  updBtn('下载中…');
  Upd.updateNow(meta, EXT, {
    onProgress: function (got, total) { updBtn('下载 ' + (total ? Math.round(got / total * 100) : 0) + '%'); },
    onStage: function (stg) {
      if (stg === 'extract') updBtn('解压中…');
      else if (stg === 'install') updBtn('安装中…');
      else if (stg === 'verify') updBtn('校验中…');
    }
  }, function (err) {
    if (err) { updBtn('重试更新'); toast('更新失败：' + (err && err.message || err), 4600); return; }
    updBtn('已更新');
    toast('已更新到 v' + meta.version + '，关掉面板重开生效', 5000);
    pendingMeta = null;
  });
}
function initUpdate() {
  var btn = $('btn-upd');
  if (!btn) return;
  btn.addEventListener('click', function () { if (pendingMeta) doUpdate(pendingMeta); else doCheckUpd(false); });
}
"""
anchor = "  dragMode: function () { return drag ? drag.mode : null; } };"
assert s.count(anchor) == 1, s.count(anchor)
s = s.replace(anchor, anchor + "\n\ntry { initUpdate(); } catch (eUpd) { }\n" + wiring)
p.write_text(s, encoding="utf-8")

# 4) manifest
mf = root/"CSXS"/"manifest.xml"; m = mf.read_text(encoding="utf-8")
assert m.count("0.99.2") == 2
mf.write_text(m.replace("0.99.2", "1.0.0"), encoding="utf-8")
print("1.0.0 patched")
