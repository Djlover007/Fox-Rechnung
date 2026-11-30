'use strict';
/* ================= Ausgaben erfassen + Einnahmen-Überschuss-Rechnung (EÜR) ================= */
D.ausgaben=D.ausgaben||[];
var KAT=['Material / Waren','Werkzeug / Geräte','Fahrzeug / Tanken','Reisekosten','Telefon / Internet','Software / Abos','Büro / Porto','Werbung','Fortbildung','Versicherungen / Beiträge','Bank / Gebühren','Miete / Raumkosten','Bewirtung','Fremdleistungen','Sonstiges'];
var KGUESS=[
  [/aral|shell|esso|\bjet\b|totalenergies|\btotal\b|avia|agip|eni\b|tankstelle|diesel|super\s?e?\d*|benzin|kfz|reifen|werkstatt|atu\b|parkhaus|parken/i,'Fahrzeug / Tanken'],
  [/bauhaus|obi\b|hornbach|toom|hagebau|würth|wuerth|baumarkt|globus baumarkt|holz|farbe|schrauben|material|raiffeisen/i,'Material / Waren'],
  [/werkzeug|bosch|makita|metabo|festool|hilti|einhell/i,'Werkzeug / Geräte'],
  [/telekom|vodafone|o2\b|telefonica|1&1|congstar|mobilfunk|internet|dsl/i,'Telefon / Internet'],
  [/microsoft|adobe|google|apple|spotify|netflix|software|lizenz|abo\b|hosting|strato|ionos|github/i,'Software / Abos'],
  [/deutsche bahn|\bdb\b|bahn|flixbus|hotel|übernachtung|taxi|ticket|vvs|fahrkarte/i,'Reisekosten'],
  [/restaurant|gaststätte|gasthaus|pizzeria|café|cafe|bistro|bewirtung|imbiss|mcdonald|burger/i,'Bewirtung'],
  [/post\b|dhl|hermes|dpd|gls|porto|staples|büro|papier|drucker|tinte|toner|viking|mcpaper/i,'Büro / Porto'],
  [/versicherung|allianz|huk|ergo|axa|beitrag|ihk|hwk|kammer/i,'Versicherungen / Beiträge'],
  [/bank|sparkasse|volksbank|kontoführung|gebühr|paypal fee/i,'Bank / Gebühren'],
  [/werbung|flyer|visitenkarten|vistaprint|anzeige|facebook ads|google ads/i,'Werbung'],
  [/seminar|kurs|schulung|fortbildung|buch\b|fachbuch|thalia/i,'Fortbildung'],
  [/miete|lager|raum/i,'Miete / Raumkosten'],
  [/amazon|ebay|kaufland|lidl|aldi|rewe|edeka|real\b|metro/i,'Material / Waren']];
var ZART=[['karte','Karte'],['bar','Bar'],['ueberweisung','Überweisung'],['paypal','PayPal']];
function katGuess(t){for(var i=0;i<KGUESS.length;i++)if(KGUESS[i][0].test(t))return KGUESS[i][1];return 'Sonstiges';}
function getAus(id){for(var i=0;i<D.ausgaben.length;i++)if(D.ausgaben[i].id===id)return D.ausgaben[i];return null;}
var ausY=today().slice(0,4),ausQ='';

