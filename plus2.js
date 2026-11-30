'use strict';
/* ================= Steuer-Rücklage, feste Kosten, Termine/Kalender, verschlüsselte Sicherung ================= */
D.ausSerien=D.ausSerien||[];D.termine=D.termine||[];
D.set=Object.assign({ruecklage:30},D.set);
if(window.SYNC_COLS){['ausSerien','termine'].forEach(function(c){if(SYNC_COLS.indexOf(c)<0)SYNC_COLS.push(c);});}

/* ---------- Steuer-Rücklage ---------- */
function ruecklage(y){
  var e=euer(y),est=Math.max(0,Math.round(e.gewinn*(+D.set.ruecklage||0)/100)),ust=e.ku?0:Math.max(0,e.einU-e.vst);
  return {e:e,est:est,ust:ust,sum:est+ust};
}
function rlBox(y){
  var r=ruecklage(y);if(!r.e.n&&!r.e.aus)return '';
  return '<button class="box" data-act="rl" style="border:0;text-align:left"><div class="kpi"><span>💰 Für Steuern zurücklegen '+y+'</span><b>'+eur(r.sum)+'</b></div><small class="hint">'+(r.ust?'Einkommensteuer ca. '+eur(r.est)+' + Umsatzsteuer '+eur(r.ust):'ca. '+(+D.set.ruecklage)+' % vom Gewinn ('+eur(r.e.gewinn)+')')+' · Schätzung</small></button>';
}
function rlSheet(){
  var y=today().slice(0,4),r=ruecklage(y);
  openSheet('<h3>Steuer-Rücklage '+y+'</h3><div class="srow sum"><div><span>Gewinn bisher</span><b>'+eur(r.e.gewinn)+'</b></div><div><span>Einkommensteuer ('+(+D.set.ruecklage)+' %)</span><b>'+eur(r.est)+'</b></div>'+
    (r.e.ku?'':'<div><span>Umsatzsteuer (eingenommen – Vorsteuer)</span><b>'+eur(r.ust)+'</b></div>')+'<div class="tot"><span>Zurücklegen</span><span>'+eur(r.sum)+'</span></div></div>'+
    '<div class="srow"><label class="fl"><span>Prozent vom Gewinn</span><input type="number" inputmode="numeric" min="0" max="60" id="rlP" value="'+(+D.set.ruecklage)+'"></label>'+
    '<small>Dein Gewinn kommt zu deinem Lohn dazu und wird mit deinem persönlichen Steuersatz besteuert – bei einem normalen Vollzeitjob oft 25–35 %. Am genauesten sagt es dir dein Steuerberater.</small>'+
    '<small>Gut zu wissen: Liegen deine Nebeneinkünfte im Jahr bei höchstens 410 €, bleiben sie in der Regel steuerfrei (Härteausgleich).</small></div>'+
    '<button class="btn pri wide" data-act="rl-save">'+ic('check')+'Speichern</button>');
}

