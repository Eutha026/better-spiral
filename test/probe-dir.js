// 探针：脱钉点拖动方向是否跟手（光标绕圆心逆时针 → 切点是否也逆时针）
var b = window.__bs, st = b.state || b.st;
function L(s){ out(s); }
try {
  st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.adjust = true;
  st.center = {x:0,y:0}; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
  st.ref = null; st.lastSnap = null; st.pins = []; st.cutFrac = 0.2;
  b.ops.dropPin({x:260, y:60});
  b.draw();
  var s0 = b.sol();
  var E0 = s0.pin.E;
  var angE0 = Math.atan2(E0.y, E0.x);
  L('起 切点角=' + (angE0*180/Math.PI).toFixed(2) + ' cutFrac=' + s0.pin.cutFrac.toFixed(4));
  var rr = Math.hypot(E0.x, E0.y);
  var a0 = angE0;
  b.hitTagGrip({x: E0.x, y: E0.y});
  st.grip = 'e'; st.gripArm = 0;
  b.applyGrip({x: rr*Math.cos(a0), y: rr*Math.sin(a0)});
  b.draw();
  for (var i = 1; i <= 6; i++) {
    var a = a0 + i * 0.12;
    b.applyGrip({x: rr*Math.cos(a), y: rr*Math.sin(a)});
    b.draw();
    var s2 = b.sol();
    var angE = Math.atan2(s2.pin.E.y, s2.pin.E.x) * 180 / Math.PI;
    L('步' + i + ' 光标角=' + (a*180/Math.PI).toFixed(2) + ' 切点角=' + angE.toFixed(2) + ' cutFrac=' + s2.pin.cutFrac.toFixed(4));
  }
  st.grip = null; st.gripArm = null;
} catch (e) { L('EXC ' + (e && e.message || e)); }
