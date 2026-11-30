'use strict';
/* ================= Zeiterfassung, Fahrtenbuch, Statistik, Warnung Kleinunternehmer-Grenze ================= */
D.zeiten=D.zeiten||[];D.fahrten=D.fahrten||[];
D.set=Object.assign({satz:35,kmSatz:0.30,kmKunde:0.50},D.set);
if(window.SYNC_COLS&&SYNC_COLS.indexOf('zeiten')<0)SYNC_COLS.push('zeiten','fahrten');

function hm(min){min=Math.round(+min||0);return Math.floor(min/60)+':'+pad(min%60,2)+' h';}
function hDec(min){return Math.round((+min||0)/60*100)/100;}
function satzOf(kid){var k=getK(kid);return k&&k.satz&&num(k.satz)?num(k.satz):+D.set.satz||0;}

/* ---------- Zeiterfassung ---------- */
var zTick=null;
function timerRun(){return D.meta.timer||null;}
function renderZeiten(){
  var t=timerRun(),h='<div class="view"><div class="topbar"><button class="ib" data-act="go-home" aria-label="Zurück">'+ic('back')+'</button><h2>Zeiterfassung</h2></div>';
  h+='<div class="box">';
  if(t){
    h+='<p class="lbl" style="margin:0">Läuft für '+esc(kName(getK(t.kundeId))||'?')+'</p><div class="big" id="zClock">'+hm((Date.now()-t.start)/60000)+'</div><small class="hint">'+esc(t.taetigkeit||'')+' · seit '+new Date(t.start).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})+'</small>'+
      '<button class="btn pri wide" data-act="z-stop">'+ic('check')+'Stopp und speichern</button><button class="lnk" data-act="z-cancel">Verwerfen</button>';
  }else{
    h+='<p class="lbl" style="margin:0">Stoppuhr</p><label class="fl"><span>Kunde</span><select id="zK">'+kOpts(D.meta.lastZK)+'</select></label>'+
      '<label class="fl"><span>Tätigkeit</span><input type="text" id="zT" value="'+esc(D.meta.lastZT||'')+'" placeholder="z. B. Gartenarbeit"></label>'+
      '<button class="btn pri wide" data-act="z-start">'+ic('eye')+'Start</button>';
  }
  h+='</div><button class="btn wide" data-act="z-add">'+ic('plus')+'Zeit nachtragen</button>';
  var open=D.zeiten.filter(function(z){return !z.rechnung;}),byK={};
  open.forEach(function(z){(byK[z.kundeId]=byK[z.kundeId]||[]).push(z);});
  var ks=Object.keys(byK);
  if(!ks.length&&!t)h+='<div class="empty">'+ic('eye')+'<div>Noch keine offenen Zeiten. Starte die Stoppuhr, wenn du beim Kunden anfängst.</div></div>';
  ks.forEach(function(kid){
    var list=byK[kid].sort(function(a,b){return String(b.datum).localeCompare(String(a.datum));}),min=0,amt=0;
    list.forEach(function(z){min+=z.min;amt+=Math.round(hDec(z.min)*cents(z.satz));});
    h+='<div class="box"><div class="kpi"><b>'+esc(kName(getK(kid))||'Ohne Kunde')+'</b><b>'+hm(min)+' · '+eur(amt)+'</b></div>'+
      list.map(function(z){return '<button class="kpi" data-act="z-edit" data-id="'+z.id+'" style="border:0;background:none;padding:4px 0;width:100%;text-align:left"><span>'+dDE(z.datum)+' · '+esc(z.taetigkeit||'')+'</span><small class="hint">'+hm(z.min)+'</small></button>';}).join('')+
      (kid&&getK(kid)?'<button class="btn pri sm" data-act="z-bill" data-k="'+kid+'">'+ic('doc')+'Abrechnen</button>':'')+'</div>';
  });
  var done=D.zeiten.filter(function(z){return z.rechnung;}).length;
  if(done)h+='<p class="hint" style="text-align:center">'+done+' Zeiten sind schon abgerechnet.</p>';
  $('#main').innerHTML=h+'</div>';
  clearInterval(zTick);if(t)zTick=setInterval(function(){var c=$('#zClock');if(!c||!timerRun()){clearInterval(zTick);return;}c.textContent=hm((Date.now()-timerRun().start)/60000);},15000);
}
function kOpts(sel){return '<option value="">– Kunde wählen –</option>'+D.kunden.slice().sort(function(a,b){return kName(a).localeCompare(kName(b),'de');}).map(function(k){return '<option value="'+k.id+'"'+(k.id===sel?' selected':'')+'>'+esc(kName(k))+'</option>';}).join('');}
function zSheet(id){
  var z=id?D.zeiten.filter(function(x){return x.id===id;})[0]:{datum:today(),min:60,kundeId:D.meta.lastZK||'',taetigkeit:D.meta.lastZT||''};if(!z)return;
  openSheet('<h3>'+(id?'Zeit bearbeiten':'Zeit nachtragen')+'</h3><div class="srow">'+
    '<label class="fl"><span>Kunde</span><select id="zeK">'+kOpts(z.kundeId)+'</select></label>'+
    '<label class="fl"><span>Tätigkeit</span><input type="text" id="zeT" value="'+esc(z.taetigkeit||'')+'"></label>'+
    '<div class="g3"><label class="fl"><span>Datum</span><input type="date" id="zeD" value="'+esc(z.datum)+'"></label><label class="fl"><span>Stunden</span><input type="text" inputmode="decimal" id="zeH" value="'+String(hDec(z.min)).replace('.',',')+'"></label>'+
    '<label class="fl"><span>€ / Std.</span><input type="text" inputmode="decimal" id="zeS" value="'+pf(z.satz!=null?z.satz:satzOf(z.kundeId))+'"></label></div></div>'+
    '<button class="btn pri wide" data-act="z-save" data-id="'+(id||'')+'">'+ic('check')+'Speichern</button>'+(id?'<button class="lnk" data-act="z-del" data-id="'+id+'">Löschen</button>':''));
  var ks=$('#zeK');ks.addEventListener('change',function(){$('#zeS').value=pf(satzOf(ks.value));});
}
function zBill(kid){
  var list=D.zeiten.filter(function(z){return !z.rechnung&&z.kundeId===kid;}).sort(function(a,b){return String(a.datum).localeCompare(String(b.datum));});
  var fr=D.fahrten.filter(function(f){return !f.rechnung&&f.kundeId===kid&&f.berechnen;});
  if(!list.length&&!fr.length)return;
  var d={id:uid(),typ:'RE',status:'entwurf',kundeId:kid,datum:today(),leistung:list.length?list[0].datum:fr[0].datum,leistungBis:'',ziel:+D.set.ziel,gueltig:+D.set.gueltig,betreff:'',intro:D.set.introRE,outro:D.set.outroRE,pos:[],created:Date.now()};
  var last=list.length?list[list.length-1].datum:'';if(last&&last!==d.leistung)d.leistungBis=last;
  /* gleiche Tätigkeit + gleicher Satz → eine Position, Tage in der Beschreibung */
  var grp={};
  list.forEach(function(z){var k=(z.taetigkeit||'Arbeitszeit')+'|'+z.satz;(grp[k]=grp[k]||[]).push(z);});
  Object.keys(grp).forEach(function(k){var g=grp[k],min=0;g.forEach(function(z){min+=z.min;});
    d.pos.push({t:g[0].taetigkeit||'Arbeitszeit',d:g.map(function(z){return dDE(z.datum)+': '+hm(z.min).replace(' h','');}).join(', '),m:hDec(min),e:'Std.',p:+g[0].satz||0,u:+D.set.ust});});
  if(fr.length){var km=0;fr.forEach(function(f){km+=f.km*(f.hin?2:1);});d.pos.push({t:'Anfahrt',d:fr.map(function(f){return dDE(f.datum)+' '+(f.km*(f.hin?2:1))+' km';}).join(', '),m:km,e:'km',p:+D.set.kmKunde||0,u:+D.set.ust});}
  list.forEach(function(z){z.rechnung=d.id;});fr.forEach(function(f){f.rechnung=d.id;});
  D.docs.unshift(d);store();go('edit',d.id);toast('Rechnung aus '+list.length+' Zeiten'+(fr.length?' und '+fr.length+' Fahrten':'')+' angelegt.');
}

