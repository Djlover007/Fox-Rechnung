'use strict';
/* ================= Fox Rechnung: Sicherung, App-Sperre, Mahnstufen, Erinnerungen, Serienrechnungen ================= */
D.meta=D.meta||{};D.serien=D.serien||[];
D.set=Object.assign({autoBak:true,lock:false,mahnFrist:7,mahnFee1:0,mahnFee2:5,notify:true},D.set);

/* ---------- Hilfen ---------- */
function addMonths(s,n){
  var p=String(s||today()).split('-'),y=+p[0],m=+p[1]-1+n,dd=+p[2];
  y+=Math.floor(m/12);m=((m%12)+12)%12;
  var last=new Date(y,m+1,0).getDate();
  return y+'-'+pad(m+1,2)+'-'+pad(Math.min(dd,last),2);
}
var IV={m:['monatlich',1],q:['vierteljährlich',3],h:['halbjährlich',6],y:['jährlich',12]};

/* ---------- 1. Automatische Sicherung ---------- */
async function autoBackup(force){
  if(!R||(!D.set.autoBak&&!force))return;
  var pw=window.bakPw?await bakPw():'';
  /* Ohne Passwort wird nichts mehr lesbar abgelegt (schutz.js fragt danach) */
  if(!D.docs.length&&!D.kunden.length)return;
  var last=D.meta.lastBak||0;
  if(!force&&Date.now()-last<7*864e5)return;
  if(!pw){if(force&&window.bakPwSheet)bakPwSheet();return;}
  try{
    var r=await R.saveFile({data:b64utf8(JSON.stringify(await encryptData(D,pw))),name:'Fox-Rechnung-Sicherung '+today()+' verschlüsselt.json',mime:'application/json',folder:'Sicherung'});
    D.meta.lastBak=Date.now();D.meta.lastBakPath=r.path||'';store();
    if(force)toast('Sicherung gespeichert: '+(r.path||''),5000);
    return true;
  }catch(e){if(force)toast('Sicherung fehlgeschlagen: '+errText(e).slice(0,120),6000);}
}
function backupNudge(){
  if(!D.docs.filter(function(d){return d.status!=='entwurf';}).length||D.meta.noNudge)return;
  var last=D.meta.lastShare||D.meta.firstUse||0;
  if(!D.meta.firstUse){D.meta.firstUse=Date.now();store();return;}
  if(Date.now()-last<30*864e5)return;
  D.meta.lastShare=Date.now();store();
  openSheet('<h3>Sicherung außerhalb vom Handy?</h3><div class="srow"><small style="color:var(--fg)">Die App speichert jede Woche eine Sicherung im Download-Ordner. Geht das Handy verloren, ist die aber mit weg. Schick dir einmal im Monat eine Sicherung z. B. nach Google Drive oder per Mail.</small></div>'+
    '<button class="btn pri wide" data-act="enc-share">'+ic('share')+'Jetzt sichern</button><button class="btn wide" data-act="close">Später</button><button class="lnk" style="color:var(--muted)" data-act="nonudge">Nicht mehr fragen</button>');
}

