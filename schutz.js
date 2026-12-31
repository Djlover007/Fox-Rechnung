'use strict';
/* ================= Schutz: Sicherungs-Passwort, Sperre am PC, Lizenz =================
   Lizenz: FOX_PUB ist der öffentliche Code aus „Fox Lizenz“. Ist er leer, ist die Abfrage aus. */
var FOX_PUB='FOXPAkwAxcOHGduYhIfpRkC88DR-xl2gCBl4zrsb3Kb2oVU8',FOX_APP='rechnung';

/* ---------- 1. Passwort für die automatische Sicherung ---------- */
async function bakPw(){try{var r=R&&R.bakPwGet?await R.bakPwGet():null;return r&&r.pw||'';}catch(e){return '';}}
function bakPwSheet(){
  openSheet('<h3>Passwort für die Sicherung</h3><div class="srow"><small style="color:var(--fg)">Die wöchentliche Sicherung wird ab jetzt verschlüsselt. Dafür brauchst du einmal ein Passwort. Die App merkt es sich verschlüsselt auf diesem Gerät.</small>'+
    '<small><b>Schreib es dir auf!</b> Nach einem Handywechsel oder wenn die App gelöscht wurde, lässt sich die Sicherung nur damit öffnen.</small>'+
    '<label class="fl"><span>Passwort (mindestens 8 Zeichen)</span><input type="password" id="bkP" autocomplete="new-password"></label><label class="fl"><span>Passwort wiederholen</span><input type="password" id="bkP2" autocomplete="new-password"></label></div>'+
    '<button class="btn pri wide" data-act="bkpw-go">'+ic('check')+'Speichern und jetzt sichern</button><button class="btn wide" data-act="close">Später</button>');
}
async function bakPwSave(){
  var a=$('#bkP').value,b=$('#bkP2').value;
  if(a.length<8){toast('Bitte mindestens 8 Zeichen.');return;}if(a!==b){toast('Die Passwörter sind nicht gleich.');return;}
  try{await R.bakPwSet({pw:a});if(await bakPw()!==a)throw new Error('Das Passwort konnte nicht sicher gespeichert werden.');}catch(e){toast(errText(e).slice(0,140),6000);return;}
  D.set.autoBak=true;store();closeSheet();
  if(await autoBackup(true))oldBackups();
}
async function oldBackups(){
  if(!R||!R.oldBackups)return;
  try{var r=await R.oldBackups({del:false});if(!r||!r.n)return;
    openSheet('<h3>Alte Sicherungen löschen?</h3><div class="srow"><b>'+r.n+' alte Sicherung'+(r.n===1?'':'en')+' ohne Passwort</b><small>'+(isNative()?'Im Ordner Download › Fox Rechnung › Sicherung':'Im Ordner Dokumente › Fox Rechnung › Sicherung')+' liegen noch lesbare Sicherungen. Eine neue mit Passwort ist gerade gespeichert worden.</small></div>'+
      '<button class="btn pri wide" data-act="bkold-del">Alte Sicherungen löschen</button><button class="btn wide" data-act="close">Behalten</button>');
  }catch(e){}
}
function bakPwNudge(){
  if(!R||!R.bakPwGet||!D.set.autoBak||(!D.docs.length&&!D.kunden.length)||D.meta.bkAsk===today())return;
  /* Noch gesperrt oder etwas anderes offen: später nochmal versuchen */
  if($('#sheet').classList.contains('open')||locked||$('#licScr')){setTimeout(bakPwNudge,5000);return;}
  bakPw().then(function(p){if(p||$('#sheet').classList.contains('open')||locked||$('#licScr'))return;D.meta.bkAsk=today();store();bakPwSheet();});
}

