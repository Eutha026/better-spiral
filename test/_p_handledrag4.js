var b = window.__bs;
var st = b.st, cv = document.getElementById("cv"), rc = cv.getBoundingClientRect();
function evD(type, p, extra) { var q = b.d2s(p.x, p.y); var o = { clientX: Math.round(rc.left + q.x), clientY: Math.round(rc.top + q.y), bubbles: true, cancelable: true }; for (var k in (extra||{})) o[k]=extra[k]; cv.dispatchEvent(new MouseEvent(type, o)); }
function setup(multi, absFirst) {
  st.family="arch"; st.center={x:0,y:300}; st.rEnd=180; st.thetaV=0; st.turns=3; st.arms=3;
  st.mirror=false; st.ccw=false; st.pinMode="tag"; st.multi=multi; st.pinIdx=0; st.cutFrac=0.2; st.adjust=true;
  st.ref=null; st.lastSnap=null;
  var p0={x:260,y:300}, h0={x:320,y:360}; st.pins=[];
  var n = multi?3:1;
  for (var k=0;k<n;k++) st.pins.push({pin:b.armPoint(p0,k,3,{thetaV:0}), handle:b.armPoint(h0,k,3,{thetaV:0}), kind:(absFirst&&k===0)?"abs":"rel", linked:false});
  b.draw();
}
function dragC2(k, tag){
  st.pinIdx=k; b.draw();
  var from=b.handleDoc(k), to={x:from.x+60,y:from.y-30};
  evD("mousedown", from, {button:0});
  var g=st.grip;
  evD("mousemove", to, {buttons:1}); b.draw();
  evD("mouseup", to, {button:0}); b.draw();
  var hd=b.handleDoc(k);
  out(tag+" 臂"+(k+1)+" grip="+g+" 起点="+from.x.toFixed(1)+","+from.y.toFixed(1)+" 期望偏差="+Math.hypot(hd.x-to.x,hd.y-to.y).toFixed(3)+" 实际="+hd.x.toFixed(2)+","+hd.y.toFixed(2));
}
setup(false,false); dragC2(0,"单钉");
setup(true,false); for(var k=0;k<3;k++) dragC2(k,"多钉全相对");
setup(true,true); for(var k2=0;k2<3;k2++) dragC2(k2,"混合(1绝)");