/* ---------- 2. App-Sperre ---------- */
var hiddenAt=0,locked=false;
function lockScreen(){
  if(locked)return;locked=true;
  var el=document.createElement('div');el.id='lockScr';
  el.innerHTML='<div class="sp-logo"><svg viewBox="0 0 112 108"><use href="#fox"/></svg></div><b>Fox Rechnung</b><small>Gesperrt</small><button class="btn pri" data-act="unlock">Entsperren</button>';
  document.body.appendChild(el);
  setTimeout(unlock,250);
}
var authBusy=false;
async function unlock(){
  if(authBusy)return;authBusy=true;
  try{var r=await R.auth({title:'Fox Rechnung entsperren'});
    if(r&&r.ok){locked=false;var el=$('#lockScr');if(el)el.remove();}
    else if(r&&r.unavailable){locked=false;var el2=$('#lockScr');if(el2)el2.remove();D.set.lock=false;store();toast('Auf dem Handy ist keine Displaysperre eingerichtet – App-Sperre ausgeschaltet.',6000);}
  }catch(e){toast(errText(e).slice(0,120));}
  authBusy=false;
}
window.foxPause=function(){hiddenAt=Date.now();};
window.foxResume=function(){
  if(D.set.lock&&R&&R.auth&&hiddenAt&&Date.now()-hiddenAt>60000)lockScreen();
  hiddenAt=0;
  runSerien(true);
};
document.addEventListener('visibilitychange',function(){if(document.hidden)window.foxPause();else window.foxResume();});
async function toggleLock(on){
  if(!R||!R.auth){toast('Die App-Sperre gibt es nur in der Android-App.');return false;}
  try{var r=await R.auth({title:on?'App-Sperre einschalten':'App-Sperre ausschalten'});
    if(r&&r.unavailable){toast('Richte zuerst eine Displaysperre (PIN, Muster oder Fingerabdruck) in den Handy-Einstellungen ein.',6000);return false;}
    if(!r||!r.ok)return false;
    D.set.lock=on;store();toast(on?'App-Sperre ist an.':'App-Sperre ist aus.');return true;
  }catch(e){toast(errText(e).slice(0,120));return false;}
}

/* ---------- 3. Mahnstufen ---------- */
var MSTEPS=['erinnerung','mahnung1','mahnung2'];
function nextStep(d){var done=(d.mahn||[]).map(function(m){return m.s;});for(var i=0;i<MSTEPS.length;i++)if(done.indexOf(MSTEPS[i])<0)return MSTEPS[i];return 'mahnung2';}
var remD=null,remMode='erinnerung';
window.remindSheet=function(d){
  remD=d;remMode=nextStep(d);renderRemind();
};
function renderRemind(){
  var d=remD,done=(d.mahn||[]);
  var h='<h3>Mahnen</h3><div class="chips">'+MSTEPS.map(function(s){return '<button class="chip" data-act="remstep" data-s="'+s+'" aria-pressed="'+(remMode===s)+'">'+MT[s]+'</button>';}).join('')+'</div>';
  var fee=mahnFee(remMode);
  h+='<div class="srow"><b>'+MT[remMode]+' · '+eur(calc(d).pay+fee)+'</b><small>'+(remMode==='erinnerung'?'Freundlich, ohne Gebühr.':remMode==='mahnung1'?'Bestimmter Ton'+(fee?', mit '+eur(fee)+' Mahngebühr':'')+'.':'Letzte Mahnung mit Hinweis auf weitere Schritte'+(fee?', '+eur(fee)+' Mahngebühr':'')+'.')+' Neue Frist: '+(+D.set.mahnFrist||7)+' Tage.</small>'+
    (done.length?'<small>Bisher: '+done.map(function(m){return MT[m.s]+' am '+dDE(m.datum);}).join(', ')+'</small>':'')+'</div>';
  h+='<div class="acts"><button class="btn" data-act="remx-pdf">'+ic('eye')+'Ansehen</button><button class="btn" data-act="remx-mail">'+ic('mail')+'Per E-Mail</button><button class="btn" data-act="remx-share">'+ic('share')+'Teilen</button><button class="btn" data-act="remx-save">'+ic('down')+'Speichern</button></div>'+
    '<p class="hint">Mahngebühr und Frist änderst du unter Einstellungen › Mahnungen.</p>';
  openSheet(h);
}
function markMahn(d,mode){d.mahn=d.mahn||[];if(!d.mahn.some(function(m){return m.s===mode&&m.datum===today();}))d.mahn.push({s:mode,datum:today()});if(mode==='erinnerung')d.erinnert=today();store();}
function mahnSheet(){
  openSheet('<h3>Mahnungen</h3><div class="srow"><label class="fl"><span>Neue Zahlungsfrist (Tage)</span><input type="number" inputmode="numeric" min="1" id="mFr" value="'+(+D.set.mahnFrist||7)+'"></label>'+
    '<div class="g2"><label class="fl"><span>Gebühr 1. Mahnung €</span><input type="text" inputmode="decimal" id="mF1" value="'+pf(D.set.mahnFee1||0)+'"></label><label class="fl"><span>Gebühr 2. Mahnung €</span><input type="text" inputmode="decimal" id="mF2" value="'+pf(D.set.mahnFee2||0)+'"></label></div>'+
    '<small>Üblich sind 2,50 € bis 5 € für die Kosten der Mahnung. Die Zahlungserinnerung ist immer kostenlos.</small></div>'+
    '<div class="srow line"><div><b>Benachrichtigung bei Überfälligkeit</b><br><small>Am Tag nach dem Fälligkeitsdatum und eine Woche später</small></div><input type="checkbox" class="sw" id="swNotify"'+(D.set.notify?' checked':'')+'></div>'+
    '<button class="btn pri wide" data-act="mahn-save">'+ic('check')+'Speichern</button>');
}

