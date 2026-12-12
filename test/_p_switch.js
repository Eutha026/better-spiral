var b = window.__bs;
if (!b) { out('NO __bs'); return; }
var st = b.st;
st.family = 'arch'; st.center = { x: 842.3177876615978, y: -1034.2752531969497 };
st.rEnd = 294.2433175536213; st.thetaV = -11.740846475541318;
st.turns = 3; st.arms = 3; st.mirror = false; st.ccw = false;
st.pinMode = 'tag'; st.multi = true; st.pinIdx = 0;
st.cutFrac = 0.0256;
st.pins = [
  { pin: { x: 869.625879186578, y: -632.346846605384 }, handle: { x: 1046.441378129386, y: -632.346846605384 }, kind: 'abs', linked: false },
  { pin: { x: 416.36326946997997, y: -1118.4203398732323 }, handle: { x: 302.9013244895819, y: -1232.1259631759099 }, kind: 'rel', linked: true },
  { pin: { x: 1131.4271580661139, y: -1356.0049600806592 }, handle: { x: 1044.7283805207876, y: -1491.230341209848 }, kind: 'rel', linked: true }
];
function snap(tag) {
  out(tag + ' rEnd=' + st.rEnd.toFixed(3) + ' thetaV=' + st.thetaV.toFixed(3)
    + ' pins=' + st.pins.map(function (p) { return p.pin.x.toFixed(1) + ',' + p.pin.y.toFixed(1); }).join(' | ')
    + ' h=' + st.pins.map(function (p) { return (p.handle ? p.handle.x.toFixed(1) + ',' + p.handle.y.toFixed(1) : 'null'); }).join(' | '));
}
b.draw(); snap('init   ');
for (var i = 1; i <= 3; i++) {
  b.setPinIdx(i % 3);
  b.draw();
  snap('idx=' + (i % 3) + ' ');
}
b.setPinIdx(0); b.draw(); snap('back0  ');