/* ---------- Fahrtenbuch ---------- */
var fY=today().slice(0,4);
function fahrtKm(f){return (+f.km||0)*(f.hin?2:1);}
function renderFahrten(){
  var list=D.fahrten.filter(function(f){return String(f.datum).slice(0,4)===fY;}).sort(function(a,b){return String(b.datum).localeCompare(String(a.datum));});
  var km=0;list.forEach(function(f){km+=fahrtKm(f);});
  var ys={};ys[today().slice(0,4)]=1;D.fahrten.forEach(function(f){ys[String(f.datum).slice(0,4)]=1;});
  var h='<div class="view"><div class="topbar"><button class="ib" data-act="go-home" aria-label="Zurück">'+ic('back')+'</button><h2>Fahrtenbuch</h2></div>'+
    '<button class="btn pri wide" data-act="f-new">'+ic('plus')+'Fahrt erfassen</button>'+
    '<div class="chips scroll">'+Object.keys(ys).sort().reverse().map(function(y){return '<button class="chip" data-act="f-y" data-y="'+y+'" aria-pressed="'+(y===fY)+'">'+y+'</button>';}).join('')+'</div>'+
    '<div class="tiles"><div class="tile"><small>Kilometer '+fY+'</small><b>'+String(km).replace('.',',')+' km</b></div><div class="tile ok"><small>Pauschale ('+pf(D.set.kmSatz)+' €/km)</small><b>'+eur(Math.round(km*cents(D.set.kmSatz)))+'</b></div></div>'+
    '<p class="hint">Die Kilometerpauschale zählt in der EÜR automatisch als Ausgabe „Fahrtkosten“. Gilt für geschäftliche Fahrten mit deinem privaten Auto.</p><div class="list">';
  if(!list.length)h+='<div class="empty">'+ic('arrow')+'<div>Noch keine Fahrten in '+fY+'.</div></div>';
  list.forEach(function(f){h+='<button class="drow" data-act="f-edit" data-id="'+f.id+'"><div class="tx"><b>'+esc(f.nach||kName(getK(f.kundeId))||'Fahrt')+'</b><small>'+dDE(f.datum)+' · '+esc(f.zweck||'')+(f.hin?' · hin und zurück':'')+(f.berechnen?' · auf Rechnung':'')+'</small></div><div class="am"><b>'+String(fahrtKm(f)).replace('.',',')+' km</b></div></button>';});
  $('#main').innerHTML=h+'</div></div>';
}
function fSheet(id){
  var f=id?D.fahrten.filter(function(x){return x.id===id;})[0]:{datum:today(),hin:true,von:D.meta.lastVon||[D.firm.str,D.firm.ort].filter(Boolean).join(', ')};if(!f)return;
  openSheet('<h3>'+(id?'Fahrt bearbeiten':'Fahrt erfassen')+'</h3><div class="srow">'+
    '<div class="g2"><label class="fl"><span>Datum</span><input type="date" id="fD" value="'+esc(f.datum)+'"></label><label class="fl"><span>Kilometer (einfach)</span><input type="text" inputmode="decimal" id="fKm" value="'+(f.km?String(f.km).replace('.',','):'')+'"></label></div>'+
    '<label class="fl"><span>Kunde (optional)</span><select id="fK">'+kOpts(f.kundeId)+'</select></label>'+
    '<label class="fl"><span>Von</span><input type="text" id="fV" value="'+esc(f.von||'')+'"></label><label class="fl"><span>Nach</span><input type="text" id="fN" value="'+esc(f.nach||'')+'" placeholder="Ort oder Adresse"></label>'+
    '<label class="fl"><span>Zweck</span><input type="text" id="fZ" value="'+esc(f.zweck||'')+'" placeholder="z. B. Gartenpflege, Material holen"></label></div>'+
    '<label class="srow line" style="gap:10px"><div style="flex:1"><b>Hin und zurück</b><br><small>Kilometer zählen doppelt</small></div><input type="checkbox" class="sw" id="fH"'+(f.hin?' checked':'')+'></label>'+
    '<label class="srow line" style="gap:10px"><div style="flex:1"><b>Dem Kunden berechnen</b><br><small>Beim Abrechnen der Zeiten als „Anfahrt“ ('+pf(D.set.kmKunde)+' €/km)</small></div><input type="checkbox" class="sw" id="fB"'+(f.berechnen?' checked':'')+'></label>'+
    '<button class="btn pri wide" data-act="f-save" data-id="'+(id||'')+'">'+ic('check')+'Speichern</button>'+(id?'<button class="lnk" data-act="f-del" data-id="'+id+'">Löschen</button>':''));
  var ks=$('#fK');ks.addEventListener('change',function(){var k=getK(ks.value);if(k&&!$('#fN').value)$('#fN').value=[k.str,[k.plz,k.ort].join(' ').trim()].filter(Boolean).join(', ');if(k&&k.km&&!$('#fKm').value)$('#fKm').value=String(num(k.km)).replace('.',',');});
}