/* ---------- Benachrichtigungen planen ---------- */
var schedT=null;
window.afterStore=function(){clearTimeout(schedT);schedT=setTimeout(scheduleAll,2500);};
function hashId(s){var h=7;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return Math.abs(h)%2000000000;}
function atTime(iso,hh){var p=iso.split('-');return new Date(+p[0],+p[1]-1,+p[2],hh,0,0).getTime();}
async function scheduleAll(){
  if(!R||!R.schedule)return;
  var items=[],now=Date.now();
  if(D.set.notify)D.docs.forEach(function(d){
    if(d.typ!=='RE'||d.status!=='offen'||d.alt)return;
    var k=kName(kOf(d)),amt=eur(calc(d).pay);
    [[1,'ist seit heute überfällig'],[8,'ist seit einer Woche überfällig']].forEach(function(x){
      var t=atTime(addDays(due(d),x[0]),9);
      if(t>now)items.push({id:hashId(d.id+x[0]),at:t,title:'Rechnung '+d.nr+' '+x[1],text:k+' · '+amt+' – tippe zum Mahnen'});
    });
  });
  D.serien.forEach(function(s){if(!s.aktiv)return;var t=atTime(s.next,8);if(t>now)items.push({id:hashId('s'+s.id+s.next),at:t,title:'Serienrechnung bereit',text:kName(getK(s.kundeId))+' – Entwurf liegt in Fox Rechnung'});});
  items.sort(function(a,b){return a.at-b.at;});
  try{await R.schedule({items:items.slice(0,40)});}catch(e){}
}
async function askNotify(){
  if(!R||!R.notifPermission)return;
  try{await R.notifPermission();}catch(e){}
}

