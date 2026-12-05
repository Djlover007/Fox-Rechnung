'use strict';
/* ================= Jahrespaket für den Steuerberater (ZIP) + DATEV-Buchungsstapel ================= */
D.set=Object.assign({datevB:'',datevM:'',skr:'03'},D.set);
/* Kontenvorschlag SKR03 – der Steuerberater kann es beim Import anpassen */
var SKR03={'Material / Waren':'3200','Werkzeug / Geräte':'4985','Fahrzeug / Tanken':'4530','Reisekosten':'4670','Telefon / Internet':'4920','Software / Abos':'4964','Büro / Porto':'4930','Werbung':'4600',
  'Fortbildung':'4945','Versicherungen / Beiträge':'4360','Bank / Gebühren':'4970','Miete / Raumkosten':'4210','Bewirtung':'4650','Fremdleistungen':'3100','Sonstiges':'4900'};
function loadZip(){return new Promise(function(res,rej){if(window.JSZip)return res();var s=document.createElement('script');s.src='jszip.js';s.onload=function(){res();};s.onerror=function(){rej(new Error('ZIP-Werkzeug fehlt'));};document.head.appendChild(s);});}
function dv(v){v=String(v==null?'':v).replace(/"/g,"'");return '"'+v+'"';}
function dAmt(c){return (Math.abs(c)/100).toFixed(2).replace('.',',');}
function dDay(iso){var p=String(iso).split('-');return p[2]+p[1];}
function datevCsv(y){
  var now=new Date(),stamp=now.getFullYear()+pad(now.getMonth()+1,2)+pad(now.getDate(),2)+pad(now.getHours(),2)+pad(now.getMinutes(),2)+pad(now.getSeconds(),2)+'000';
  var head=['"EXTF"',700,21,'"Buchungsstapel"',13,stamp,'','"FR"','"Fox Rechnung"','""',D.set.datevB||'',D.set.datevM||'',y+'0101',4,y+'0101',y+'1231',dv('Fox Rechnung '+y),'""',1,0,0,'"EUR"','','""','','','"03"','','','""','""'].join(';');
  var cols='Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Kurs;Basis-Umsatz;WKZ Basis-Umsatz;Konto;Gegenkonto (ohne BU-Schlüssel);BU-Schlüssel;Belegdatum;Belegfeld 1;Belegfeld 2;Skonto;Buchungstext';
  var rows=[],ku=!!D.set.ku;
  function row(c,konto,gegen,bu,datum,beleg,text){rows.push([dAmt(c),c<0?'"H"':'"S"','"EUR"','','','',konto,gegen,bu?dv(bu):'',dDay(datum),dv(String(beleg||'').slice(0,36)),'""','',dv(String(text||'').slice(0,60))].join(';'));}
  /* Einnahmen: bezahlt im Jahr (Zufluss), Bank an Erlöse */
  D.docs.forEach(function(d){
    if(isOff(d.typ)||d.status!=='bezahlt'||String(d.bezahltAm||'').slice(0,4)!==y)return;
    var c=calc(d),k=kName(kOf(d)),pay=d.bezahltBetrag!=null?d.bezahltBetrag:c.pay;
    if(c.ku||ku){row(pay,'1200','8195','',d.bezahltAm,d.nr,k);return;}
    var tot=c.gross||1;c.groups.forEach(function(g){var part=Math.round(pay*(g.base+g.tax)/tot);row(part,'1200',g.r===19?'8400':g.r===7?'8300':'8200','',d.bezahltAm,d.nr,k);});
  });
  /* Ausgaben: Aufwand an Bank/Kasse */
  D.ausgaben.forEach(function(a){
    if(String(a.datum).slice(0,4)!==y)return;
    var konto=SKR03[a.kat]||'4900',gegen=a.zart==='bar'?'1000':'1200',bu='';
    if(!ku&&a.vst){var net=a.c-a.vst,r=net?Math.round(a.vst/net*100):0;bu=r>=15?'9':r>=5?'8':'';}
    row(a.c,konto,gegen,bu,a.datum,a.orig?a.orig.name.replace(/\.[a-z]+$/i,''):'',a.lieferant||a.kat);
  });
  /* Kilometerpauschale: Fahrtkosten an Privateinlage */
  var byM={};(D.fahrten||[]).forEach(function(f){if(String(f.datum).slice(0,4)!==y)return;var m=f.datum.slice(0,7);byM[m]=(byM[m]||0)+(+f.km||0)*(f.hin?2:1);});
  Object.keys(byM).sort().forEach(function(m){var last=new Date(+m.slice(0,4),+m.slice(5,7),0).getDate();row(Math.round(byM[m]*cents(D.set.kmSatz||0.3)),'4673','1890','',m+'-'+pad(last,2),'Fahrten '+m,'Kilometerpauschale '+String(Math.round(byM[m]*10)/10).replace('.',',')+' km');});
  return head+'\r\n'+cols+'\r\n'+rows.join('\r\n')+'\r\n';
}
function fahrtenCsv(y){
  var rows=[['Datum','Von','Nach','Zweck','Kunde','km einfach','Hin und zurück','km gesamt','Pauschale']];
  (D.fahrten||[]).filter(function(f){return String(f.datum).slice(0,4)===y;}).sort(function(a,b){return a.datum.localeCompare(b.datum);}).forEach(function(f){var km=(+f.km||0)*(f.hin?2:1);
    rows.push([dDE(f.datum),f.von||'',f.nach||'',f.zweck||'',kName(getK(f.kundeId))||'',String(f.km).replace('.',','),f.hin?'ja':'nein',String(km).replace('.',','),money(Math.round(km*cents(D.set.kmSatz||0.3)))]);});
  return '﻿'+rows.map(function(r){return r.map(function(v){v=String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(';');}).join('\r\n');
}
function zeitenCsv(y){
  var rows=[['Datum','Kunde','Tätigkeit','Stunden','Satz','Betrag','Abgerechnet']];
  (D.zeiten||[]).filter(function(z){return String(z.datum).slice(0,4)===y;}).sort(function(a,b){return a.datum.localeCompare(b.datum);}).forEach(function(z){var h=Math.round(z.min/60*100)/100,doc=z.rechnung?getDoc(z.rechnung):null;
    rows.push([dDE(z.datum),kName(getK(z.kundeId))||'',z.taetigkeit||'',String(h).replace('.',','),money(cents(z.satz)),money(Math.round(h*cents(z.satz))),doc&&doc.nr?doc.nr:(z.rechnung?'Entwurf':'')]);});
  return '﻿'+rows.map(function(r){return r.map(function(v){v=String(v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(';');}).join('\r\n');
}
async function readOrig(o){if(!o)return null;try{if(o.web)return o.web;if(R&&R.readUri&&o.uri)return (await R.readUri({uri:o.uri})).data;}catch(e){}return null;}
async function buildZip(y,st){
  await loadZip();
  var z=new JSZip(),miss=[],n=0;
  function step(t){if(st)st.textContent=t;}
  var docs=D.docs.filter(function(d){return d.status!=='entwurf'&&!isOff(d.typ)&&yearOf(d)===y;});
  for(var i=0;i<docs.length;i++){
    var d=docs[i];step('Rechnung '+(i+1)+' von '+docs.length+' …');
    var o=d.alt&&d.orig?await readOrig(d.orig):null;
    if(o)z.file('Rechnungen/'+safe((d.nr||'')+' Original')+(d.orig.img?'.jpg':'.pdf'),o,{base64:true});
    else z.file('Rechnungen/'+fileName(d),pdfB64(makePdf(d)),{base64:true});
    n++;
    if(i%5===4)await new Promise(function(r){setTimeout(r,0);});
  }
  var aus=D.ausgaben.filter(function(a){return String(a.datum).slice(0,4)===y;});
  for(var j=0;j<aus.length;j++){var a=aus[j];if(!a.orig)continue;step('Beleg '+(j+1)+' von '+aus.length+' …');var b=await readOrig(a.orig);
    if(b){z.file('Ausgaben-Belege/'+a.orig.name,b,{base64:true});n++;}else miss.push(a.orig.name);}
  step('Listen und Auswertung …');
  z.file('EÜR '+y+'.pdf',pdfB64(euerPdf(y)),{base64:true});
  z.file('Rechnungen '+y+'.csv',csvFor(y));z.file('Ausgaben '+y+'.csv',ausCsv(y));
  if((D.fahrten||[]).length)z.file('Fahrtenbuch '+y+'.csv',fahrtenCsv(y));
  if((D.zeiten||[]).length)z.file('Zeiten '+y+'.csv',zeitenCsv(y));
  if(window.ppCsvExport&&(D.ppTx||[]).some(function(t){return String(t.datum).slice(0,4)===y;})){
    var pq=PP.q,pi=PP.intern;PP.q='';PP.intern=false;
    try{var pl=ppList(y).filter(function(t){return !t.intern;}).slice().reverse();z.file('PayPal/PayPal '+y+'.csv',ppCsvExport(y));if(pl.length)z.file('PayPal/PayPal-Belege '+y+'.pdf',pdfB64(ppBelegPdf(pl)),{base64:true});}finally{PP.q=pq;PP.intern=pi;}
  }
  z.file('DATEV/EXTF_Buchungsstapel_'+y+'.csv',datevCsv(y));
  var F=D.firm,e=euer(y);
  z.file('Liesmich.txt',['Jahrespaket '+y+' – '+(F.name||'')+(F.inhaber?' ('+F.inhaber+')':''),'Erstellt am '+dDE(today())+' mit Fox Rechnung.','',
    'Einnahmen (bezahlt, Zufluss): '+eur(e.einNet),'Ausgaben: '+eur(e.aus),'Gewinn: '+eur(e.gewinn),(e.ku?'Kleinunternehmer nach § 19 UStG.':'Umsatzsteuerpflichtig.'),'',
    'Inhalt:','- Rechnungen/: alle Rechnungen, Stornos und Gutschriften als PDF','- Ausgaben-Belege/: Kassenbons und Eingangsrechnungen','- EÜR '+y+'.pdf: Einnahmen-Überschuss-Übersicht','- *.csv: Listen zum Öffnen in Excel (Trennzeichen Semikolon)',
    '- DATEV/EXTF_Buchungsstapel_'+y+'.csv: Buchungsvorschläge im DATEV-Format (SKR03, Bank 1200, Kasse 1000).','  Bitte vor dem Import prüfen – Konten sind Vorschläge.'+(D.set.datevB?'':' Berater-/Mandantennummer fehlt noch.'),
    miss.length?'\nNicht gefunden (evtl. gelöscht): '+miss.join(', '):''].join('\r\n'));
  step('ZIP wird gepackt …');
  var b64=await z.generateAsync({type:'base64',compression:'DEFLATE',compressionOptions:{level:6}});
  return {b64:b64,n:n,miss:miss};
}
function zipSheet(){
  var ys={};ys[today().slice(0,4)]=1;ys[String(+today().slice(0,4)-1)]=1;D.docs.forEach(function(d){if(d.status!=='entwurf')ys[yearOf(d)]=1;});
  openSheet('<h3>Paket für den Steuerberater</h3><div class="srow"><small style="color:var(--fg)">Eine ZIP-Datei mit allen Rechnungen (PDF), Belegen, EÜR, Listen für Excel und einer DATEV-Datei.</small>'+
    '<label class="fl"><span>Jahr</span><select id="zY">'+Object.keys(ys).sort().reverse().map(function(y){return '<option>'+y+'</option>';}).join('')+'</select></label></div>'+
    '<div class="srow"><b>DATEV</b><div class="g2"><label class="fl"><span>Beraternummer</span><input type="text" inputmode="numeric" id="dvB" value="'+esc(D.set.datevB)+'"></label><label class="fl"><span>Mandantennummer</span><input type="text" inputmode="numeric" id="dvM" value="'+esc(D.set.datevM)+'"></label></div><small>Bekommst du von deinem Steuerberater. Ohne sie geht das Paket trotzdem.</small></div>'+
    '<div class="g2"><button class="btn pri" data-act="zip-send">'+ic('share')+'Senden</button><button class="btn" data-act="zip-save">'+ic('down')+'Speichern</button></div><div id="zSt" class="hint" style="text-align:center"></div>');
}
async function zipGo(share){
  D.set.datevB=$('#dvB').value.trim();D.set.datevM=$('#dvM').value.trim();store();
  var y=$('#zY').value,st=$('#zSt');st.innerHTML='<span class="spin"></span>';
  try{
    var r=await buildZip(y,st),nm='Fox Rechnung '+y+' Steuerberater.zip';
    if(!R)webDownload(r.b64,nm,'application/zip');
    else if(share)await R.share({data:r.b64,name:nm,mime:'application/zip',subject:'Unterlagen '+y+(D.firm.name?' – '+D.firm.name:''),text:'Hallo,\n\nanbei meine Unterlagen für '+y+' (Rechnungen, Belege, EÜR und DATEV-Datei).\n\nViele Grüße\n'+(D.firm.inhaber||D.firm.name||''),email:'',title:'Senden mit'});
    else{var s=await R.saveFile({data:r.b64,name:nm,mime:'application/zip',folder:'Steuerberater',reveal:true});toast('Gespeichert: '+(s.path||nm),6000);}
    st.textContent=r.n+' Dateien im Paket'+(r.miss.length?' · '+r.miss.length+' Belege nicht gefunden':'')+'.';
  }catch(e){st.textContent='';toast('Paket fehlgeschlagen: '+errText(e).slice(0,150),6000);}
}
(function(){var _es=window.extraSettings;window.extraSettings=function(){return sRow('zip','Paket für den Steuerberater','ZIP mit Rechnungen, Belegen, EÜR, Excel-Listen und DATEV-Datei')+(_es?_es():'');};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){case 'zip':zipSheet();break;case 'zip-send':zipGo(true);break;case 'zip-save':zipGo(false);break;}
});

/* ---------- Widget auf dem Startbildschirm (Android) ---------- */
var wT=null;
function widgetData(){
  var t=today(),y=t.slice(0,4),open=0,n=0,over=0,no=0,ums=0;
  D.docs.forEach(function(d){if(d.typ==='RE'&&d.status==='offen'){var g=calc(d).pay;open+=g;n++;if(due(d)<t){over+=g;no++;}}if(isUms(d)&&yearOf(d)===y)ums+=calc(d).pay;});
  return {offen:eur(open),offenN:n,ueber:eur(over),ueberN:no,umsatz:eur(ums),jahr:y,stand:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})};
}
function pushWidget(){if(R&&R.widget){try{R.widget(widgetData());}catch(e){}}}
(function(){var _as=window.afterStore;window.afterStore=function(){if(_as)_as();clearTimeout(wT);wT=setTimeout(pushWidget,2000);};})();
setTimeout(pushWidget,3000);