/* ---------- Statistik ---------- */
var sY=today().slice(0,4);
function renderStat(){
  var py=String(+sY-1),cur2=[0,0,0,0,0,0,0,0,0,0,0,0],prev=[0,0,0,0,0,0,0,0,0,0,0,0],byK={},offK={},days=[],tot=0,totP=0;
  D.docs.forEach(function(d){
    if(!isUms(d))return;var c=calc(d),y=yearOf(d),m=+String(d.datum).slice(5,7)-1;
    if(y===sY){cur2[m]+=c.pay;tot+=c.pay;var kn=kName(kOf(d))||'?';byK[kn]=(byK[kn]||0)+c.pay;}
    if(y===py){prev[m]+=c.pay;totP+=c.pay;}
    if(d.typ==='RE'&&d.status==='offen'){var kn2=kName(kOf(d))||'?';offK[kn2]=(offK[kn2]||0)+c.pay;}
    if(d.typ==='RE'&&d.bezahltAm&&y===sY&&!d.alt){var a=new Date(d.datum),b=new Date(d.bezahltAm);days.push(Math.max(0,Math.round((b-a)/864e5)));}
  });
  var mx=Math.max.apply(null,cur2.concat(prev).concat([1]));
  var top=Object.keys(byK).sort(function(a,b){return byK[b]-byK[a];});
  var avg=days.length?Math.round(days.reduce(function(a,b){return a+b;},0)/days.length):null;
  var diff=totP?Math.round((tot-totP)/Math.abs(totP)*100):null;
  var h='<div class="view"><div class="topbar"><button class="ib" data-act="go-home" aria-label="Zurück">'+ic('back')+'</button><h2>Statistik</h2></div>'+
    '<div class="chips scroll">'+[String(+today().slice(0,4)-2),String(+today().slice(0,4)-1),today().slice(0,4)].map(function(y){return '<button class="chip" data-act="s-y" data-y="'+y+'" aria-pressed="'+(y===sY)+'">'+y+'</button>';}).join('')+'</div>'+
    '<div class="tiles"><div class="tile"><small>Umsatz '+sY+'</small><b>'+eur(tot)+'</b></div><div class="tile'+(diff!=null&&diff<0?' warn':' ok')+'"><small>zu '+py+'</small><b>'+(diff==null?'–':(diff>0?'+':'')+diff+' %')+'</b></div>'+
    '<div class="tile"><small>Kunden mit Umsatz</small><b>'+top.length+'</b></div><div class="tile"><small>Ø Tage bis Zahlung</small><b>'+(avg==null?'–':avg+' Tage')+'</b></div></div>';
  h+='<div class="box"><p class="lbl" style="margin:0">'+sY+' (orange) und '+py+' (grau)</p><div class="bars2">'+cur2.map(function(v,i){return '<div><i style="height:'+Math.max(2,Math.round(Math.max(0,prev[i])/mx*90))+'px;background:var(--surface2)"></i><i style="height:'+Math.max(2,Math.round(Math.max(0,v)/mx*90))+'px"></i></div>';}).join('')+'</div>'+
    '<div class="blbl">'+'JFMAMJJASOND'.split('').map(function(c){return '<span>'+c+'</span>';}).join('')+'</div></div>';
  if(top.length){h+='<div class="box"><p class="lbl" style="margin:0">Beste Kunden '+sY+'</p>'+top.slice(0,10).map(function(k,i){var pc=tot?Math.round(byK[k]/tot*100):0;return '<div><div class="kpi"><span>'+(i+1)+'. '+esc(k)+'</span><b>'+eur(byK[k])+'</b></div><div class="prog"><i style="width:'+pc+'%"></i></div></div>';}).join('')+'</div>';}
  var ok=Object.keys(offK);
  if(ok.length)h+='<div class="box"><p class="lbl" style="margin:0">Offen nach Kunde</p>'+ok.sort(function(a,b){return offK[b]-offK[a];}).map(function(k){return '<div class="kpi"><span>'+esc(k)+'</span><b>'+eur(offK[k])+'</b></div>';}).join('')+'</div>';
  $('#main').innerHTML=h+'</div>';
}

