var b = window.__bs; var st = b.st;
var R = 100, kk = 0.5522847498 * R;
var item = { kind:'PathItem', label:'参考圆', bounds:[-R,-R,R,R], paths:[{closed:true, pts:[
  [0,-R,-kk,0,kk,0],[R,0,0,-kk,0,kk],[0,R,kk,0,-kk,0],[-R,0,0,kk,0,-kk]]}]};
st.family='arch'; st.center={x:0,y:300}; st.rEnd=150; st.thetaV=0; st.turns=2; st.arms=3;
st.mirror=false; st.ccw=false; st.pinMode='tag'; st.multi=true; st.pinIdx=0; st.cutFrac=0.1;
var p0={x:200,y:300}, h0={x:260,y:340};
st.pins=[];
for (var k=0;k<3;k++){
  st.pins.push({ pin: b.armPoint(p0,k,3,{thetaV:0}), handle: b.armPoint(h0,k,3,{thetaV:0}), kind:'rel', linked:true });
}
b.setRef({items:[item]}); b.buildSnap(); b.draw();
function ang(v){return Math.atan2(v.y,v.x)*180/Math.PI;}
function nz(a){return (a+540)%360-180;}
for (var j=0;j<3;j++){
  st.pinIdx=j; b.draw();
  b.setPinAt({x:1,y:-99}); b.draw();
  var p=st.pins[j];
  var hv={x:p.handle.x-p.pin.x,y:p.handle.y-p.pin.y};
  var a=ang(hv);
  var tg=b.sol().pins[j];
  out('臂'+(j+1)+' pin='+p.pin.x.toFixed(3)+','+p.pin.y.toFixed(3)
    +' 手柄='+a.toFixed(3)+'° 与水平差='+Math.abs(nz(a)).toFixed(3)+'°'
    +' | solP='+tg.P.x.toFixed(3)+','+tg.P.y.toFixed(3));
}