/* ---------- 4. Serienrechnungen ---------- */
var serD=null;
function serieSheet(d,sid){
  var s=sid?D.serien.filter(function(x){return x.id===sid;})[0]:{iv:'m',next:addMonths(d.datum,1),aktiv:true,zr:true};
  serD={d:d,s:s,sid:sid};
  openSheet('<h3>'+(sid?'Serie bearbeiten':'Rechnung wiederholen')+'</h3>'+(sid?'':'<p class="hint">Die App legt automatisch zum Termin einen Entwurf mit denselben Positionen an. Du prüfst ihn und stellst ihn fertig.</p>')+
    '<div class="srow"><b>Wie oft?</b><div class="chips">'+Object.keys(IV).map(function(k){return '<button class="chip" data-act="seriv" data-iv="'+k+'" aria-pressed="'+(s.iv===k)+'">'+IV[k][0]+'</button>';}).join('')+'</div>'+
    '<label class="fl"><span>Nächste Rechnung am</span><input type="date" id="serNext" value="'+esc(s.next)+'"></label></div>'+
    '<div class="srow line"><div><b>Leistungszeitraum eintragen</b><br><small>z. B. 01.01. – 31.01. bei monatlich</small></div><input type="checkbox" class="sw" id="serZr"'+(s.zr?' checked':'')+'></div>'+
    (sid?'<div class="srow line"><div><b>Aktiv</b><br><small>Aus = pausiert</small></div><input type="checkbox" class="sw" id="serAkt"'+(s.aktiv?' checked':'')+'></div>':'')+
    '<button class="btn pri wide" data-act="ser-save">'+ic('check')+'Speichern</button>'+(sid?'<button class="lnk" data-act="ser-del" data-id="'+sid+'">Serie löschen</button>':''));
}
function serieSave(){
  var s=serD.s;s.next=$('#serNext').value||s.next;s.zr=$('#serZr').checked;if($('#serAkt'))s.aktiv=$('#serAkt').checked;
  if(!serD.sid){var d=serD.d;s.id=uid();s.kundeId=d.kundeId;s.betreff=d.betreff||'';s.intro=d.intro;s.outro=d.outro;s.ziel=d.ziel;
    s.pos=d.pos.map(function(p){return {t:p.t,d:p.d,m:p.m,e:p.e,p:Math.abs(+p.p||0),u:p.u};});s.von=d.nr;D.serien.push(s);}
  store();closeSheet();render();toast('Serie gespeichert: '+IV[s.iv][0]+', nächste am '+dDE(s.next));
  runSerien(false);
}
function runSerien(quiet){
  var made=[],t=today();
  D.serien.forEach(function(s){
    var guard=0;
    while(s.aktiv&&s.next<=t&&guard++<24){
      var bis=s.zr?addDays(addMonths(s.next,IV[s.iv][1]),-1):'';
      var d={id:uid(),typ:'RE',status:'entwurf',kundeId:s.kundeId,datum:s.next,leistung:s.next,leistungBis:bis,ziel:+(s.ziel!=null?s.ziel:D.set.ziel),gueltig:+D.set.gueltig,
        betreff:s.betreff||'',intro:s.intro||'',outro:s.outro||'',pos:JSON.parse(JSON.stringify(s.pos)),created:Date.now(),serie:s.id};
      D.docs.unshift(d);made.push(d);
      s.next=addMonths(s.next,IV[s.iv][1]);
    }
  });
  if(!made.length)return;
  store();
  if(view==='docs'||view==='home')render();
  if(!$('#sheet').classList.contains('open'))openSheet('<h3>'+made.length+' Serienrechnung'+(made.length===1?'':'en')+' vorbereitet</h3><div class="srow"><small style="color:var(--fg)">Die Entwürfe liegen unter Belege › Entwürfe. Kurz prüfen und fertigstellen.</small></div><button class="btn pri wide" data-act="ser-show">Ansehen</button><button class="btn wide" data-act="close">Später</button>');
}
function serListSheet(){
  var h='<h3>Serienrechnungen</h3>';
  if(!D.serien.length)h+='<p class="hint">Noch keine. Öffne eine fertige Rechnung und tippe auf „Wiederholen“.</p>';
  D.serien.forEach(function(s){var c=0;s.pos.forEach(function(p){c+=lineC(p);});
    h+='<button class="srow" style="border:0;text-align:left" data-act="ser-edit" data-id="'+s.id+'"><b>'+esc(kName(getK(s.kundeId))||'?')+' · '+eur(c)+'</b><small>'+IV[s.iv][0]+(s.aktiv?' · nächste am '+dDE(s.next):' · pausiert')+'</small></button>';});
  openSheet(h);
}