/* ---------- 2. Sperre am PC (am Handy übernimmt das der Fingerabdruck) ---------- */
var pcLock=false,pcHid=0;
function pcCan(){return !!(window.FoxDesk&&FoxDesk.lockHas);}
function pcLockScreen(){
  if($('#lockScr'))return;locked=true;closeSheet();
  var el=document.createElement('div');el.id='lockScr';
  el.innerHTML='<div class="sp-logo"><svg viewBox="0 0 112 108"><use href="#fox"/></svg></div><b>Fox Rechnung</b><small>Gesperrt</small><input type="password" id="pcP" placeholder="Passwort" aria-label="Passwort" style="max-width:280px" autocomplete="off"><button class="btn pri" data-act="pc-unlock">Entsperren</button>'+
    (FOX_PUB?'<small style="max-width:300px;text-align:center">Passwort vergessen? Gib stattdessen dein Fox-Passwort aus Fox Lizenz ein.</small>':'');
  document.body.appendChild(el);setTimeout(function(){var i=$('#pcP');if(i)i.focus();},50);
}
async function pcUnlock(){
  var i=$('#pcP');if(!i||i.disabled)return;var v=i.value;i.disabled=true;
  try{
    var ok=(await FoxDesk.lockCheck(v)).ok,reset=false;
    if(!ok&&FOX_PUB&&v.length>=12){var k=await FoxKey.derive(v);if(k.pub===FOX_PUB){ok=reset=true;await FoxDesk.lockSet('');pcLock=false;}}
    if(ok){locked=false;var el=$('#lockScr');if(el)el.remove();if(reset)toast('Entsperrt. Bitte lege in den Einstellungen ein neues PC-Passwort fest.',8000);return;}
    toast('Das Passwort stimmt nicht.');
  }catch(e){toast(errText(e).slice(0,140),6000);}
  i.disabled=false;i.value='';i.focus();
}
function pcSheet(){
  openSheet('<h3>App-Sperre am PC</h3><div class="srow"><small style="color:var(--fg)">Beim Öffnen und nach 5 Minuten Pause im Hintergrund fragt Fox Rechnung nach dem Passwort. <b>Schreib es dir auf!</b></small>'+
    (pcLock?'<label class="fl"><span>Bisheriges Passwort</span><input type="password" id="pcO" autocomplete="off"></label>':'')+
    '<label class="fl"><span>Neues Passwort (mindestens 6 Zeichen)</span><input type="password" id="pc1" autocomplete="new-password"></label><label class="fl"><span>Passwort wiederholen</span><input type="password" id="pc2" autocomplete="new-password"></label></div>'+
    '<button class="btn pri wide" data-act="pc-save">'+ic('check')+(pcLock?'Passwort ändern':'Sperre einschalten')+'</button>'+(pcLock?'<button class="lnk" data-act="pc-off">Sperre ausschalten</button>':''));
}
async function pcSave(off){
  try{
    if(pcLock&&!(await FoxDesk.lockCheck($('#pcO').value)).ok){toast('Das bisherige Passwort stimmt nicht.');return;}
    if(off){await FoxDesk.lockSet('');pcLock=false;closeSheet();toast('Sperre ist aus.');return;}
    var a=$('#pc1').value;if(a.length<6){toast('Bitte mindestens 6 Zeichen.');return;}if(a!==$('#pc2').value){toast('Die Passwörter sind nicht gleich.');return;}
    await FoxDesk.lockSet(a);pcLock=true;closeSheet();toast('Sperre ist an.');
  }catch(e){toast(errText(e).slice(0,140),6000);}
}

