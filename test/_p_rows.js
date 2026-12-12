var b = window.__bs, st = b.st;
function dump(tag){
  var el = document.getElementById('pin-list');
  out(tag + ' HTML: ' + (el ? el.innerHTML.replace(/\s+/g,' ') : 'NO EL'));
  out(tag + ' rows: ' + (el ? el.querySelectorAll('.prow').length : -1) + ' multi=' + st.multi + ' pins=' + st.pins.length + ' linked=' + st.pins.map(function(p){return p.linked;}).join(','));
}
st.pinMode='tag'; st.multi=false; st.pins=[{pin:{x:10,y:10},handle:{x:20,y:20},kind:'rel',linked:true}]; st.pinIdx=0;
b.draw(); dump('单钉');
st.multi=true; st.pins.push({pin:{x:30,y:30},handle:{x:40,y:40},kind:'rel',linked:false});
st.pins.push({pin:{x:50,y:50},handle:{x:60,y:60},kind:'rel',linked:true});
b.draw(); dump('多钉');