/* ---------- Einbindung in Einstellungen und Beleg-Ansicht ---------- */
window.extraSettings=function(){
  var nS=D.serien.filter(function(s){return s.aktiv;}).length;
  return sRow('set-mahn','Mahnungen und Benachrichtigungen','Frist '+(+D.set.mahnFrist||7)+' Tage · Gebühr '+eur(cents(D.set.mahnFee1||0))+' / '+eur(cents(D.set.mahnFee2||0))+(D.set.notify?' · Push an':''))+
    sRow('set-serien','Serienrechnungen',nS?nS+' aktiv':'Keine')+
    (isNative()?'<div class="srow line"><div><b>App-Sperre</b><br><small>Fingerabdruck oder Displaysperre beim Öffnen</small></div><input type="checkbox" class="sw" id="swLock"'+(D.set.lock?' checked':'')+'></div>'+
    '<div class="srow line"><div><b>Wöchentliche Sicherung</b><br><small>'+(D.meta.lastBak?'Zuletzt '+dDE(iso(new Date(D.meta.lastBak)))+' · ':'')+'Verschlüsselt unter Download › Fox Rechnung › Sicherung</small></div><input type="checkbox" class="sw" id="swBak"'+(D.set.autoBak?' checked':'')+'></div>':'');
};
window.extraActs=function(d){
  if(d.typ==='RE'&&!d.alt&&d.status!=='storniert')return '<button class="btn" data-act="serie">'+ic('undo')+'Wiederholen</button>';
  return '';
};
window.extraShow=function(d){
  var h='';
  if(d.mahn&&d.mahn.length)h+='<div class="box"><p class="lbl" style="margin:0">Mahnverlauf</p>'+d.mahn.map(function(m){return '<div class="kpi"><span>'+MT[m.s]+'</span><small class="hint">'+dDE(m.datum)+'</small></div>';}).join('')+'</div>';
  var s=D.serien.filter(function(x){return x.von===d.nr;})[0];
  if(s)h+='<div class="note">Wird '+IV[s.iv][0]+' wiederholt'+(s.aktiv?', nächste am '+dDE(s.next):' (pausiert)')+'. <a href="#" data-act="ser-edit" data-id="'+s.id+'">Ändern</a></div>';
  return h;
};
document.addEventListener('change',async function(e){
  var t=e.target;
  if(t.id==='swLock'){var ok=await toggleLock(t.checked);if(!ok)t.checked=D.set.lock;}
  if(t.id==='swBak'){D.set.autoBak=t.checked;store();if(t.checked)autoBackup(true);}
});
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  var d=cur?getDoc(cur):null;
  switch(b.dataset.act){
    case 'unlock':unlock();break;
    case 'nonudge':D.meta.noNudge=true;store();closeSheet();break;
    case 'remstep':remMode=b.dataset.s;renderRemind();break;
    case 'remx-pdf':if(remD){closeSheet();openPdf(remD,remMode);}break;
    case 'remx-mail':if(remD){markMahn(remD,remMode);sharePdf(remD,true,remMode);render();}break;
    case 'remx-share':if(remD){markMahn(remD,remMode);sharePdf(remD,false,remMode);render();}break;
    case 'remx-save':if(remD){markMahn(remD,remMode);savePdf(remD,false,remMode);render();}break;
    case 'set-mahn':mahnSheet();break;
    case 'mahn-save':D.set.mahnFrist=Math.max(1,parseInt($('#mFr').value,10)||7);D.set.mahnFee1=num($('#mF1').value);D.set.mahnFee2=num($('#mF2').value);D.set.notify=$('#swNotify').checked;store();closeSheet();toast('Gespeichert.');if(D.set.notify)askNotify();break;
    case 'set-serien':serListSheet();break;
    case 'serie':if(d)serieSheet(d);break;
    case 'seriv':if(serD){serD.s.iv=b.dataset.iv;$$('[data-act=seriv]').forEach(function(x){x.setAttribute('aria-pressed',x===b);});if(!serD.sid&&serD.d)$('#serNext').value=addMonths(serD.d.datum,IV[serD.s.iv][1]);}break;
    case 'ser-save':if(serD)serieSave();break;
    case 'ser-edit':e.preventDefault();serieSheet(null,b.dataset.id);break;
    case 'ser-del':D.serien=D.serien.filter(function(x){return x.id!==b.dataset.id;});store();closeSheet();render();toast('Serie gelöscht.');break;
    case 'ser-show':closeSheet();docFilter='entwurf';go('docs');break;
    case 'bak-now':autoBackup(true);break;
  }
});

/* ---------- Start ---------- */
(function(){
  if(D.set.lock&&R&&R.auth)lockScreen();
  setTimeout(function(){runSerien(false);},1500);
  setTimeout(function(){autoBackup(false);},4000);
  setTimeout(function(){if(!$('#sheet').classList.contains('open')&&!locked)backupNudge();},6000);
  setTimeout(function(){scheduleAll();if(D.set.notify&&D.docs.some(function(d){return d.status==='offen';}))askNotify();},5000);
})();