/* ---------- Feste Kosten (wiederkehrende Ausgaben) ---------- */
var FIV={m:['monatlich',1],q:['vierteljährlich',3],y:['jährlich',12]};
function runAusSerien(){
  var n=0,t=today();
  D.ausSerien.forEach(function(s){var g=0;while(s.aktiv!==false&&s.next<=t&&g++<36){
    D.ausgaben.push({id:uid(),datum:s.next,c:s.c,vst:s.vst||0,lieferant:s.lieferant,kat:s.kat,zart:s.zart||'ueberweisung',notiz:'automatisch (feste Kosten)',serie:s.id});
    s.next=addMonths(s.next,FIV[s.iv||'m'][1]);n++;}});
  if(n){store();if(view==='ausgaben'||view==='home')render();toast(n+' feste Kosten als Ausgabe eingetragen.');}
}
function fkList(){
  var h='<h3>Feste Kosten</h3><p class="hint">Werden automatisch zum Termin als Ausgabe eingetragen – z. B. Handyvertrag, Software, Versicherung.</p><div class="list">';
  if(!D.ausSerien.length)h+='<p class="hint">Noch keine.</p>';
  D.ausSerien.forEach(function(s){h+='<button class="drow" data-act="fk-edit" data-id="'+s.id+'"><div class="tx"><b>'+esc(s.lieferant)+'</b><small>'+esc(s.kat)+' · '+FIV[s.iv||'m'][0]+(s.aktiv===false?' · pausiert':' · nächste am '+dDE(s.next))+'</small></div><div class="am"><b>'+eur(s.c)+'</b></div></button>';});
  openSheet(h+'</div><button class="btn pri wide" data-act="fk-edit" data-id="">'+ic('plus')+'Feste Kosten hinzufügen</button>');
}
function fkEdit(id){
  var s=id?D.ausSerien.filter(function(x){return x.id===id;})[0]:{iv:'m',next:today(),kat:'Telefon / Internet',zart:'ueberweisung',aktiv:true};if(!s)return;
  openSheet('<h3>'+(id?'Feste Kosten bearbeiten':'Feste Kosten')+'</h3><div class="srow">'+
    '<label class="fl"><span>Bei wem / wofür</span><input type="text" id="fkL" value="'+esc(s.lieferant||'')+'" placeholder="z. B. Telekom Handyvertrag"></label>'+
    '<div class="g2"><label class="fl"><span>Betrag € (brutto)</span><input type="text" inputmode="decimal" id="fkC" value="'+(s.c?money(s.c):'')+'"></label>'+(D.set.ku?'':'<label class="fl"><span>Vorsteuer €</span><input type="text" inputmode="decimal" id="fkV" value="'+(s.vst?money(s.vst):'')+'"></label>')+'</div>'+
    '<label class="fl"><span>Kategorie</span><select id="fkK">'+KAT.map(function(k){return '<option'+(k===s.kat?' selected':'')+'>'+esc(k)+'</option>';}).join('')+'</select></label>'+
    '<div class="chips">'+Object.keys(FIV).map(function(k){return '<button class="chip" data-act="fk-iv" data-iv="'+k+'" aria-pressed="'+((s.iv||'m')===k)+'">'+FIV[k][0]+'</button>';}).join('')+'</div>'+
    '<label class="fl"><span>Nächstes Mal am</span><input type="date" id="fkN" value="'+esc(s.next)+'"></label></div>'+
    (id?'<label class="srow line" style="gap:10px"><div style="flex:1"><b>Aktiv</b></div><input type="checkbox" class="sw" id="fkA"'+(s.aktiv!==false?' checked':'')+'></label>':'')+
    '<button class="btn pri wide" data-act="fk-save" data-id="'+(id||'')+'">'+ic('check')+'Speichern</button>'+(id?'<button class="lnk" data-act="fk-del" data-id="'+id+'">Löschen</button>':''));
  window._fkIv=s.iv||'m';
}