/* ---------- Kassenbon / Rechnung lesen ---------- */
function ocReceipt(pages){
  var L=[];
  pages.forEach(function(pg,pi){(pg.lines||[]).forEach(function(l){var t=String(l.t||'').replace(/\s+/g,' ').trim();if(t)L.push({t:t,x:l.x/pg.w,y:l.y/pg.h,w:l.w/pg.w,h:l.h/pg.h,p:pi,cy:(l.y+l.h/2)/pg.h});});});
  L.sort(function(a,b){return a.p-b.p||a.cy-b.cy||a.x-b.x;});
  var all=L.map(function(l){return l.t;}).join('\n');
  function rowMoney(l){var ms=[];L.forEach(function(o){if(o.p===l.p&&Math.abs(o.cy-l.cy)<Math.max(o.h,l.h)*0.6&&o.x>=l.x-0.01)ms=ms.concat(ocMoneyList(o.t));});return ms;}
  var r={datum:'',lieferant:'',brutto:null,vst:null};
  for(var i=0;i<L.length&&!r.datum;i++)r.datum=ocDate(L[i].t);
  var GL=[/zu zahlen|gesamtbetrag|rechnungsbetrag|endbetrag|gesamtsumme|bruttobetrag|summe\s*(eur|€)?|^gesamt\b|^total\b|betrag\s*eur/i,/^bar\b|ec-?\s?karte|kartenzahlung|girocard|^zahlung|visa|mastercard/i];
  for(var g=0;g<GL.length&&r.brutto==null;g++)for(var j=L.length-1;j>=0&&r.brutto==null;j--){if(GL[g].test(L[j].t)&&!/netto|mwst|ust|steuer|zwischen|rückgeld|rueckgeld|gegeben/i.test(L[j].t)){var ms=rowMoney(L[j]);if(ms.length)r.brutto=ms[ms.length-1];}}
  if(r.brutto==null){var mx=null;L.forEach(function(l){if(/rückgeld|gegeben|iban|tel/i.test(l.t))return;ocMoneyList(l.t).forEach(function(v){if(v>0&&v<1e5&&(mx==null||v>mx))mx=v;});});r.brutto=mx;}
  var vst=0,found=false;
  L.forEach(function(l){
    if(!/(mwst|ust|umsatzsteuer|mehrwertsteuer)/i.test(l.t)||/ust-?id|steuer-?nr|steuernummer/i.test(l.t))return;
    var ms=rowMoney(l).filter(function(v){return r.brutto==null||v<r.brutto*0.5;});
    if(ms.length&&!/netto/i.test(l.t)){vst+=ms[ms.length-1];found=true;return;}
    /* Kopfzeile einer Steuertabelle: Werte stehen in den Zeilen darunter */
    if(!ms.length){var seen={};L.forEach(function(o){if(o.p===l.p&&o.y>l.y+l.h*0.5&&o.y<l.y+l.h*4){var k=Math.round(o.cy*200);if(seen[k])return;seen[k]=1;var m2=rowMoney(o).filter(function(v){return r.brutto==null||v<r.brutto*0.5;});if(m2.length&&/%/.test(L.filter(function(q){return q.p===o.p&&Math.abs(q.cy-o.cy)<o.h*0.6;}).map(function(q){return q.t;}).join(' '))){vst+=m2[m2.length-1];found=true;}}});}
  });
  if(found&&vst>0)r.vst=Math.round(vst*100)/100;
  /* Lieferant: größte Schrift im oberen Viertel, keine Adresse/Datum */
  var top=L.filter(function(l){return l.p===0&&l.y<0.28&&/[A-Za-zÄÖÜäöü]{3}/.test(l.t)&&!/\d{5}|str\.|straße|strasse|tel|fax|www|@|datum|uhr|beleg|kasse|bon\b|filiale|ust|steuer/i.test(l.t)&&!ocDate(l.t);});
  top.sort(function(a,b){return b.h-a.h||a.y-b.y;});
  if(top.length)r.lieferant=top[0].t.slice(0,60);
  r.kat=katGuess(all);
  return r;
}