/* ---------- 3. Lizenz ---------- */
var licDev='';
async function licDevice(){
  if(licDev)return licDev;if(!R||!R.deviceId||!window.FoxKey)return '';
  try{var r=await R.deviceId();if(r&&r.id)licDev=FoxKey.device(r.id);}catch(e){}
  return licDev;
}
function licSaved(){try{return localStorage.getItem('fox-lic')||'';}catch(e){return '';}}
/* Lässt sich das Gerät nicht bestimmen, bleibt die App offen: lieber keine Sperre als ein Aussperren. */
async function licGate(){
  if(!FOX_PUB)return true;var dev=await licDevice();if(!dev)return true;
  if(FoxKey.verify(FOX_PUB,FOX_APP,dev,licSaved()))return true;
  if($('#licScr'))return false;
  closeSheet();var el=document.createElement('div');el.id='licScr';
  el.innerHTML='<div class="sp-logo"><svg viewBox="0 0 112 108"><use href="#fox"/></svg></div><b>Lizenz eingeben</b>'+
    '<small>Gerätenummer</small><code id="licDev">'+esc(dev)+'</code><button class="btn sm" data-act="lic-copy">Nummer kopieren</button>'+
    '<textarea id="licK" rows="3" placeholder="Lizenzschlüssel (FOXL…) oder dein Fox-Passwort" aria-label="Lizenzschlüssel oder Fox-Passwort" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>'+
    '<button class="btn pri" data-act="lic-go">Freischalten</button><button class="lnk" data-act="enc-share">Sicherung mit Passwort senden</button>'+
    '<small>Deine Rechnungen sind noch da. Bitte die App nicht löschen.</small>';
  document.body.appendChild(el);return false;
}
async function licGo(){
  var i=$('#licK'),b=$('[data-act=lic-go]');if(!i||b.disabled)return;var v=i.value.trim();if(!v){toast('Bitte Schlüssel oder Passwort eingeben.');return;}
  b.disabled=true;b.textContent='Prüfe …';
  try{
    var key=v;
    if(!/^FOXL/.test(v.replace(/\s+/g,''))){var k=await FoxKey.derive(v);key=k.pub===FOX_PUB?FoxKey.sign(k.priv,FOX_APP,await licDevice()):'';}
    if(key&&FoxKey.verify(FOX_PUB,FOX_APP,await licDevice(),key)){localStorage.setItem('fox-lic',key.replace(/\s+/g,''));$('#licScr').remove();toast('Freigeschaltet. Viel Spaß! 🦊');return;}
    toast('Das passt nicht zu diesem Gerät. Prüf die Gerätenummer und den Schlüssel.',6000);
  }catch(e){toast(errText(e).slice(0,140),6000);}
  b.disabled=false;b.textContent='Freischalten';
}
async function licSheet(){
  var dev=await licDevice(),ok=FOX_PUB&&dev&&FoxKey.verify(FOX_PUB,FOX_APP,dev,licSaved());
  openSheet('<h3>Lizenz</h3><div class="srow"><b>'+(FOX_PUB?(ok?'Freigeschaltet ✓':'Nicht freigeschaltet'):'Abfrage ist noch nicht eingeschaltet')+'</b><small>Gerätenummer: <b>'+esc(dev||'nicht verfügbar')+'</b></small><small>Mit dieser Nummer erstellst du in der App „Fox Lizenz“ den Schlüssel für dieses Gerät.</small></div>'+
    '<button class="btn wide" data-act="lic-copy">Nummer kopieren</button>');
}

/* ---------- Einbindung ---------- */
(function(){var _es=window.extraSettings;window.extraSettings=function(){return (pcCan()?sRow('pc-lock','App-Sperre',pcLock?'An · Passwort beim Öffnen':'Aus · mit Passwort schützen'):'')+
  (R&&R.bakPwSet?sRow('bkpw','Passwort für die Sicherung','Festlegen oder ändern'):'')+(R&&R.deviceId?sRow('lic','Lizenz','Gerätenummer anzeigen'):'')+(_es?_es():'');};})();
document.addEventListener('click',async function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'bkpw':bakPwSheet();break;case 'bkpw-go':bakPwSave();break;
    case 'bkold-del':try{var r=await R.oldBackups({del:true});closeSheet();toast(r.n+' alte Sicherung'+(r.n===1?'':'en')+' gelöscht.');}catch(x){toast(errText(x).slice(0,140),6000);}break;
    case 'pc-lock':pcSheet();break;case 'pc-save':pcSave(false);break;case 'pc-off':pcSave(true);break;case 'pc-unlock':pcUnlock();break;
    case 'lic':licSheet();break;case 'lic-go':licGo();break;
    case 'lic-copy':try{await navigator.clipboard.writeText(await licDevice());toast('Kopiert.');}catch(x){toast('Gerätenummer: '+await licDevice(),9000);}break;
  }
});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.id==='pcP')pcUnlock();});
document.addEventListener('visibilitychange',function(){
  if(!pcLock)return;if(document.hidden)pcHid=Date.now();else{if(pcHid&&Date.now()-pcHid>300000)pcLockScreen();pcHid=0;}
});
if(pcCan())FoxDesk.lockHas().then(function(r){pcLock=!!(r&&r.has);if(pcLock)pcLockScreen();}).catch(function(){});
licGate();
setTimeout(bakPwNudge,8000);