/* ---------- Termine / Kalender ---------- */
function terminAt(t){var p=t.datum.split('-'),z=(t.zeit||'08:00').split(':');return new Date(+p[0],+p[1]-1,+p[2],+z[0],+z[1]).getTime();}
function renderKalender(){
  var now=Date.now(),list=D.termine.slice().sort(function(a,b){return terminAt(a)-terminAt(b);});
  var future=list.filter(function(t){return terminAt(t)>=now-12*3600e3;}),past=list.filter(function(t){return terminAt(t)<now-12*3600e3;}).reverse().slice(0,10);
  var h='<div class="view"><div class="topbar"><button class="ib" data-act="go-home" aria-label="Zurück">'+ic('back')+'</button><h2>Termine</h2></div><button class="btn pri wide" data-act="tm-edit" data-id="">'+ic('plus')+'Neuer Termin</button><div class="list">';
  if(!future.length)h+='<div class="empty">'+ic('bell')+'<div>Keine anstehenden Termine.</div></div>';
  var lastD='';
  future.forEach(function(t){if(t.datum!==lastD){lastD=t.datum;var dt=new Date(terminAt(t));h+='<p class="lbl" style="margin:8px 0 -2px">'+(t.datum===today()?'Heute':t.datum===addDays(today(),1)?'Morgen':dt.toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'}))+'</p>';}
    h+=tmRow(t);});
  if(past.length)h+='<p class="lbl" style="margin:14px 0 -2px">Vergangen</p>'+past.map(tmRow).join('');
  $('#main').innerHTML=h+'</div></div>';
}
function tmRow(t){return '<button class="drow" data-act="tm-edit" data-id="'+t.id+'"><div class="tx"><b>'+esc(t.titel||'Termin')+'</b><small>'+esc((t.zeit||'')+(t.dauer?' · '+String(t.dauer).replace('.',',')+' Std.':'')+(t.kundeId?' · '+kName(getK(t.kundeId)):''))+'</small></div>'+(t.erledigt?'<span class="st good">erledigt</span>':'')+'</button>';}
function tmEdit(id,pre){
  var t=id?D.termine.filter(function(x){return x.id===id;})[0]:Object.assign({datum:addDays(today(),1),zeit:'08:00',dauer:2,erinnerung:60},pre||{});if(!t)return;
  openSheet('<h3>'+(id?'Termin':'Neuer Termin')+'</h3><div class="srow">'+
    '<label class="fl"><span>Was</span><input type="text" id="tmT" value="'+esc(t.titel||'')+'" placeholder="z. B. Hecke schneiden"></label>'+
    '<label class="fl"><span>Kunde</span><select id="tmK">'+kOpts(t.kundeId)+'</select></label>'+
    '<div class="g3"><label class="fl"><span>Datum</span><input type="date" id="tmD" value="'+esc(t.datum)+'"></label><label class="fl"><span>Uhrzeit</span><input type="time" id="tmZ" value="'+esc(t.zeit||'')+'"></label><label class="fl"><span>Dauer Std.</span><input type="text" inputmode="decimal" id="tmL" value="'+String(t.dauer||'').replace('.',',')+'"></label></div>'+
    '<label class="fl"><span>Erinnerung</span><select id="tmE">'+[[0,'keine'],[30,'30 Min. vorher'],[60,'1 Std. vorher'],[1440,'1 Tag vorher']].map(function(o){return '<option value="'+o[0]+'"'+(+t.erinnerung===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select></label>'+
    '<label class="fl"><span>Notiz</span><input type="text" id="tmN" value="'+esc(t.notiz||'')+'"></label></div>'+
    (id?'<label class="srow line" style="gap:10px"><div style="flex:1"><b>Erledigt</b></div><input type="checkbox" class="sw" id="tmX"'+(t.erledigt?' checked':'')+'></label>':'')+
    '<button class="btn pri wide" data-act="tm-save" data-id="'+(id||'')+'">'+ic('check')+'Speichern</button>'+
    '<div class="g2"><button class="btn sm" data-act="tm-cal" data-id="'+(id||'')+'">📅 In Handy-Kalender</button>'+(id&&t.kundeId?'<button class="btn sm" data-act="tm-zeit" data-id="'+id+'">⏱ Zeit starten</button>':'<span></span>')+'</div>'+
    (id?'<button class="lnk" data-act="tm-del" data-id="'+id+'">Termin löschen</button>':''));
  window._tmPre=pre||null;
}
function tmRead(t){t.titel=$('#tmT').value.trim();t.kundeId=$('#tmK').value;t.datum=$('#tmD').value||today();t.zeit=$('#tmZ').value;t.dauer=num($('#tmL').value);t.erinnerung=+$('#tmE').value;t.notiz=$('#tmN').value.trim();if($('#tmX'))t.erledigt=$('#tmX').checked;if(window._tmPre&&window._tmPre.docId)t.docId=window._tmPre.docId;return t;}
function icsOf(t){
  var k=getK(t.kundeId)||{},st=new Date(terminAt(t)),en=new Date(terminAt(t)+(t.dauer||1)*3600e3);
  function f(d){return d.getFullYear()+pad(d.getMonth()+1,2)+pad(d.getDate(),2)+'T'+pad(d.getHours(),2)+pad(d.getMinutes(),2)+'00';}
  function ex(s){return String(s||'').replace(/[\\;,]/g,'\\$&').replace(/\n/g,'\\n');}
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Fox Rechnung//DE','BEGIN:VEVENT','UID:'+t.id+'@foxrechnung','DTSTAMP:'+f(new Date()),'DTSTART:'+f(st),'DTEND:'+f(en),
    'SUMMARY:'+ex((t.titel||'Termin')+(k.id?' – '+kName(k):'')),'LOCATION:'+ex([k.str,[k.plz,k.ort].join(' ').trim()].filter(Boolean).join(', ')),'DESCRIPTION:'+ex(t.notiz||''),
    t.erinnerung?'BEGIN:VALARM\r\nTRIGGER:-PT'+t.erinnerung+'M\r\nACTION:DISPLAY\r\nDESCRIPTION:Erinnerung\r\nEND:VALARM':'','END:VEVENT','END:VCALENDAR'].filter(Boolean).join('\r\n');
}
async function tmToCal(t){
  var k=getK(t.kundeId)||{};
  try{
    if(R&&R.addEvent){await R.addEvent({title:(t.titel||'Termin')+(k.id?' – '+kName(k):''),location:[k.str,[k.plz,k.ort].join(' ').trim()].filter(Boolean).join(', '),description:t.notiz||'',begin:terminAt(t),end:terminAt(t)+(t.dauer||1)*3600e3});}
    else if(R&&R.open){await R.open({data:b64utf8(icsOf(t)),name:safe(t.titel||'Termin')+'.ics',mime:'text/calendar'});}
    else webDownload(b64utf8(icsOf(t)),'Termin.ics','text/calendar');
  }catch(e){toast(errText(e).slice(0,140));}
}

/* ---------- Verschlüsselte Sicherung (AES-GCM, Passwort) ---------- */
async function deriveKey(pw,salt){
  var base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt,iterations:200000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
function u8b64(u){var s='';for(var i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s);}
function b64u8(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}
async function encryptData(obj,pw){
  var salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await deriveKey(pw,salt);
  var ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,new TextEncoder().encode(JSON.stringify(obj))));
  return {fox:'enc',v:1,app:'Fox Rechnung',salt:u8b64(salt),iv:u8b64(iv),data:u8b64(ct)};
}
async function decryptData(j,pw){
  var key=await deriveKey(pw,b64u8(j.salt));
  var pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64u8(j.iv)},key,b64u8(j.data));
  return JSON.parse(new TextDecoder().decode(pt));
}
function encSheet(share){
  openSheet('<h3>Sicherung mit Passwort</h3><div class="srow"><small style="color:var(--fg)">Ohne das Passwort kann niemand die Datei öffnen – auch du nicht. Schreib es dir gut auf!</small>'+
    '<label class="fl"><span>Passwort</span><input type="password" id="encP" autocomplete="new-password"></label><label class="fl"><span>Passwort wiederholen</span><input type="password" id="encP2" autocomplete="new-password"></label></div>'+
    '<button class="btn pri wide" data-act="enc-go" data-share="'+(share?1:0)+'">'+ic('check')+(share?'Verschlüsseln und senden':'Verschlüsseln und speichern')+'</button>');
}
async function encGo(share){
  var p1=$('#encP').value,p2=$('#encP2').value;
  if(p1.length<6){toast('Bitte mindestens 6 Zeichen.');return;}if(p1!==p2){toast('Die Passwörter sind nicht gleich.');return;}
  try{store();var enc=await encryptData(D,p1),b=b64utf8(JSON.stringify(enc)),nm='Fox-Rechnung-Sicherung '+today()+' verschlüsselt.json';closeSheet();
    if(!R)webDownload(b,nm,'application/json');
    else if(share)await R.share({data:b,name:nm,mime:'application/json',subject:nm,text:'',email:'',title:'Senden mit'});
    else{var r=await R.saveFile({data:b,name:nm,mime:'application/json',folder:'Sicherung'});toast('Gespeichert: '+(r.path||nm),5000);}
  }catch(e){toast('Verschlüsseln fehlgeschlagen: '+errText(e).slice(0,120),6000);}
}
window.decryptBackup=function(j){
  window._encJ=j;
  openSheet('<h3>Verschlüsselte Sicherung</h3><div class="srow"><label class="fl"><span>Passwort</span><input type="password" id="decP"></label></div><button class="btn pri wide" data-act="dec-go">Entschlüsseln</button><button class="btn wide" data-act="close">Abbrechen</button>');
};
async function decGo(){
  try{var obj=await decryptData(window._encJ,$('#decP').value);if(!obj||!Array.isArray(obj.docs))throw new Error('x');
    window._imp=obj;window._encJ=null;
    openSheet('<h3>Sicherung laden?</h3><div class="srow"><b>'+obj.docs.length+' Belege · '+(obj.kunden||[]).length+' Kunden</b><small>Alles, was jetzt in der App ist, wird dadurch ersetzt.</small></div><button class="btn pri wide" data-act="imp-go">Ja, ersetzen</button><button class="btn wide" data-act="close">Abbrechen</button>');
  }catch(e){toast('Falsches Passwort oder beschädigte Datei.',5000);}
}

/* ---------- Einbindung ---------- */
extraViews.kalender=renderKalender;
(function(){var _eh=window.extraHome;window.extraHome=function(y){
  var now=Date.now(),next=D.termine.filter(function(t){return !t.erledigt&&terminAt(t)>=now-3600e3;}).sort(function(a,b){return terminAt(a)-terminAt(b);}).slice(0,2);
  var h='<button class="box" data-act="go-kalender" style="border:0;text-align:left"><div class="kpi"><span>📅 Termine</span><small class="hint">'+(next.length?'':'keine anstehenden')+'</small></div>'+
    next.map(function(t){return '<div class="kpi"><span>'+esc(t.titel||'Termin')+(t.kundeId?' · '+esc(kName(getK(t.kundeId))):'')+'</span><small class="hint">'+(t.datum===today()?'heute':dDE(t.datum))+' '+(t.zeit||'')+'</small></div>';}).join('')+'</button>';
  return h+rlBox(y)+(_eh?_eh(y):'');};})();
(function(){var _es=window.extraSettings;window.extraSettings=function(){return sRow('rl','Steuer-Rücklage',(+D.set.ruecklage)+' % vom Gewinn')+sRow('fk-list','Feste Kosten',D.ausSerien.length?D.ausSerien.length+' eingetragen':'Handyvertrag, Abos … automatisch als Ausgabe')+(_es?_es():'');};})();
(function(){var _ea=window.extraActs;window.extraActs=function(d){var h=_ea?_ea(d):'';if(isOff(d.typ)&&d.status!=='entwurf')h='<button class="btn" data-act="tm-doc">📅 Termin</button>'+h;return h;};})();
(function(){var orig=window.renderAusgaben;window.renderAusgaben=renderAusgaben=function(){orig();var b=$('[data-act=aus-new]');if(b)b.insertAdjacentHTML('afterend','<button class="btn sm" data-act="fk-list" style="align-self:flex-start">'+ic('undo')+'Feste Kosten ('+D.ausSerien.length+')</button>');};extraViews.ausgaben=renderAusgaben;})();
(function(){var _sh=window.euerSheet;if(!_sh)return;window.euerSheet=euerSheet=function(){_sh();var r=ruecklage(ausY);var el=$('#sheet .srow.sum');if(el)el.insertAdjacentHTML('afterend','<div class="note">💰 Für Steuern zurücklegen: <b>'+eur(r.sum)+'</b> (Schätzung, '+(+D.set.ruecklage)+' % vom Gewinn'+(r.ust?' + Umsatzsteuer':'')+')</div>');};})();
(function(){var orig=window.dataSheet;window.dataSheet=dataSheet=function(){orig();var b=$('[data-act=bak-load]');if(b)b.insertAdjacentHTML('beforebegin','<div class="g2"><button class="btn sm" data-act="enc-save">🔒 Mit Passwort speichern</button><button class="btn sm" data-act="enc-share">🔒 Mit Passwort senden</button></div>');};})();
/* Erinnerungen an Termine zusätzlich planen */
(function(){if(typeof scheduleAll!=='function')return;var _sa=scheduleAll;window.scheduleAll=scheduleAll=async function(){
  if(!R||!R.schedule)return _sa();
  var now=Date.now(),extra=[];D.termine.forEach(function(t){if(t.erledigt||!t.erinnerung)return;var at=terminAt(t)-t.erinnerung*60000;if(at>now)extra.push({id:Math.abs(hashId('t'+t.id+at))%2000000000,at:at,title:'Termin: '+(t.titel||'')+(t.zeit?' um '+t.zeit:''),text:kName(getK(t.kundeId))||'Fox Rechnung'});});
  if(!extra.length)return _sa();
  var R0=R,orig=R0.schedule;try{R0.schedule=function(o){o.items=(o.items||[]).concat(extra).slice(0,60);return orig.call(R0,o);};await _sa();}finally{R0.schedule=orig;}
};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var id=b.dataset.id,d=cur?getDoc(cur):null;
  switch(b.dataset.act){
    case 'rl':rlSheet();break;
    case 'rl-save':D.set.ruecklage=Math.max(0,Math.min(60,+$('#rlP').value||0));store();closeSheet();render();break;
    case 'fk-list':fkList();break;case 'fk-edit':fkEdit(id);break;
    case 'fk-iv':window._fkIv=b.dataset.iv;$$('[data-act=fk-iv]').forEach(function(x){x.setAttribute('aria-pressed',x===b);});break;
    case 'fk-save':{var s=id?D.ausSerien.filter(function(x){return x.id===id;})[0]:{id:uid(),aktiv:true};s.lieferant=$('#fkL').value.trim();s.c=cents(num($('#fkC').value));s.vst=$('#fkV')?cents(num($('#fkV').value)):0;s.kat=$('#fkK').value;s.iv=window._fkIv||'m';s.next=$('#fkN').value||today();if($('#fkA'))s.aktiv=$('#fkA').checked;
      if(!s.lieferant||!s.c){toast('Bitte Name und Betrag eintragen.');return;}if(!id)D.ausSerien.push(s);store();runAusSerien();fkList();break;}
    case 'fk-del':D.ausSerien=D.ausSerien.filter(function(x){return x.id!==id;});store();fkList();break;
    case 'go-kalender':go('kalender');break;
    case 'tm-edit':tmEdit(id);break;
    case 'tm-doc':if(d)tmEdit('',{titel:(d.pos[0]||{}).t||docName(d),kundeId:d.kundeId,docId:d.id,notiz:docName(d)+' '+d.nr});break;
    case 'tm-save':{var t=id?D.termine.filter(function(x){return x.id===id;})[0]:{id:uid()};tmRead(t);if(!id)D.termine.push(t);store();closeSheet();if(view==='kalender'||view==='home')render();toast('Termin gespeichert'+(t.erinnerung?' – die App erinnert dich.':'.'));break;}
    case 'tm-cal':{var t2=id?D.termine.filter(function(x){return x.id===id;})[0]:tmRead({id:uid()});if(t2)tmToCal(t2);break;}
    case 'tm-zeit':{var t3=D.termine.filter(function(x){return x.id===id;})[0];if(t3&&t3.kundeId){D.meta.timer={kundeId:t3.kundeId,taetigkeit:t3.titel||'',start:Date.now()};store();closeSheet();go('zeiten');}break;}
    case 'tm-del':D.termine=D.termine.filter(function(x){return x.id!==id;});store();closeSheet();render();break;
    case 'enc-save':encSheet(false);break;case 'enc-share':encSheet(true);break;
    case 'enc-go':encGo(b.dataset.share==='1');break;
    case 'dec-go':decGo();break;
  }
});
setTimeout(runAusSerien,2000);