/* ---------- Ansicht ---------- */
function ausYears(){var ys={};ys[today().slice(0,4)]=1;D.ausgaben.forEach(function(a){ys[String(a.datum).slice(0,4)]=1;});D.docs.forEach(function(d){if(d.bezahltAm)ys[d.bezahltAm.slice(0,4)]=1;});return Object.keys(ys).sort().reverse();}
function euer(y){
  var ku=!!D.set.ku,ein=0,einU=0,n=0,aus=0,vst=0,byK={};
  D.docs.forEach(function(d){
    if(isOff(d.typ)||!d.bezahltAm||String(d.bezahltAm).slice(0,4)!==y||d.status!=='bezahlt')return;
    var c=calc(d),pay=c.pay,net=c.payNet;if(d.bezahltBetrag!=null&&pay){net=Math.round(net*d.bezahltBetrag/pay);pay=d.bezahltBetrag;}ein+=pay;einU+=pay-net;n++;
  });
  D.ausgaben.forEach(function(a){if(String(a.datum).slice(0,4)!==y)return;var v=ku?a.c:a.c-(a.vst||0);aus+=v;vst+=ku?0:(a.vst||0);byK[a.kat||'Sonstiges']=(byK[a.kat||'Sonstiges']||0)+v;});
  var km=0;(D.fahrten||[]).forEach(function(f){if(String(f.datum).slice(0,4)===y)km+=(+f.km||0)*(f.hin?2:1);});
  if(km){var kv=Math.round(km*cents(D.set.kmSatz||0.3));aus+=kv;byK['Fahrtkosten ('+String(Math.round(km*10)/10).replace('.',',')+' km)']=kv;}
  var einNet=ku?ein:ein-einU;
  return {y:y,ku:ku,ein:ein,einNet:einNet,einU:einU,n:n,aus:aus,vst:vst,byK:byK,gewinn:einNet-aus};
}
function renderAusgaben(){
  var list=D.ausgaben.filter(function(a){return String(a.datum).slice(0,4)===ausY&&(!ausQ||(a.lieferant+' '+a.kat+' '+(a.notiz||'')).toLowerCase().indexOf(ausQ.toLowerCase())>=0);})
    .sort(function(a,b){return String(b.datum).localeCompare(String(a.datum));});
  var e=euer(ausY);
  var h='<div class="view"><div class="newrow"><button class="btn pri" data-act="aus-cam">'+ic('plus')+'Beleg fotografieren</button><button class="btn" data-act="aus-file">'+ic('down')+'Datei</button></div>'+
    '<button class="btn sm" data-act="aus-new" style="align-self:flex-start">'+ic('plus')+'Ohne Beleg eintragen</button>'+
    '<div class="chips scroll">'+ausYears().map(function(y){return '<button class="chip" data-act="aus-y" data-y="'+y+'" aria-pressed="'+(y===ausY)+'">'+y+'</button>';}).join('')+'</div>'+
    '<div class="tiles"><div class="tile ok"><small>Einnahmen '+ausY+'</small><b>'+eur(e.einNet)+'</b></div><div class="tile warn"><small>Ausgaben '+ausY+'</small><b>'+eur(e.aus)+'</b></div></div>'+
    '<button class="tile" data-act="euer" style="width:100%"><small>Gewinn '+ausY+' (EÜR) · Tippen für Details</small><b>'+eur(e.gewinn)+'</b></button>'+
    (D.ausgaben.length>6?'<div class="srch">'+ic('search')+'<input type="search" id="ausQ" placeholder="Ausgaben suchen" value="'+esc(ausQ)+'"></div>':'')+'<div class="list" id="ausList">';
  if(!list.length)h+='<div class="empty">'+ic('doc')+'<div>Noch keine Ausgaben in '+ausY+'. Fotografier deinen nächsten Kassenbon.</div></div>';
  var lastM='';
  list.forEach(function(a){
    var m=String(a.datum).slice(0,7);
    if(m!==lastM){lastM=m;var mm=new Date(+m.slice(0,4),+m.slice(5,7)-1,1).toLocaleDateString('de-DE',{month:'long'});h+='<p class="lbl" style="margin:6px 0 -2px">'+mm+'</p>';}
    h+='<button class="drow" data-act="aus" data-id="'+a.id+'"><div class="tx"><b>'+esc(a.lieferant||'Ausgabe')+'</b><small>'+esc(a.kat||'')+' · '+dDE(a.datum)+(a.orig?' · 📎':'')+'</small></div><div class="am"><b>'+eur(a.c)+'</b></div></button>';
  });
  $('#main').innerHTML=h+'</div></div>';
}
function ausSheet(id,pre){
  var a=id?getAus(id):Object.assign({datum:today(),c:0,kat:'Sonstiges',zart:'karte'},pre||{});if(!a)return;
  var ku=!!D.set.ku;
  var h='<h3>'+(id?'Ausgabe':'Neue Ausgabe')+'</h3>'+(a.ocr?'<div class="note">Automatisch erkannt – bitte kurz prüfen.</div>':'')+'<div class="srow">'+
    '<div class="g2"><label class="fl"><span>Datum</span><input type="date" id="auD" value="'+esc(a.datum||'')+'"></label><label class="fl"><span>Betrag € (brutto)</span><input type="text" inputmode="decimal" id="auC" value="'+(a.c?money(a.c):'')+'" placeholder="0,00"></label></div>'+
    '<label class="fl"><span>Bei wem / wofür</span><input type="text" id="auL" value="'+esc(a.lieferant||'')+'" placeholder="z. B. Bauhaus, Aral, Telekom"></label>'+
    '<label class="fl"><span>Kategorie</span><select id="auK">'+KAT.map(function(k){return '<option'+(k===a.kat?' selected':'')+'>'+esc(k)+'</option>';}).join('')+'</select></label>'+
    (ku?'':'<div class="g2"><label class="fl"><span>Vorsteuer €</span><input type="text" inputmode="decimal" id="auV" value="'+(a.vst?money(a.vst):'')+'" placeholder="0,00"></label><label class="fl"><span>Rechnen mit</span><select id="auR"><option value="">–</option><option value="19">19 %</option><option value="7">7 %</option><option value="0">0 %</option></select></label></div>')+
    '<label class="fl"><span>Bezahlt mit</span><select id="auZ">'+ZART.map(function(z){return '<option value="'+z[0]+'"'+(z[0]===a.zart?' selected':'')+'>'+z[1]+'</option>';}).join('')+'</select></label>'+
    '<label class="fl"><span>Notiz</span><input type="text" id="auN" value="'+esc(a.notiz||'')+'" placeholder="optional, z. B. Material für Auftrag Müller"></label></div>'+
    (ku?'<p class="hint">Als Kleinunternehmer zählt der volle Betrag (keine Vorsteuer).</p>':'');
  h+='<div class="srow"><b>Beleg</b>'+(a.orig?'<small>'+esc(a.orig.name)+'</small><div class="g2"><button class="btn sm" data-act="aus-view">'+ic('eye')+'Ansehen</button><button class="btn sm" data-act="aus-attach">Anderen</button></div>':'<button class="btn sm" data-act="aus-attach">'+ic('plus')+'Foto oder PDF anhängen</button>')+'</div>';
  h+='<button class="btn pri wide" data-act="aus-save">'+ic('check')+'Speichern</button>'+(id?'<button class="lnk" data-act="aus-del">Ausgabe löschen</button>':'');
  ausEd={id:id,a:a};
  openSheet(h);
  var r=$('#auR');if(r)r.addEventListener('change',function(){if(r.value==='')return;var c=cents(num($('#auC').value)),p=+r.value;$('#auV').value=money(Math.round(c-c/(1+p/100)));});
}
var ausEd=null;
function ausSave(){
  var a=ausEd.a;
  a.datum=$('#auD').value||today();a.c=cents(num($('#auC').value));a.lieferant=$('#auL').value.trim();a.kat=$('#auK').value;a.zart=$('#auZ').value;a.notiz=$('#auN').value.trim();
  if($('#auV'))a.vst=cents(num($('#auV').value));
  if(!a.c){toast('Bitte den Betrag eintragen.');return;}
  delete a.ocr;
  if(!ausEd.id){a.id=a.id||uid();D.ausgaben.push(a);}
  store();closeSheet();ausY=a.datum.slice(0,4);if(view==='ausgaben')render();toast('Ausgabe gespeichert.');
}

