var b = window.__bs;
var st = b.st;
out('has setRef: ' + (typeof b.setRef) + ' has buildSnap: ' + (typeof b.buildSnap));
var R = 100;
var item = { bounds: [-R,-R,R,R], paths: [{ closed: true, pts: [[0,-R,0,0,0,0],[R,0,0,0,0,0],[0,R,0,0,0,0],[-R,0,0,0,0,0]] }] };
b.setRef({ items: [item] });
out('ref items: ' + (st.ref && st.ref.items ? st.ref.items.length : 'null'));
try { b.buildSnap(); } catch (e) { out('buildSnap threw: ' + e.message); }
var pool = b.snapPool();
out('after explicit buildSnap: anchors=' + (pool && pool.anchors ? pool.anchors.length : '-') + ' centers=' + (pool && pool.centers ? pool.centers.length : '-') + ' segs=' + (pool && pool.segs ? pool.segs.length : '-'));
