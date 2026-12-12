var C = require('../src/spiral-core.js');
function distToSeg(p, a, b) { var vx = b.x - a.x, vy = b.y - a.y, wx = p.x - a.x, wy = p.y - a.y; var L2 = vx * vx + vy * vy; var t = L2 > 0 ? (wx * vx + wy * vy) / L2 : 0; t = t < 0 ? 0 : (t > 1 ? 1 : t); var dx = p.x - (a.x + vx * t), dy = p.y - (a.y + vy * t); return Math.sqrt(dx * dx + dy * dy); }
function distToPolyline(p, pts) { var m = Infinity; for (var i = 1; i < pts.length; i++) m = Math.min(m, distToSeg(p, pts[i - 1], pts[i])); return m; }
function perSeg(sol, o) {
  var arms = C.buildArms(sol, o); var truth = C.sampleCurve(sol, o, 80); var got = C.sampleBezier(arms[0], 20);
  var N = arms[0].length - 1; var per = 20; var out = [];
  for (var s = 0; s < N; s++) { var m = 0; for (var k = 0; k < per; k++) m = Math.max(m, distToPolyline(got[s * per + k], truth)); out.push(+m.toFixed(4)); }
  return out;
}
var oB = { family: 'arch', cx: 100, cy: 50, rEnd: 300, thetaV: 0.7, turns: 9, growth: 0, ccw: true, density: 8, arms: 1, mirror: false, pin: { mode: 'mid', rRatio: 0.55, backRad: 100 * C.D2R } };
var sB = C.solve(oB); console.log('B turns', sB.turns.toFixed(3), 'N', Math.round(8 * sB.turns), 'perSeg', JSON.stringify(perSeg(sB, oB)));
var oC = { family: 'log', cx: 0, cy: 0, rEnd: 240, thetaV: 0, turns: 2, growth: C.GOLDEN_GROWTH, ccw: true, density: 8, arms: 1, mirror: false, pin: null };
var sC = C.solve(oC); console.log('C perSeg', JSON.stringify(perSeg(sC, oC)));
var oD = { family: 'fermat', cx: 0, cy: 0, rEnd: 200, thetaV: 1.2, turns: 7, growth: 0, ccw: false, density: 12, arms: 1, mirror: false, pin: { mode: 'mid', rRatio: 0.5, backRad: 90 * C.D2R } };
var sD = C.solve(oD); console.log('D turns', sD.turns.toFixed(3), 'N', Math.round(12 * sD.turns), 'perSeg', JSON.stringify(perSeg(sD, oD)));
