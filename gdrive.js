'use strict';
/* ================= Automatischer Abgleich über Google Drive =================
   Eine Datei „fox-rechnung.json“ im versteckten App-Ordner (appDataFolder) von Google Drive.
   Handy und PC laden sie, führen mit mergeData() zusammen und laden das Ergebnis wieder hoch. */
var GD={busy:false,t:null,last:0};
var GAPI='https://www.googleapis.com/drive/v3/files',GUP='https://www.googleapis.com/upload/drive/v3/files',GNAME='fox-rechnung.json';
function gAvail(){return !!((R&&R.gauth)||(window.FoxDesk&&FoxDesk.gtoken));}
async function gToken(interactive){
  if(window.FoxDesk&&FoxDesk.gtoken){var r=await FoxDesk.gtoken();if(r&&r.token)return r.token;if(interactive)throw new Error('Bitte erst in den Einstellungen mit Google verbinden.');return null;}
  if(R&&R.gauth){var r2=await R.gauth({interactive:!!interactive});return r2&&r2.token||null;}
  return null;
}
async function gReq(token,url,opt){
  opt=opt||{};var h=Object.assign({Authorization:'Bearer '+token},opt.headers||{});
  if(window.FoxDesk&&FoxDesk.gfetch){var r=await FoxDesk.gfetch({url:url,method:opt.method||'GET',headers:h,body:opt.body});return {status:r.status,text:r.text};}
  var x=await fetchT(url,{method:opt.method||'GET',headers:h,body:opt.body},30000);return {status:x.status,text:await x.text()};
}
function gOk(r,what){if(r.status<200||r.status>=300){var m='';try{m=JSON.parse(r.text).error.message;}catch(e){}throw new Error(what+' ('+r.status+(m?': '+m:'')+')');}return r;}
async function gSync(opts){
  opts=opts||{};
  if(GD.busy||!D.meta.gOn)return;
  GD.busy=true;gStatus('Abgleich läuft …');
  try{
    var tk=await gToken(!!opts.interactive);
    if(!tk){gStatus('Nicht angemeldet');GD.busy=false;return;}
    var q=encodeURIComponent("name='"+GNAME+"'");
    var l=JSON.parse(gOk(await gReq(tk,GAPI+'?spaces=appDataFolder&q='+q+'&fields=files(id,version,modifiedTime)'),'Drive-Liste').text).files||[];
    var f=l[0],st=null;
    if(f&&String(f.version)!==String(D.meta.gVer||'')){
      var remote=JSON.parse(gOk(await gReq(tk,GAPI+'/'+f.id+'?alt=media'),'Herunterladen').text);
      if(remote&&Array.isArray(remote.docs)){st=mergeData(remote);}
    }
    if(window.beforeStore)beforeStore();
    var sig=gSig();
    if(f&&!st&&sig===D.meta.gSig&&String(f.version)===String(D.meta.gVer||'')){D.meta.gLast=Date.now();try{localStorage.setItem('fr-data',JSON.stringify(D));}catch(e){}gStatus('Abgeglichen um '+new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}));if(opts.interactive)toast('Google Drive: alles auf dem neuesten Stand.');GD.busy=false;return;}
    var body=JSON.stringify(D),res;
    if(f){res=JSON.parse(gOk(await gReq(tk,GUP+'/'+f.id+'?uploadType=media&fields=id,version',{method:'PATCH',headers:{'Content-Type':'application/json'},body:body}),'Hochladen').text);}
    else{
      var bd='foxbd'+Date.now(),meta=JSON.stringify({name:GNAME,parents:['appDataFolder'],mimeType:'application/json'});
      var mp='--'+bd+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+meta+'\r\n--'+bd+'\r\nContent-Type: application/json\r\n\r\n'+body+'\r\n--'+bd+'--';
      res=JSON.parse(gOk(await gReq(tk,GUP+'?uploadType=multipart&fields=id,version',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+bd},body:mp}),'Anlegen').text);
    }
    D.meta.gVer=String(res.version||'');D.meta.gLast=Date.now();D.meta.gSig=sig;
    try{localStorage.setItem('fr-data',JSON.stringify(D));}catch(e){}
    if(st&&(st.neu||st.akt||st.weg||st.cfg)){if(view!=='edit')render();if(opts.interactive||st.neu||st.weg)toast('Google Drive: '+st.neu+' neu, '+st.akt+' aktualisiert, '+st.weg+' gelöscht.',4000);}
    else if(opts.interactive)toast('Google Drive: alles auf dem neuesten Stand.');
    gStatus('Abgeglichen um '+new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}));
  }catch(e){gStatus('Fehler: '+errText(e).slice(0,120));if(opts.interactive)toast('Google Drive: '+errText(e).slice(0,160),7000);}
  GD.busy=false;
}
function gSig(){var x=JSON.stringify([D.docs,D.kunden,D.artikel,D.ausgaben,D.serien,D.zeiten,D.fahrten,D.firm,D.set,D.seq,D.del]),h=0;for(var i=0;i<x.length;i++)h=(h*31+x.charCodeAt(i))|0;return x.length+':'+h;}
function gStatus(t){GD.status=t;var el=$('#gdSt');if(el)el.textContent=t;}
function gSheet(){
  var desk=!!(window.FoxDesk&&FoxDesk.gtoken);
  var h='<h3>Automatischer Abgleich (Google Drive)</h3>';
  if(D.meta.gOn){
    h+='<div class="srow"><b>Verbunden ✓</b><small id="gdSt">'+esc(GD.status||(D.meta.gLast?'Zuletzt: '+new Date(D.meta.gLast).toLocaleString('de-DE'):''))+'</small><small>Handy und PC gleichen sich jetzt von selbst ab: beim Öffnen, beim Zurückkehren in die App und kurz nach jeder Änderung.</small></div>'+
      '<button class="btn pri wide" data-act="gd-now">'+ic('undo')+'Jetzt abgleichen</button><button class="lnk" data-act="gd-off">Verbindung trennen</button>';
  }else{
    h+='<div class="srow"><small style="color:var(--fg)">Die Daten liegen in einem versteckten Ordner deines Google Drive, den nur Fox Rechnung sehen kann. Deine anderen Dateien bleiben unberührt.</small>'+
      '<small><b>Einmalig nötig:</b> ein kostenloses Google-Cloud-Projekt. Die Anleitung steht unten.</small></div>';
    if(desk)h+='<div class="srow"><label class="fl"><span>Client-ID (Desktop-App)</span><input type="text" id="gdId" value="'+esc(D.meta.gClientId||'')+'" placeholder="…apps.googleusercontent.com"></label><label class="fl"><span>Clientschlüssel</span><input type="text" id="gdSec" placeholder="GOCSPX-…"></label></div>';
    h+='<button class="btn pri wide" data-act="gd-on">'+ic('check')+'Mit Google verbinden</button>';
    h+='<details class="srow"><summary><b>Anleitung Google-Cloud-Projekt</b></summary><small style="line-height:1.55"><br>'+
      '1. Am PC <b>console.cloud.google.com</b> öffnen und ein neues Projekt „Fox Rechnung“ anlegen.<br>'+
      '2. „APIs und Dienste“ › „Bibliothek“ › <b>Google Drive API</b> › Aktivieren.<br>'+
      '3. „Google Auth Platform“ (OAuth-Zustimmungsbildschirm) einrichten: App-Name „Fox Rechnung“, deine E-Mail, Zielgruppe <b>Extern</b>. Unter „Datenzugriff“ den Bereich <b>…/auth/drive.appdata</b> hinzufügen. Unter „Zielgruppe“ auf <b>App veröffentlichen</b> tippen.<br>'+
      '4. „Clients“ › Client erstellen › <b>Android</b>: Paketname <b>de.foxrechnung.app</b>, SHA-1:<br><code style="word-break:break-all">12:FE:F1:0B:62:61:E7:90:B7:5A:99:FC:95:43:B0:42:8F:C4:5C:DF</code><br>'+
      '5. Noch einen Client erstellen › <b>Desktop-App</b>. Client-ID und Clientschlüssel in der Windows-App hier eintragen.<br>'+
      '6. Auf beiden Geräten „Mit Google verbinden“ – fertig.</small></details>';
  }
  openSheet(h);
}
async function gOn(){
  try{
    if(window.FoxDesk&&FoxDesk.gconnect){var id=$('#gdId').value.trim(),sec=$('#gdSec').value.trim();if(!id||!sec){toast('Bitte Client-ID und Clientschlüssel eintragen.');return;}
      D.meta.gClientId=id;toast('Der Browser öffnet sich – dort bei Google anmelden und zustimmen.',6000);await FoxDesk.gconnect({clientId:id,secret:sec});}
    else{var t=await gToken(true);if(!t)throw new Error('Keine Freigabe erhalten');}
    D.meta.gOn=true;store();closeSheet();toast('Mit Google Drive verbunden.');gSync({interactive:true});
  }catch(e){
    var m=errText(e);
    if(/10:|DEVELOPER_ERROR|developer/i.test(m))m='Google kennt die App noch nicht. Prüf im Cloud-Projekt den Android-Client (Paketname und SHA-1) – Änderungen brauchen manchmal ein paar Minuten.';
    toast(m.slice(0,220),9000);
  }
}
(function(){var _es=window.extraSettings;window.extraSettings=function(){return sRow('gdrive','Automatischer Abgleich (Google Drive)',D.meta.gOn?'An · '+(GD.status||'verbunden'):'Aus – Handy und PC automatisch auf demselben Stand halten')+(_es?_es():'');};})();
(function(){var _as=window.afterStore;window.afterStore=function(){if(_as)_as();if(D.meta.gOn&&!GD.busy){clearTimeout(GD.t);GD.t=setTimeout(function(){gSync();},20000);}};})();
(function(){var _r=window.foxResume;window.foxResume=function(){if(_r)_r();if(D.meta.gOn&&Date.now()-(D.meta.gLast||0)>60000)setTimeout(function(){gSync();},800);};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'gdrive':if(!gAvail()){toast('Den automatischen Abgleich gibt es in der Android- und der Windows-App.');return;}gSheet();break;
    case 'gd-on':gOn();break;
    case 'gd-now':gSync({interactive:true});break;
    case 'gd-off':D.meta.gOn=false;delete D.meta.gVer;store();if(window.FoxDesk&&FoxDesk.gdisconnect)FoxDesk.gdisconnect();closeSheet();toast('Verbindung getrennt. Die Daten im Drive bleiben, bis du sie löschst.',5000);break;
  }
});
if(D.meta.gOn)setTimeout(function(){gSync();},3500);