/* ---------- Warnung Kleinunternehmer-Grenze ---------- */
function kuCheck(){
  if(!D.set.ku)return;
  var y=today().slice(0,4),ums=0;D.docs.forEach(function(d){if(isUms(d)&&yearOf(d)===y)ums+=calc(d).pay;});
  var pc=ums/2500000*100,lv=pc>=100?100:pc>=90?90:pc>=80?80:0;
  D.meta.kuWarn=D.meta.kuWarn||{};
  if(!lv||(D.meta.kuWarn[y]||0)>=lv)return;
  D.meta.kuWarn[y]=lv;
  var msg=lv>=100?'Du hast '+y+' mehr als 25.000 € Umsatz. Ab '+(+y+1)+' bist du dann voraussichtlich kein Kleinunternehmer mehr – sprich mit deinem Steuerberater.':
    'Du hast '+y+' schon '+eur(ums)+' Umsatz ('+Math.floor(pc)+' % der 25.000-€-Grenze).';
  setTimeout(function(){openSheet('<h3>Kleinunternehmer-Grenze</h3><div class="note'+(lv>=100?' bad':'')+'">'+esc(msg)+'</div><p class="hint">Bei mehr als 100.000 € im laufenden Jahr endet die Regel sofort.</p><button class="btn pri wide" data-act="close">Verstanden</button>');},300);
  if(R&&R.schedule){/* Push zusätzlich: eine Minute später, falls die App gerade im Hintergrund ist */
    window._kuPush={id:777000+lv,at:Date.now()+60000,title:'Kleinunternehmer-Grenze: '+Math.floor(pc)+' %',text:msg};
  }
}
(function(){
  var _as=window.afterStore;
  window.afterStore=function(){if(_as)_as();clearTimeout(window._kuT);window._kuT=setTimeout(kuCheck,1500);};
  if(typeof scheduleAll==='function'){var _sa=scheduleAll;window.scheduleAll=scheduleAll=async function(){
    if(!window._kuPush)return _sa();
    var R0=R,orig=R0.schedule,extra=window._kuPush;
    try{R0.schedule=function(o){o.items=(o.items||[]).concat([extra]);return orig.call(R0,o);};await _sa();}finally{R0.schedule=orig;}
  };}
})();

