'use strict';
/* ================= Abgleich Handy ↔ PC =================
   Jede Änderung bekommt einen Zeitstempel (_t), Löschungen werden gemerkt (D.del).
   Beim Zusammenführen gewinnt pro Eintrag die neuere Version; Gelöschtes bleibt gelöscht. */
D.del=D.del||{};D.meta=D.meta||{};
if(!D.meta.dev)D.meta.dev=uid();
var SYNC_COLS=['docs','kunden','artikel','ausgaben','serien'];
var syncCache={},cfgCache='';
function recStr(r){return JSON.stringify(r,function(k,v){return k==='_t'?undefined:v;});}
function cfgStr(){var f=Object.assign({},D.firm);return JSON.stringify([f,D.set]);}
(function initCache(){SYNC_COLS.forEach(function(c){(D[c]||[]).forEach(function(r){if(r&&r.id)syncCache[c+':'+r.id]=recStr(r);});});cfgCache=cfgStr();})();
window.beforeStore=function(){
  var now=Date.now(),seen={};
  SYNC_COLS.forEach(function(c){
    (D[c]||[]).forEach(function(r){
      if(!r||!r.id)return;var k=c+':'+r.id,s=recStr(r);seen[k]=1;
      if(syncCache[k]!==s){r._t=now;syncCache[k]=s;}
    });
  });
  Object.keys(syncCache).forEach(function(k){if(!seen[k]){var id=k.slice(k.indexOf(':')+1);D.del[id]=now;delete syncCache[k];}});
  var cs=cfgStr();if(cs!==cfgCache){D.meta.cfgT=now;cfgCache=cs;}
  /* alte Löschvermerke (über 2 Jahre) aufräumen */
  if(Math.random()<0.02){var lim=now-730*864e5;Object.keys(D.del).forEach(function(id){if(D.del[id]<lim)delete D.del[id];});}
};
var DEVICE_SET=['lock','autoBak','autoUpd','notify'];
function mergeData(R2){
  var st={neu:0,akt:0,weg:0};
  var del=Object.assign({},R2.del||{});Object.keys(D.del).forEach(function(id){del[id]=Math.max(del[id]||0,D.del[id]);});
  SYNC_COLS.forEach(function(c){
    var loc={},rem={},ids={};
    (D[c]||[]).forEach(function(r){if(r&&r.id){loc[r.id]=r;ids[r.id]=1;}});
    (R2[c]||[]).forEach(function(r){if(r&&r.id){rem[r.id]=r;ids[r.id]=1;}});
    var out=[];
    Object.keys(ids).forEach(function(id){
      var a=loc[id],b=rem[id],pick;
      if(a&&b)pick=(b._t||0)>(a._t||0)?b:a;else pick=a||b;
      if(del[id]&&del[id]>=(pick._t||0)){if(a)st.weg++;return;}
      if(!a)st.neu++;else if(pick===b&&recStr(a)!==recStr(b))st.akt++;
      out.push(pick);
    });
    if(c==='docs')out.sort(function(x,y){return String(y.datum||'').localeCompare(String(x.datum||''))||String(y.nr||'~').localeCompare(String(x.nr||'~'));});
    D[c]=out;
  });
  D.del=del;
  var sq=R2.seq||{};Object.keys(sq).forEach(function(k){D.seq[k]=Math.max(D.seq[k]||0,sq[k]||0);});
  if((R2.meta&&R2.meta.cfgT||0)>(D.meta.cfgT||0)){
    var keep={};DEVICE_SET.forEach(function(k){keep[k]=D.set[k];});
    D.firm=Object.assign({},R2.firm||{});D.set=Object.assign({},DEF,R2.set||{},keep);D.meta.cfgT=R2.meta.cfgT;st.cfg=true;
  }
  /* Cache neu, damit die übernommenen Einträge nicht als „geändert“ gelten */
  syncCache={};SYNC_COLS.forEach(function(c){(D[c]||[]).forEach(function(r){if(r&&r.id)syncCache[c+':'+r.id]=recStr(r);});});cfgCache=cfgStr();
  localStorage.setItem('fr-data',JSON.stringify(D));
  return st;
}
function syncName(){return 'Fox-Rechnung-Abgleich '+(isNative()?'Handy':'PC')+' '+today()+'.json';}
function syncSheet(){
  var other=isNative()?'PC':'Handy';
  openSheet('<h3>Handy ↔ PC abgleichen</h3>'+
    '<div class="srow"><small style="color:var(--fg)">So bleiben Handy und PC auf demselben Stand:</small>'+
    '<small><b>1.</b> Auf dem '+other+': „Abgleich-Datei senden“ – z. B. über Google Drive, E-Mail, Nearby Share oder USB-Kabel.</small>'+
    '<small><b>2.</b> Hier: „Abgleich-Datei laden“. Beide Stände werden zusammengeführt – nichts geht verloren, die neuere Änderung gewinnt.</small>'+
    '<small><b>3.</b> Danach hier „Abgleich-Datei senden“ und auf dem '+other+' laden, damit dort auch alles neu ist.</small></div>'+
    '<button class="btn pri wide" data-act="sync-load">'+ic('down')+'Abgleich-Datei laden</button>'+
    '<button class="btn wide" data-act="sync-send">'+ic('share')+'Abgleich-Datei senden</button>'+
    (D.meta.lastSync?'<p class="hint" style="text-align:center">Zuletzt abgeglichen: '+dDE(iso(new Date(D.meta.lastSync)))+'</p>':''));
}
async function syncSend(){
  store();var b=b64utf8(JSON.stringify(D)),nm=syncName();
  try{
    if(!R){webDownload(b,nm,'application/json');return;}
    if(isNative())await R.share({data:b,name:nm,mime:'application/json',subject:'Fox Rechnung Abgleich',text:'Abgleich-Datei für Fox Rechnung',email:'',title:'Zum PC schicken mit'});
    else{var r=await R.saveFile({data:b,name:nm,mime:'application/json',folder:'Abgleich',reveal:true});toast('Gespeichert: '+(r.path||nm)+' – jetzt aufs Handy schicken.',7000);}
  }catch(e){toast(errText(e).slice(0,150),6000);}
}
function syncLoad(){fileMode='sync';var i=$('#fileIn');i.value='';i.multiple=false;i.removeAttribute('capture');i.accept='application/json,.json,*/*';i.click();}
$('#fileIn').addEventListener('change',function(e){
  if(fileMode!=='sync')return;
  var f=e.target.files&&e.target.files[0];if(!f)return;
  var rd=new FileReader();
  rd.onload=function(){
    try{
      var j=JSON.parse(rd.result);if(!j||!Array.isArray(j.docs))throw new Error('Das ist keine Fox-Rechnung-Datei.');
      if(j.meta&&j.meta.dev&&j.meta.dev===D.meta.dev)toast('Hinweis: Die Datei stammt von diesem Gerät.',4000);
      var st=mergeData(j);D.meta.lastSync=Date.now();store();render();
      openSheet('<h3>Abgleich fertig</h3><div class="srow"><b>'+st.neu+' neu · '+st.akt+' aktualisiert · '+st.weg+' gelöscht</b>'+(st.cfg?'<small>Firmendaten und Einstellungen wurden übernommen.</small>':'')+'</div>'+
        '<p class="hint">Schick jetzt noch „Abgleich-Datei senden“ zurück, damit das andere Gerät auch alles hat.</p><button class="btn pri wide" data-act="sync-send">'+ic('share')+'Abgleich-Datei senden</button><button class="btn wide" data-act="close">Fertig</button>');
    }catch(x){toast(errText(x),6000);}
  };rd.readAsText(f);
});
(function(){var _es=window.extraSettings;window.extraSettings=function(){return sRow('sync','Handy ↔ PC abgleichen',D.meta.lastSync?'Zuletzt '+dDE(iso(new Date(D.meta.lastSync))):'Daten zwischen Handy und Windows-PC übertragen')+(_es?_es():'');};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){case 'sync':syncSheet();break;case 'sync-send':syncSend();break;case 'sync-load':syncLoad();break;}
});