/* ---------- Beleg aufnehmen ---------- */
var ausMode='';
function ausPick(cam,attach){
  ausMode=attach?'attach':'new';
  var i=$('#fileIn');i.value='';i.multiple=!cam&&!attach;i.accept=cam?'image/*':'application/pdf,image/*';
  if(cam)i.setAttribute('capture','environment');else i.removeAttribute('capture');
  fileMode='aus';i.click();
}
async function ausStore(f,a){
  var isPdf=/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||'');
  if(!R){a.orig={name:f.name,web:f.b64.length<400000?f.b64:'',img:!isPdf};return;}
  var y=String(a.datum||today()).slice(0,4);
  var nm=safe(dDE(a.datum||today())+' '+(a.lieferant||'Beleg')).slice(0,80)+(isPdf?'.pdf':(/png/i.test(f.type)?'.png':'.jpg'));
  var s=await R.saveFile({data:f.b64,name:nm,mime:isPdf?'application/pdf':(f.type||'image/jpeg'),folder:'Ausgaben '+y});
  a.orig={uri:s.uri,path:s.path,name:nm,img:!isPdf};
}
async function ausFromFiles(files){
  var made=[],fail=[];
  openSheet('<h3>Beleg wird gelesen</h3><div class="srow"><b id="ocrS"><span class="spin"></span></b><small>Texterkennung auf dem Handy.</small></div>');
  for(var i=0;i<files.length;i++){
    var f=files[i];
    try{
      if(!f.b64)f.b64=await readB64(f.file);
      var isPdf=/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||''),a={id:uid(),datum:today(),c:0,kat:'Sonstiges',zart:'karte',ocr:true};
      if(R&&R.ocr){var st=$('#ocrS');if(st)st.textContent='Lese '+(files.length>1?(i+1)+' von '+files.length:'Beleg')+' …';
        try{var r=await R.ocr({data:f.b64,mime:isPdf?'application/pdf':(f.type||'image/jpeg')}),res=ocReceipt(r.pages||[]);
        if(res.datum)a.datum=res.datum;if(res.brutto!=null)a.c=cents(res.brutto);if(res.vst!=null&&!D.set.ku)a.vst=cents(res.vst);a.lieferant=res.lieferant||'';a.kat=res.kat;}catch(oe){a.ocr=false;}}
      await ausStore(f,a);made.push(a);
    }catch(x){fail.push((f.name||'Beleg')+': '+errText(x).slice(0,80));}
  }
  if(made.length===1&&!fail.length){closeSheet();ausSheet(null,made[0]);return;}
  made.forEach(function(a){if(!a.c)a.unklar=true;D.ausgaben.push(a);});store();
  closeSheet();if(view!=='ausgaben')go('ausgaben');else render();
  openSheet('<h3>'+made.length+' Belege erfasst</h3><div class="srow"><small style="color:var(--fg)">Tippe sie in der Liste an, um sie zu prüfen.</small>'+(fail.length?fail.map(function(x){return '<small style="color:var(--bad)">'+esc(x)+'</small>';}).join(''):'')+'</div><button class="btn pri wide" data-act="close">OK</button>');
}
$('#fileIn').addEventListener('change',async function(e){
  if(fileMode!=='aus')return;
  var files=Array.prototype.slice.call(e.target.files||[]);e.target.multiple=false;e.target.removeAttribute('capture');
  if(!files.length)return;
  if(ausMode==='attach'&&ausEd){var f={name:files[0].name,type:files[0].type,b64:await readB64(files[0])};try{await ausStore(f,ausEd.a);if(ausEd.id)store();ausSheet(ausEd.id,ausEd.id?null:ausEd.a);toast('Beleg angehängt.');}catch(x){toast(errText(x));}return;}
  ausFromFiles(files.map(function(f){return {name:f.name,type:f.type,file:f};}));
});
async function ausView(a){
  if(!a||!a.orig)return;
  try{var b=a.orig.web||(R?(await R.readUri({uri:a.orig.uri})).data:'');if(!b)throw new Error('Beleg nicht gefunden');
    closeSheet();
    if(a.orig.img){pv={d:null,orig:true,b64:b,name:a.orig.name};var el=$('#pv');el.innerHTML='<div class="pvbar"><button class="ib" data-act="pvclose" aria-label="Schließen">'+ic('back')+'</button><b>'+esc(a.lieferant||'Beleg')+'</b></div><div class="pvpages"><img src="data:'+(/\.png$/i.test(a.orig.name)?'image/png':'image/jpeg')+';base64,'+b+'" data-act="pvzoom" alt="Beleg"></div>';el.hidden=false;}
    else openB64(b,a.orig.name,a.lieferant||'Beleg',{d:null});
  }catch(e){toast(errText(e)+' – evtl. gelöscht oder verschoben.',6000);}
}

