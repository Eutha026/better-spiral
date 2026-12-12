var b = window.__bs;
var st = b.st;
var R = 100, kk = 0.5522847498 * R;
var item = { bounds: [-R, -R, R, R], paths: [{ closed: true, pts: [
  [0, -R, -kk, 0, kk, 0], [R, 0, 0, -kk, 0, kk], [0, R, kk, 0, -kk, 0], [-R, 0, 0, kk, 0, -kk]
] }] };
st.family='arch'; st.center={x:0,y:300}; st.rEnd=150; st.thetaV=0; st.turns=2; st.arms=1; st.mirror=false; st.ccw=false;
st.pinMode='tag'; st.multi=false; st.pinIdx=0; st.cutFrac=0.1;
st.pins=[{pin:{x:200,y:300},handle:{x:260,y:340},kind:'rel',linked:true}];
b.setRef(item); b.draw();
var pool = b.snapPool();
out('pool: segs=' + (pool&&pool.segs?pool.segs.length:'-') + ' anchors=' + (pool&&pool.anchors?pool.anchors.length:'-') + ' centers=' + (pool&&pool.centers?pool.centers.length:'-'));
var sp = b.snapPt({x:0,y:-100});
out('snapPt(0,-100) = ' + JSON.stringify(sp));
var sp2 = b.snapPt({x:3,y:-97});
out('snapPt(3,-97) = ' + JSON.stringify(sp2));
