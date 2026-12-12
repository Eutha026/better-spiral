var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st;
function setup() {
  st.family = 'arch'; st.center = { x: 842.3177876615978, y: -1034.2752531969497 };
  st.rEnd = 294.2433175536213; st.thetaV = -11.740846475541318;
  st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
  st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0; st.cutFrac = 0.0256;
  st.pins = [
    { pin: { x: 869.625879186578, y: -632.346846605384 }, handle: { x: 1046.441378129386, y: -632.346846605384 }, kind: 'abs', linked: false },
    { pin: { x: 416.36326946997997, y: -1118.4203398732323 }, handle: { x: 302.9013244895819, y: -1232.1259631759099 }, kind: 'rel', linked: true },
    { pin: { x: 1131.4271580661139, y: -1356.0049600806592 }, handle: { x: 1044.7283805207876, y: -1491.230341209848 }, kind: 'rel', linked: true }
  ];
  b.draw();
}
function cp(p) { return p ? { x: p.x, y: p.y } : null; }
for (var k = 0; k < 3; k++) {
  setup();
  b.setPinIdx(k); b.draw();
  var p0 = cp(st.pins[k].pin), h0 = cp(st.pins[k].handle);
  b.setPinAt({ x: p0.x + 40, y: p0.y });
  b.draw();
  var p1 = cp(st.pins[k].pin), h1 = cp(st.pins[k].handle);
  var dPx = p1.x - p0.x, dPy = p1.y - p0.y;
  var dHx = h1 ? h1.x - h0.x : NaN, dHy = h1 ? h1.y - h0.y : NaN;
  out('drag pin #' + (k + 1) + ' +40,0 → dP=(' + dPx.toFixed(2) + ',' + dPy.toFixed(2) + ')'
    + ' dH=(' + dHx.toFixed(2) + ',' + dHy.toFixed(2) + ')'
    + ' Δ=(dH-dP)=(' + (dHx - dPx).toFixed(2) + ',' + (dHy - dPy).toFixed(2) + ')'
    + ' |dH|=(' + Math.hypot(dHx, dHy).toFixed(2) + ')');
}
// 对照：拖当前钉之后再切一次钉，看手柄/钉是否被动过
setup(); b.setPinIdx(0); b.draw();
var before = st.pins.map(function (p) { return p.pin.x.toFixed(2) + ',' + p.pin.y.toFixed(2); }).join(' | ');
b.setPinAt({ x: st.pins[0].pin.x + 40, y: st.pins[0].pin.y }); b.draw();
b.setPinIdx(1); b.draw(); b.setPinIdx(0); b.draw();
var after = st.pins.map(function (p) { return p.pin.x.toFixed(2) + ',' + p.pin.y.toFixed(2); }).join(' | ');
out('pin0 drag+switch  before=' + before);
out('                  after =' + after);