/* ---------- EÜR ---------- */
function euerSheet(){
  var e=euer(ausY),ks=Object.keys(e.byK).sort(function(a,b){return e.byK[b]-e.byK[a];});
  var h='<h3>Einnahmen-Überschuss-Rechnung '+e.y+'</h3><div class="srow sum">'+
    '<div><span>Einnahmen ('+e.n+' bezahlte Rechnungen)</span><b>'+eur(e.einNet)+'</b></div>'+
    (e.ku?'':'<div><small>+ vereinnahmte Umsatzsteuer</small><small>'+eur(e.einU)+'</small></div>')+
    '<div><span>Ausgaben</span><b>– '+eur(e.aus)+'</b></div>'+
    (e.ku?'':'<div><small>Vorsteuer (gezahlt)</small><small>'+eur(e.vst)+'</small></div>')+
    '<div class="tot"><span>Gewinn</span><span>'+eur(e.gewinn)+'</span></div></div>';
  if(ks.length)h+='<div class="srow"><b>Ausgaben nach Kategorie</b>'+ks.map(function(k){return '<div class="kpi"><small>'+esc(k)+'</small><b>'+eur(e.byK[k])+'</b></div>';}).join('')+'</div>';
  h+='<p class="hint">Gezählt wird, wann das Geld geflossen ist: Einnahmen nach „Bezahlt am“, Ausgaben nach Belegdatum. Das ist eine Übersicht für dich und deinen Steuerberater, keine fertige Steuererklärung.</p>'+
    '<div class="g2"><button class="btn sm" data-act="euer-pdf">'+ic('eye')+'Als PDF</button><button class="btn sm" data-act="euer-share">'+ic('share')+'Senden</button></div>'+
    '<button class="btn sm wide" data-act="aus-csv">'+ic('down')+'Ausgaben-Liste (CSV)</button>';
  openSheet(h);
}
function euerPdf(y){
  var e=euer(y),P=new window.jspdf.jsPDF({unit:'mm',format:'a4'}),F=D.firm,L=25,RX=190,yy=25;
  function T(t,x,y2,o){P.text(String(t),x,y2,o);}
  P.setFont('helvetica','bold');P.setFontSize(16);T('Einnahmen-Überschuss-Rechnung '+y,L,yy);yy+=7;
  P.setFont('helvetica','normal');P.setFontSize(10);P.setTextColor(110,104,96);T([F.name,F.inhaber,[F.str,[F.plz,F.ort].join(' ')].filter(Boolean).join(', '),F.stnr?'Steuernr. '+F.stnr:''].filter(Boolean).join(' · '),L,yy);yy+=5;
  T('Erstellt am '+dDE(today())+' mit Fox Rechnung'+(e.ku?' · Kleinunternehmer (§ 19 UStG)':''),L,yy);yy+=12;P.setTextColor(23,19,15);
  function row(a,b,bold){P.setFont('helvetica',bold?'bold':'normal');P.setFontSize(bold?11.5:10.5);T(a,L,yy);T(b,RX,yy,{align:'right'});yy+=6.5;}
  row('Betriebseinnahmen ('+e.n+' bezahlte Rechnungen)',eur(e.einNet),true);
  if(!e.ku)row('Vereinnahmte Umsatzsteuer',eur(e.einU));
  yy+=3;row('Betriebsausgaben',eur(e.aus),true);
  Object.keys(e.byK).sort(function(a,b){return e.byK[b]-e.byK[a];}).forEach(function(k){row('   '+k,eur(e.byK[k]));});
  if(!e.ku)row('Gezahlte Vorsteuer',eur(e.vst));
  yy+=2;P.setDrawColor(23,19,15);P.line(L,yy-4,RX,yy-4);row('Gewinn',eur(e.gewinn),true);
  yy+=8;P.setFont('helvetica','bold');P.setFontSize(11);T('Einnahmen im Einzelnen',L,yy);yy+=7;P.setFontSize(9);
  var ein=D.docs.filter(function(d){return d.status==='bezahlt'&&!isOff(d.typ)&&String(d.bezahltAm||'').slice(0,4)===y;}).sort(function(a,b){return a.bezahltAm.localeCompare(b.bezahltAm);});
  function line(c){if(yy>275){P.addPage();yy=20;}P.setFont('helvetica','normal');T(c[0],L,yy);T(c[1],L+24,yy);T(String(c[2]).slice(0,48),L+58,yy);T(c[3],RX,yy,{align:'right'});yy+=5;}
  P.setTextColor(110,104,96);line(['Bezahlt am','Nr.','Kunde','Betrag']);P.setTextColor(23,19,15);
  ein.forEach(function(d){var c=calc(d);line([dDE(d.bezahltAm),d.nr,kName(kOf(d)),eur(d.bezahltBetrag!=null?d.bezahltBetrag:c.pay)]);});
  yy+=6;if(yy>260){P.addPage();yy=20;}P.setFont('helvetica','bold');P.setFontSize(11);T('Ausgaben im Einzelnen',L,yy);yy+=7;P.setFontSize(9);
  P.setTextColor(110,104,96);line(['Datum','Kategorie','Bei wem / wofür','Betrag']);P.setTextColor(23,19,15);
  D.ausgaben.filter(function(a){return String(a.datum).slice(0,4)===y;}).sort(function(a,b){return a.datum.localeCompare(b.datum);}).forEach(function(a){line([dDE(a.datum),String(a.kat||'').split(' /')[0],a.lieferant||'',eur(a.c)]);});
  return P;
}
function ausCsv(y){
  var rows=[['Datum','Bei wem / wofür','Kategorie','Brutto','Vorsteuer','Netto','Bezahlt mit','Notiz','Beleg-Datei']];
  D.ausgaben.filter(function(a){return String(a.datum).slice(0,4)===y;}).sort(function(a,b){return a.datum.localeCompare(b.datum);}).forEach(function(a){
    var zn=(ZART.filter(function(z){return z[0]===a.zart;})[0]||['',''])[1];
    rows.push([dDE(a.datum),a.lieferant||'',a.kat||'',money(a.c),money(a.vst||0),money(a.c-(a.vst||0)),zn,a.notiz||'',a.orig?a.orig.name:'']);
  });
  return '﻿'+rows.map(function(r){return r.map(function(v){v=String(v==null?'':v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(';');}).join('\r\n');
}

/* ---------- Einbindung ---------- */
window.extraViews=window.extraViews||{};
extraViews.ausgaben=renderAusgaben;
document.addEventListener('input',function(e){if(e.target.id==='ausQ'){ausQ=e.target.value;renderAusgaben();var q=$('#ausQ');q.focus();q.setSelectionRange(q.value.length,q.value.length);}});
document.addEventListener('click',async function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'aus-cam':ausPick(true,false);break;
    case 'aus-file':ausPick(false,false);break;
    case 'aus-new':ausSheet(null);break;
    case 'aus':ausSheet(b.dataset.id);break;
    case 'aus-y':ausY=b.dataset.y;renderAusgaben();break;
    case 'aus-save':if(ausEd)ausSave();break;
    case 'aus-del':if(ausEd&&ausEd.id){D.ausgaben=D.ausgaben.filter(function(x){return x.id!==ausEd.id;});store();closeSheet();render();toast('Gelöscht.');}break;
    case 'aus-attach':ausPick(false,true);break;
    case 'aus-view':if(ausEd)ausView(ausEd.a);break;
    case 'euer':euerSheet();break;
    case 'euer-pdf':{var P=euerPdf(ausY);openB64(pdfB64(P),'EÜR '+ausY+'.pdf','EÜR '+ausY,{d:null});closeSheet();break;}
    case 'euer-share':{var P2=euerPdf(ausY),b64=pdfB64(P2);try{if(R)await R.share({data:b64,name:'EÜR '+ausY+'.pdf',mime:'application/pdf',subject:'Einnahmen-Überschuss-Rechnung '+ausY,text:'',email:'',title:'Senden mit'});else webDownload(b64,'EÜR '+ausY+'.pdf','application/pdf');}catch(x){toast(errText(x));}break;}
    case 'aus-csv':exportFile(ausCsv(ausY),'Ausgaben '+ausY+'.csv','text/csv',true);break;
  }
});

window.extraHome=function(y){
  if(!D.ausgaben.length)return '';
  var e=euer(y);
  return '<button class="box" data-act="tab-aus" style="border:0;text-align:left"><div class="kpi"><span>Einnahmen '+y+' (bezahlt)</span><b>'+eur(e.einNet)+'</b></div><div class="kpi"><span>Ausgaben '+y+'</span><b>– '+eur(e.aus)+'</b></div><div class="kpi" style="border-top:1px solid var(--line);padding-top:6px"><b>Gewinn</b><b style="color:'+(e.gewinn>=0?'var(--good)':'var(--bad)')+'">'+eur(e.gewinn)+'</b></div></button>';
};
document.addEventListener('click',function(e){var b=e.target.closest('[data-act=tab-aus]');if(b)go('ausgaben');});
