// 探针：切点拖到端头后，继续同方向拖 —— 只关心最后 8 步有没有动
var b = window.__bs, st = b.state || b.st;
function L(s){ out(s); }
try {
  st.pinMode = 'tag'; st.multi = false; st.pinIdx = 0; st.adjust = true;
  st.center = {x:0,y:0}; st.rEnd = 200; st.thetaV = 0; st.turns = 3; st.arms = 1;
  st.ref = null; st.lastSnap = null; st.pins = []; st.cutFrac = 0.5;
  b.ops.dropPin({x:260, y:60});
  b.draw();
  var s0 = b.sol(), E0 = s0.pin.E, rr = Math.hypot(E0.x, E0.y), a0 = Math.atan2(E0.y, E0.x);
  st.grip = 'e'; st.gripArm = 0; st.cutPrevAng = null;
  b.applyGrip({x: rr*Math.cos(a0), y: rr*Math.sin(a0)}); b.draw();
  var tail = [];
  for (var i = 1; i <= 40; i++) {
    var a = a0 + i * 0.35;
    b.applyGrip({x: rr*Math.cos(a), y: rr*Math.sin(a)}); b.draw();
    var cf = b.sol().pin.cutFrac;
    if (i > 32) tail.push(cf.toFixed(6));
  }
  L('最后 8 步 cutFrac: ' + tail.join(' → '));
} catch (e) { L('EXC ' + (e && e.message || e)); }