/* ---------- Einbindung: Start-Kacheln, Ansichten, Einstellungen ---------- */
window.extraViews=window.extraViews||{};
extraViews.zeiten=renderZeiten;extraViews.fahrten=renderFahrten;extraViews.statistik=renderStat;
(function(){var _eh=window.extraHome;window.extraHome=function(y){
  var t=timerRun(),open=D.zeiten.filter(function(z){return !z.rechnung;}),min=0;open.forEach(function(z){min+=z.min;});
  var km=0;D.fahrten.forEach(function(f){if(String(f.datum).slice(0,4)===y)km+=fahrtKm(f);});
  return '<div class="tiles tiles3"><button class="tile" data-act="go-zeiten"><small>'+(t?'⏱ läuft':'Zeiten')+'</small><b>'+(t?hm((Date.now()-t.start)/60000):hm(min))+'</b></button>'+
    '<button class="tile" data-act="go-fahrten"><small>Fahrten '+y+'</small><b>'+String(km).replace('.',',')+' km</b></button>'+
    '<button class="tile" data-act="go-statistik"><small>Statistik</small><b>📊</b></button></div>'+(_eh?_eh(y):'');};})();
(function(){var _es=window.extraSettings;window.extraSettings=function(){return sRow('set-saetze','Stundensatz und Kilometer',pf(D.set.satz)+' €/Std. · Pauschale '+pf(D.set.kmSatz)+' €/km · Kunde '+pf(D.set.kmKunde)+' €/km')+(_es?_es():'');};})();
/* Kunde: eigener Stundensatz + Entfernung */
(function(){if(typeof KF!=='undefined'&&!KF.some(function(f){return f[0]==='satz';}))KF.push(['satz','Eigener Stundensatz €','text','leer = Standard'],['km','Entfernung in km (einfach)','text','für das Fahrtenbuch']);})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var id=b.dataset.id;
  switch(b.dataset.act){
    case 'go-home':go('home');break;
    case 'go-zeiten':go('zeiten');break;case 'go-fahrten':go('fahrten');break;case 'go-statistik':go('statistik');break;
    case 'z-start':{var k=$('#zK').value,t=$('#zT').value.trim();if(!k){toast('Bitte einen Kunden wählen.');return;}D.meta.timer={kundeId:k,taetigkeit:t,start:Date.now()};D.meta.lastZK=k;D.meta.lastZT=t;store();renderZeiten();break;}
    case 'z-stop':{var tm=timerRun();if(!tm)break;var min=Math.max(1,Math.round((Date.now()-tm.start)/60000));
      D.zeiten.push({id:uid(),kundeId:tm.kundeId,taetigkeit:tm.taetigkeit,datum:iso(new Date(tm.start)),min:min,satz:satzOf(tm.kundeId)});delete D.meta.timer;store();renderZeiten();toast(hm(min)+' gespeichert.');break;}
    case 'z-cancel':delete D.meta.timer;store();renderZeiten();break;
    case 'z-add':zSheet('');break;case 'z-edit':zSheet(id);break;
    case 'z-save':{var z=id?D.zeiten.filter(function(x){return x.id===id;})[0]:{id:uid()};z.kundeId=$('#zeK').value;z.taetigkeit=$('#zeT').value.trim();z.datum=$('#zeD').value||today();z.min=Math.round(num($('#zeH').value)*60);z.satz=num($('#zeS').value);
      if(!z.min){toast('Bitte die Stunden eintragen.');return;}if(!id)D.zeiten.push(z);D.meta.lastZK=z.kundeId;store();closeSheet();renderZeiten();break;}
    case 'z-del':D.zeiten=D.zeiten.filter(function(x){return x.id!==id;});store();closeSheet();renderZeiten();break;
    case 'z-bill':zBill(b.dataset.k);break;
    case 'f-new':fSheet('');break;case 'f-edit':fSheet(id);break;case 'f-y':fY=b.dataset.y;renderFahrten();break;
    case 'f-save':{var f=id?D.fahrten.filter(function(x){return x.id===id;})[0]:{id:uid()};f.datum=$('#fD').value||today();f.km=num($('#fKm').value);f.kundeId=$('#fK').value;f.von=$('#fV').value.trim();f.nach=$('#fN').value.trim();f.zweck=$('#fZ').value.trim();f.hin=$('#fH').checked;f.berechnen=$('#fB').checked;
      if(!f.km){toast('Bitte die Kilometer eintragen.');return;}if(!id)D.fahrten.push(f);D.meta.lastVon=f.von;store();closeSheet();fY=f.datum.slice(0,4);renderFahrten();break;}
    case 'f-del':D.fahrten=D.fahrten.filter(function(x){return x.id!==id;});store();closeSheet();renderFahrten();break;
    case 's-y':sY=b.dataset.y;renderStat();break;
    case 'set-saetze':openSheet('<h3>Stundensatz und Kilometer</h3><div class="srow"><label class="fl"><span>Standard-Stundensatz €</span><input type="text" inputmode="decimal" id="stS" value="'+pf(D.set.satz)+'"></label>'+
      '<label class="fl"><span>Kilometerpauschale für dich (EÜR) €/km</span><input type="text" inputmode="decimal" id="stK" value="'+pf(D.set.kmSatz)+'"></label><small>Für Geschäftsfahrten mit dem privaten Auto üblich: 0,30 €/km.</small>'+
      '<label class="fl"><span>Anfahrt für Kunden €/km</span><input type="text" inputmode="decimal" id="stC" value="'+pf(D.set.kmKunde)+'"></label></div><button class="btn pri wide" data-act="saetze-save">'+ic('check')+'Speichern</button>');break;
    case 'saetze-save':D.set.satz=num($('#stS').value);D.set.kmSatz=num($('#stK').value);D.set.kmKunde=num($('#stC').value);store();closeSheet();toast('Gespeichert.');break;
  }
});
setTimeout(kuCheck,7000);
