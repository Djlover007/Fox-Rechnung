'use strict';
/* ================= Grundlagen ================= */
var REPO='__REPO__';
function $(s,r){return (r||document).querySelector(s);}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function ic(n){return '<svg class="i"><use href="#i-'+n+'"/></svg>';}
function load(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}}
var tT;function toast(m,ms){var t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tT);tT=setTimeout(function(){t.classList.remove('on');},ms||3800);}
function isNative(){try{return !!(window.Capacitor&&Capacitor.isNativePlatform&&Capacitor.isNativePlatform());}catch(e){return false;}}
function plug(name){if(window.DeskPlugins&&DeskPlugins[name])return DeskPlugins[name];if(!isNative())return null;try{return (Capacitor.Plugins&&Capacitor.Plugins[name])||Capacitor.registerPlugin(name);}catch(e){return null;}}
async function fetchT(url,opt,ms){var ctl=new AbortController(),t=setTimeout(function(){ctl.abort();},ms||15000);try{return await fetch(url,Object.assign({signal:ctl.signal},opt||{}));}finally{clearTimeout(t);}}
function errText(e){return String((e&&e.message)||e||'Unbekannter Fehler');}
function mb(b){if(!b)return '';return b<1048576?Math.max(1,Math.round(b/1024))+' KB':(b/1048576).toFixed(1).replace('.',',')+' MB';}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7);}
function pad(n,l){n=String(n);while(n.length<l)n='0'+n;return n;}
function iso(dt){return dt.getFullYear()+'-'+pad(dt.getMonth()+1,2)+'-'+pad(dt.getDate(),2);}
function today(){return iso(new Date());}
function addDays(s,n){var p=String(s||today()).split('-'),dt=new Date(+p[0],+p[1]-1,+p[2]);dt.setDate(dt.getDate()+(+n||0));return iso(dt);}
function dDE(s){if(!s)return '';var p=String(s).split('-');return p.length===3?p[2]+'.'+p[1]+'.'+p[0]:s;}
/* Geld immer in Cent rechnen */
function cents(eur){return Math.round((+eur||0)*100);}
function money(c){var neg=c<0;c=Math.abs(Math.round(c));var e=String(Math.floor(c/100)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');return (neg?'-':'')+e+','+pad(c%100,2);}
function eur(c){return money(c)+' €';}
function num(s){if(typeof s==='number')return s;s=String(s==null?'':s).replace(/\s|€/g,'');if(s.indexOf(',')>=0)s=s.replace(/\./g,'').replace(',','.');var n=parseFloat(s);return isFinite(n)?n:0;}
function nf(n){n=+n||0;return (Math.round(n*1000)/1000).toString().replace('.',',');}
function pf(n){return (n==null||n==='')?'':(Math.round((+n||0)*100)/100).toFixed(2).replace('.',',');}

/* ================= Daten ================= */
var DEF={ku:true,ziel:14,gueltig:30,preRE:'RE-',preAN:'AN-',ust:19,giro:true,autoPdf:true,autoUpd:true,
  introRE:'Vielen Dank für Ihren Auftrag. Hiermit stelle ich Ihnen folgende Leistungen in Rechnung:',
  outroRE:'Vielen Dank für die gute Zusammenarbeit.',
  introAN:'Vielen Dank für Ihre Anfrage. Gerne biete ich Ihnen folgende Leistungen an:',
  outroAN:'Ich freue mich auf Ihren Auftrag.',
  introAB:'Vielen Dank für Ihren Auftrag. Hiermit bestätige ich Ihnen folgende Leistungen:',outroAB:'Ich freue mich auf die Zusammenarbeit.',
  introLS:'Hiermit liefere ich Ihnen folgende Waren und Leistungen:',outroLS:'Bitte prüfen Sie die Lieferung. Die Rechnung erhalten Sie gesondert.',
  introGS:'Hiermit schreibe ich Ihnen folgende Beträge gut:',outroGS:'Der Betrag wird Ihnen auf Ihr Konto überwiesen.',
  mail:'Guten Tag,\n\nanbei erhalten Sie {beleg} {nr}.\n\nViele Grüße\n{name}'};
var D=(function(){try{if(window.__FR_DATA!==undefined)return window.__FR_DATA?JSON.parse(window.__FR_DATA):null;}catch(e){console.error(e);}return load('fr-data',null);})()||{};
D.firm=D.firm||{};D.kunden=D.kunden||[];D.artikel=D.artikel||[];D.docs=D.docs||[];D.seq=D.seq||{};
D.set=Object.assign({},DEF,D.set||{});
function persist(){var j=JSON.stringify(D);if(window.FoxStore)FoxStore.save(j);else localStorage.setItem('fr-data',j);return j.length;}
function store(){try{if(window.beforeStore)beforeStore();persist();if(window.afterStore)afterStore();return true;}catch(e){toast('Speicher voll! Logo verkleinern oder über Einstellungen › Daten eine Sicherung machen.',7000);return false;}}
var TYP={RE:'Rechnung',AN:'Angebot',ST:'Stornorechnung',AB:'Auftragsbestätigung',LS:'Lieferschein',GS:'Gutschrift'};
function isOff(t){return t==='AN'||t==='AB'||t==='LS';}
var NRL={AN:'Angebotsnr.',AB:'Auftragsnr.',LS:'Lieferscheinnr.'};
var STL={erledigt:['Erledigt','good'],gutschrift:['Gutschrift','blue'],entwurf:['Entwurf',''],offen:['Offen','blue'],ueber:['Überfällig','bad'],bezahlt:['Bezahlt','good'],storniert:['Storniert',''],storno:['Storno',''],angenommen:['Angenommen','good'],abgelehnt:['Abgelehnt','bad'],abgelaufen:['Abgelaufen','']};
function getDoc(id){for(var i=0;i<D.docs.length;i++)if(D.docs[i].id===id)return D.docs[i];return null;}
function getK(id){for(var i=0;i<D.kunden.length;i++)if(D.kunden[i].id===id)return D.kunden[i];return null;}
function getA(id){for(var i=0;i<D.artikel.length;i++)if(D.artikel[i].id===id)return D.artikel[i];return null;}
function kOf(d){return d.k||getK(d.kundeId);}
function kuOf(d){if(d.status==='entwurf')return (d.alt&&d.kuAlt!=null)?!!d.kuAlt:!!D.set.ku;return !!d.ku;}
function kName(k){return k?(k.firma||k.name||'Ohne Namen'):'';}
function due(d){return addDays(d.datum,d.ziel);}
function stat(d){
  if(d.typ==='RE'&&d.status==='offen'&&due(d)<today())return 'ueber';
  if(d.typ==='AN'&&d.status==='offen'&&addDays(d.datum,d.gueltig)<today())return 'abgelaufen';
  return d.status;
}
function pill(d){var s=STL[stat(d)]||[d.status,''];return '<span class="st '+s[1]+'">'+s[0]+'</span>';}
function calc(d){
  var ku=kuOf(d),sub=0,by={};
  (d.pos||[]).forEach(function(p){var l=Math.round((+p.m||0)*cents(p.p));sub+=l;var r=ku?0:(+p.u||0);by[r]=(by[r]||0)+l;});
  var rb=Math.max(0,Math.min(100,+d.rabatt||0)),disc=0,tax=0,groups=[];
  Object.keys(by).sort(function(a,b){return b-a;}).forEach(function(r){
    var dr=rb?Math.round(by[r]*rb/100):0,base=by[r]-dr,t=ku?0:Math.round(base*(+r)/100);disc+=dr;tax+=t;
    if(!ku)groups.push({r:+r,base:base,tax:t});
  });
  var net=sub-disc,gross=net+tax,abN=0,abG=0;
  (d.abz||[]).forEach(function(a){abN+=a.net||0;abG+=a.gross||0;});
  return {sub:sub,rb:rb,disc:disc,net:net,tax:tax,gross:gross,groups:groups,ku:ku,abz:d.abz||[],pay:gross-abG,payNet:net-abN};
}
function skontoInfo(d){var c=calc(d),p=+d.skonto||0;if(!p||d.typ!=='RE'||c.pay<=0)return null;var sk=Math.round(c.pay*p/100);return {p:p,tage:+d.skontoTage||7,bis:addDays(d.datum,+d.skontoTage||7),abzug:sk,zahl:c.pay-sk};}
function lineC(p){return Math.round((+p.m||0)*cents(p.p));}
function seqKey(typ,date){return (isOff(typ)?typ:'RE')+'-'+String(date||today()).slice(0,4);}
function fmtNr(typ,year,n){return (typ==='AN'?D.set.preAN:typ==='AB'?(D.set.preAB||'AB-'):typ==='LS'?(D.set.preLS||'LS-'):D.set.preRE)+year+'-'+pad(n,3);}
function nextNr(typ,date){
  var key=seqKey(typ,date),year=key.slice(-4),n=(D.seq[key]||0)+1;
  var used={};D.docs.forEach(function(x){if(x.nr)used[x.nr]=1;});
  while(used[fmtNr(typ,year,n)])n++;
  return {nr:fmtNr(typ,year,n),key:key,n:n};
}
function lastNrInfo(d){
  if(d.alt||!d.nr)return null;
  var key=seqKey(d.typ,d.datum),n=D.seq[key]||0;
  return n>0&&d.nr===fmtNr(isOff(d.typ)?d.typ:'RE',key.slice(-4),n)?{key:key,n:n}:null;
}
function peekNr(typ){return nextNr(typ,today()).nr;}
function docName(d){if(d.typ==='RE'&&d.abschlag)return 'Abschlagsrechnung';if(d.gs||d.typ==='GS')return 'Gutschrift';if(d.typ==='RE'&&d.abz&&d.abz.length)return 'Schlussrechnung';return d.typ==='ST'?'Stornorechnung':TYP[d.typ];}
function yearOf(d){return String(d.datum||'').slice(0,4);}
/* Umsatz zählt: fertige Rechnungen + Stornos (negativ) */
function isUms(d){return (d.typ==='RE'||d.typ==='ST')&&d.status!=='entwurf';}
function safe(s){return String(s||'').replace(/[\\\/:*?"<>|\n\r]+/g,' ').replace(/\s+/g,' ').trim().slice(0,80);}
function fileName(d,extra){var k=kOf(d);return safe((extra?extra+' ':'')+(d.nr||('Entwurf '+docName(d)))+(k?' '+kName(k):''))+'.pdf';}

/* ================= Navigation ================= */
var view=load('fr-view','home'),cur=null,back=[],docFilter='alle',docQ='',kQ='',aQ='';
if(['home','docs','kunden','artikel','ausgaben'].indexOf(view)<0)view='home';
function go(v,id){
  if(view==='edit'&&cur&&v!=='edit')cleanupDraft(cur);
  if(v==='edit'||v==='show'){if(view!=='edit'&&view!=='show')back=[view];cur=id;}
  else{back=[];try{localStorage.setItem('fr-view',JSON.stringify(v));}catch(e){}}
  view=v;render();$('#main').scrollTop=0;
}
function goBack(){var b=back.pop()||'docs';go(b);}
window.foxBack=function(){
  if($('#sheet').classList.contains('open')){closeSheet();return true;}
  if(pv||!$('#pv').hidden){closePv();return true;}
  if(view==='edit'||view==='show'){goBack();return true;}
  if(view!=='home'){go('home');return true;}
  return false;
};
function render(){
  var tab=(view==='edit'||view==='show')?'docs':view;
  $$('.bnav button').forEach(function(b){if(b.dataset.tab===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  if(view==='home')renderHome();
  else if(view==='docs')renderDocs();
  else if(view==='kunden')renderKunden();
  else if(view==='artikel')renderArtikel();
  else if(view==='edit')renderEdit();
  else if(view==='show')renderShow();
  else if(window.extraViews&&extraViews[view])extraViews[view]();
}

/* ================= Start ================= */
function firmReady(){var f=D.firm;return !!(f.name&&f.str&&f.ort);}
function renderHome(){
  var y=today().slice(0,4),t=today(),open=0,openN=0,over=0,overN=0,ums=0,paid=0,months=[0,0,0,0,0,0,0,0,0,0,0,0];
  var openList=[];
  D.docs.forEach(function(d){
    if(d.typ==='RE'&&d.status==='offen'){var g=calc(d).pay;open+=g;openN++;openList.push(d);if(due(d)<t){over+=g;overN++;}}
    if(isUms(d)&&yearOf(d)===y){var c=calc(d);ums+=c.pay;months[+d.datum.slice(5,7)-1]+=c.pay;if(d.status==='bezahlt')paid+=c.pay;}
  });
  openList.sort(function(a,b){return due(a)<due(b)?-1:1;});
  var h='<div class="view">';
  if(!firmReady())h+='<div class="note"><b>Willkommen!</b> Trag zuerst deine Firmendaten ein. Sie stehen auf jeder Rechnung.<div class="row" style="margin-top:10px"><button class="btn pri sm" data-act="set-firm">Firmendaten eintragen</button></div></div>';
  h+='<div class="newrow"><button class="btn pri" data-act="new" data-t="RE">'+ic('plus')+'Neue Rechnung</button><button class="btn" data-act="new" data-t="AN">'+ic('plus')+'Angebot</button></div>';
  h+='<div class="tiles">'+
    '<button class="tile" data-act="filter" data-f="offen"><small>Offen ('+openN+')</small><b>'+eur(open)+'</b></button>'+
    '<button class="tile'+(overN?' warn':'')+'" data-act="filter" data-f="ueber"><small>Überfällig ('+overN+')</small><b>'+eur(over)+'</b></button>'+
    '<div class="tile"><small>Umsatz '+y+'</small><b>'+eur(ums)+'</b></div>'+
    '<div class="tile ok"><small>Bezahlt '+y+'</small><b>'+eur(paid)+'</b></div></div>';
  if(D.set.ku){
    var lim=2500000,pc=Math.min(100,Math.round(ums/lim*100));
    h+='<div class="box"><div class="kpi"><b>Kleinunternehmer-Grenze '+y+'</b><small class="hint">'+pc+' %</small></div>'+
      '<div class="prog"><i style="width:'+pc+'%;'+(pc>=90?'background:var(--bad)':'')+'"></i></div>'+
      '<p class="hint">'+eur(ums)+' von 25.000 €. Bleibst du '+y+' darunter, darfst du '+(+y+1)+' Kleinunternehmer bleiben. Bei über 100.000 € im laufenden Jahr endet die Regel sofort. Im Zweifel frag deinen Steuerberater.</p></div>';
  }
  if(window.extraHome)h+=extraHome(y);
  var mx=Math.max.apply(null,months.concat([1]));
  h+='<div class="box"><p class="lbl" style="margin:0">Umsatz pro Monat '+y+'</p><div><div class="bars">'+months.map(function(m){return '<i class="'+(m>0?'':'zero')+'" style="height:'+Math.max(3,Math.round(Math.max(0,m)/mx*90))+'px" title="'+eur(m)+'"></i>';}).join('')+'</div>'+
    '<div class="blbl">'+'JFMAMJJASOND'.split('').map(function(c){return '<span>'+c+'</span>';}).join('')+'</div></div></div>';
  if(openList.length){h+='<p class="lbl" style="margin:4px 0 -6px">Offene Rechnungen</p><div class="list">'+openList.slice(0,6).map(docRow).join('')+'</div>';}
  else if(!D.docs.length)h+='<div class="empty"><svg viewBox="0 0 112 108"><use href="#fox"/></svg><div>Noch keine Belege. Tippe auf <b>Neue Rechnung</b>.</div></div>';
  $('#main').innerHTML=h+'</div>';
}
function docRow(d){
  var k=kOf(d),c=calc(d),s=stat(d),sub=dDE(d.datum);
  if(d.typ==='RE'&&d.status==='offen')sub+=' · fällig '+dDE(due(d));
  return '<button class="drow" data-act="open" data-id="'+d.id+'"><div class="tx"><b>'+esc(kName(k)||'Kein Kunde')+'</b><small>'+esc((d.nr||'Entwurf')+' · '+docName(d))+'</small><small>'+sub+'</small></div>'+
    '<div class="am"><b'+(s==='ueber'?' style="color:var(--bad)"':'')+'>'+eur(c.pay)+'</b>'+pill(d)+'</div></button>';
}

/* ================= Belege ================= */
var FIL=[['alle','Alle'],['entwurf','Entwürfe'],['offen','Offen'],['ueber','Überfällig'],['bezahlt','Bezahlt'],['AN','Angebote'],['AB','Aufträge'],['LS','Lieferscheine'],['ST','Storno/Gutschrift']];
function docMatch(d){
  var s=stat(d);
  if(docFilter==='entwurf'&&d.status!=='entwurf')return false;
  if(docFilter==='offen'&&!(d.typ==='RE'&&(s==='offen'||s==='ueber')))return false;
  if(docFilter==='ueber'&&s!=='ueber')return false;
  if(docFilter==='bezahlt'&&s!=='bezahlt')return false;
  if(isOff(docFilter)&&d.typ!==docFilter)return false;
  if(docFilter==='ST'&&!(d.typ==='ST'||d.status==='storniert'))return false;
  if(docQ){var k=kOf(d),q=docQ.toLowerCase();if(((d.nr||'')+' '+kName(k)+' '+(d.betreff||'')+' '+(d.pos||[]).map(function(p){return p.t;}).join(' ')).toLowerCase().indexOf(q)<0)return false;}
  return true;
}
function renderDocs(){
  var list=D.docs.filter(docMatch).sort(function(a,b){return (b.datum||'').localeCompare(a.datum||'')||(b.nr||'~').localeCompare(a.nr||'~');});
  var sum=0;list.forEach(function(d){if(!isOff(d.typ)||docFilter===d.typ)sum+=calc(d).pay;});
  var h='<div class="view"><div class="newrow"><button class="btn pri" data-act="new" data-t="RE">'+ic('plus')+'Neue Rechnung</button><button class="btn" data-act="new" data-t="AN">'+ic('plus')+'Angebot</button></div>'+
    '<div class="row"><button class="btn sm" data-act="ocr-start">'+ic('eye')+'PDF einlesen</button><button class="btn sm" data-act="new-alt">'+ic('undo')+'Nachtragen</button><button class="btn sm" data-act="imp-start">'+ic('down')+'Importieren</button><button class="btn sm" data-act="bk-start">'+ic('check')+'Kontoauszug abgleichen</button><button class="btn sm" data-act="pp-view">💳 PayPal</button><button class="btn sm" data-act="vg-view">🎟️ viagogo</button></div>'+
    '<p class="hint deskonly">Tipp: PDF-Rechnungen einfach ins Fenster ziehen (z. B. Gmail-Anhang erst auf den Desktop ziehen, dann hierher).</p>'+
    '<div class="srch">'+ic('search')+'<input type="search" id="docQ" placeholder="Suchen: Nummer, Kunde, Leistung" value="'+esc(docQ)+'"></div>'+
    '<div class="chips scroll">'+FIL.map(function(f){return '<button class="chip" data-act="filter" data-f="'+f[0]+'" aria-pressed="'+(docFilter===f[0])+'">'+f[1]+'</button>';}).join('')+'</div>';
  h+='<div id="docList">'+docListHtml(list,sum)+'</div></div>';
  $('#main').innerHTML=h;
}
function docListHtml(list,sum){
  if(!list.length)return '<div class="empty">'+ic('doc')+'<div>Keine Belege gefunden.</div></div>';
  return '<p class="hint" style="margin-bottom:8px">'+list.length+' Beleg'+(list.length===1?'':'e')+(docFilter!=='alle'?' · zusammen '+eur(sum):'')+'</p><div class="list">'+list.map(docRow).join('')+'</div>';
}

/* ================= Kunden ================= */
function kUms(id){var s=0;D.docs.forEach(function(d){if(isUms(d)&&(d.kundeId===id))s+=calc(d).pay;});return s;}
function renderKunden(){
  var q=kQ.toLowerCase(),list=D.kunden.filter(function(k){return !q||[k.firma,k.name,k.ort,k.nr,k.email].join(' ').toLowerCase().indexOf(q)>=0;})
    .sort(function(a,b){return kName(a).localeCompare(kName(b),'de');});
  var h='<div class="view"><button class="btn pri wide" data-act="kunde-new">'+ic('plus')+'Neuer Kunde</button>'+
    (D.kunden.length>4?'<div class="srch">'+ic('search')+'<input type="search" id="kQ" placeholder="Kunden suchen" value="'+esc(kQ)+'"></div>':'')+'<div class="list" id="kList">';
  if(!list.length)h+='<div class="empty">'+ic('users')+'<div>'+(D.kunden.length?'Kein Kunde gefunden.':'Noch keine Kunden. Leg deinen ersten Kunden an.')+'</div></div>';
  list.forEach(function(k){
    h+='<button class="drow" data-act="kunde" data-id="'+k.id+'"><div class="tx"><b>'+esc(kName(k))+'</b><small>'+esc([k.nr,k.firma&&k.name?k.name:'',[k.plz,k.ort].join(' ').trim()].filter(Boolean).join(' · '))+'</small></div><div class="am"><b>'+eur(kUms(k.id))+'</b><small class="hint">Umsatz</small></div></button>';
  });
  $('#main').innerHTML=h+'</div></div>';
}
var KF=[['firma','Firma','text','z. B. Müller GmbH (leer bei Privatperson)'],['name','Name / Ansprechpartner','text','Vor- und Nachname'],['str','Straße und Hausnummer','text',''],['plz','PLZ','text',''],['ort','Ort','text',''],['land','Land','text','Deutschland'],['email','E-Mail','email','für den Versand der Rechnung'],['tel','Telefon','tel',''],['ustid','USt-IdNr. des Kunden','text','nur bei Firmen im EU-Ausland nötig'],['leitweg','Leitweg-ID','text','nur bei Behörden (für E-Rechnung)'],['notiz','Notiz','text','nur für dich']];
function field(f,val,attr){
  return '<label class="fl"><span>'+f[1]+'</span><input type="'+f[2]+'" '+attr+'="'+f[0]+'" value="'+esc(val==null?'':val)+'" placeholder="'+esc(f[3]||'')+'"'+(f[2]==='email'?' autocapitalize="off"':'')+'></label>';
}
var kAfter=null;
function kundeSheet(id,after){
  kAfter=after||null;
  var k=id?getK(id):{};if(!k)return;
  var used=id&&D.docs.some(function(d){return d.kundeId===id;});
  var h='<h3>'+(id?'Kunde bearbeiten':'Neuer Kunde')+'</h3>'+(k.nr?'<p class="hint">Kundennummer '+esc(k.nr)+'</p>':'')+'<div class="srow">';
  KF.forEach(function(f,i){
    if(f[0]==='plz'){h+='<div class="g2" style="grid-template-columns:1fr 2fr">'+field(f,k.plz,'data-k')+field(KF[i+1],k.ort,'data-k')+'</div>';return;}
    if(f[0]==='ort')return;
    h+=field(f,k[f[0]],'data-k');
  });
  h+='<label class="fl"><span>Sprache der Belege</span><select data-k="sprache"><option value="">Deutsch</option><option value="en"'+(k.sprache==='en'?' selected':'')+'>Englisch</option></select></label>';
  h+='</div><button class="btn pri wide" data-act="kunde-save" data-id="'+(id||'')+'">'+ic('check')+'Speichern</button>';
  if(id&&!kAfter)h+='<button class="btn wide" data-act="new" data-t="RE" data-k="'+id+'">'+ic('plus')+'Rechnung für diesen Kunden</button>';
  if(id&&!used)h+='<button class="lnk" data-act="kunde-del" data-id="'+id+'">Kunde löschen</button>';
  else if(id)h+='<p class="hint" style="text-align:center">Kunden mit Belegen bleiben gespeichert. Fertige Rechnungen behalten die Adresse von damals.</p>';
  openSheet(h);
}
function kundeSave(id){
  var k=id?getK(id):{id:uid()};
  $$('[data-k]',$('#sheet')).forEach(function(el){if(el.tagName==='INPUT'||el.tagName==='SELECT')k[el.dataset.k]=el.value.trim();});
  if(!k.firma&&!k.name){toast('Bitte Firma oder Name eintragen.');return;}
  if(!id){D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;D.kunden.push(k);}
  store();closeSheet();toast('Kunde gespeichert.');
  if(kAfter){var d=getDoc(kAfter);if(d){d.kundeId=k.id;store();}kAfter=null;render();return;}
  render();
}

/* ================= Artikel ================= */
function renderArtikel(){
  var q=aQ.toLowerCase(),list=D.artikel.filter(function(a){return !q||(a.name+' '+(a.beschr||'')).toLowerCase().indexOf(q)>=0;}).sort(function(a,b){return a.name.localeCompare(b.name,'de');});
  var h='<div class="view"><button class="btn pri wide" data-act="art-new">'+ic('plus')+'Neuer Artikel / Leistung</button>'+
    '<p class="hint">Häufige Leistungen hier speichern, dann fügst du sie in der Rechnung mit einem Tipp ein.</p>'+
    (D.artikel.length>4?'<div class="srch">'+ic('search')+'<input type="search" id="aQ" placeholder="Artikel suchen" value="'+esc(aQ)+'"></div>':'')+'<div class="list">';
  if(!list.length)h+='<div class="empty">'+ic('box')+'<div>'+(D.artikel.length?'Nichts gefunden.':'Noch keine Artikel.')+'</div></div>';
  list.forEach(function(a){h+='<button class="drow" data-act="art" data-id="'+a.id+'"><div class="tx"><b>'+esc(a.name)+'</b><small>'+esc(a.beschr||'')+'</small></div><div class="am"><b>'+eur(cents(a.preis))+'</b><small class="hint">pro '+esc(a.einheit||'Stück')+'</small></div></button>';});
  $('#main').innerHTML=h+'</div></div>';
}
function artSheet(id){
  var a=id?getA(id):{einheit:'Stück',ust:D.set.ust};if(!a)return;
  openSheet('<h3>'+(id?'Artikel bearbeiten':'Neuer Artikel')+'</h3><div class="srow">'+
    '<label class="fl"><span>Bezeichnung</span><input type="text" data-a="name" value="'+esc(a.name||'')+'" placeholder="z. B. Arbeitsstunde"></label>'+
    '<label class="fl"><span>Beschreibung</span><textarea data-a="beschr" placeholder="optional, erscheint unter der Bezeichnung">'+esc(a.beschr||'')+'</textarea></label>'+
    '<div class="g2"><label class="fl"><span>Preis in €'+(D.set.ku?'':' (netto)')+'</span><input type="text" inputmode="decimal" data-a="preis" value="'+pf(a.preis)+'" placeholder="0,00"></label>'+
    '<label class="fl"><span>Einheit</span><input type="text" list="units" data-a="einheit" value="'+esc(a.einheit||'')+'"></label></div>'+
    (D.set.ku?'':'<label class="fl"><span>Umsatzsteuer</span>'+ustSelect(a.ust,'data-a="ust"')+'</label>')+
    '</div><button class="btn pri wide" data-act="art-save" data-id="'+(id||'')+'">'+ic('check')+'Speichern</button>'+
    (id?'<button class="lnk" data-act="art-del" data-id="'+id+'">Artikel löschen</button>':''));
}
function ustSelect(v,attr){v=v==null?D.set.ust:+v;return '<select '+attr+'>'+[19,7,0].map(function(r){return '<option value="'+r+'"'+(v===r?' selected':'')+'>'+r+' %</option>';}).join('')+'</select>';}
function artSave(id){
  var a=id?getA(id):{id:uid()};
  $$('[data-a]',$('#sheet')).forEach(function(el){var k=el.dataset.a;a[k]=k==='preis'?num(el.value):k==='ust'?+el.value:el.value.trim();});
  if(!a.name){toast('Bitte eine Bezeichnung eintragen.');return;}
  if(!id)D.artikel.push(a);
  store();closeSheet();render();toast('Artikel gespeichert.');
}

/* ================= Beleg bearbeiten (Entwurf) ================= */
function newDoc(typ,kundeId,alt){
  var d={id:uid(),typ:typ,status:'entwurf',kundeId:kundeId||'',datum:today(),leistung:today(),leistungBis:'',ziel:+D.set.ziel,gueltig:+D.set.gueltig,betreff:'',
    intro:D.set['intro'+typ]||'',outro:D.set['outro'+typ]||'',pos:[{t:'',d:'',m:1,e:'Stück',p:0,u:+D.set.ust}],created:Date.now()};
  if(alt){d.alt=true;d.nr='';d.datum='';d.leistung='';d.intro='';d.outro='';d.bezahltAm='';d.kuAlt=!!D.set.ku;d.pos[0].e='Pauschal';}
  D.docs.unshift(d);store();closeSheet();go('edit',d.id);
}
function isEmptyDraft(d){return d&&d.status==='entwurf'&&!d.kundeId&&!d.nr&&!d.orig&&!(d.pos||[]).some(function(p){return p.t||cents(p.p);});}
function cleanupDraft(id){var d=getDoc(id);if(isEmptyDraft(d)){D.docs.splice(D.docs.indexOf(d),1);store();}}
function renderEdit(){
  var d=getDoc(cur);if(!d){go('docs');return;}
  if(d.status!=='entwurf'){view='show';renderShow();return;}
  if(d.alt){renderEditAlt(d);return;}
  var k=kOf(d),ku=kuOf(d);
  var h='<div class="view f"><div class="topbar"><button class="ib" data-act="back" aria-label="Zurück">'+ic('back')+'</button><h2>'+docName(d)+' <small class="hint" style="font-weight:600">Entwurf</small></h2></div>';
  if(d.typ!=='ST')h+='<div class="chips scroll">'+[['RE','Rechnung'],['AN','Angebot'],['AB','Auftragsbest.'],['LS','Lieferschein'],['GS','Gutschrift']].map(function(t){return '<button class="chip" data-act="etyp" data-t="'+t[0]+'" aria-pressed="'+(d.typ===t[0])+'">'+t[1]+'</button>';}).join('')+'</div>';
  h+='<div class="box"><p class="lbl" style="margin:0">Kunde</p>';
  if(k)h+='<div class="kbox"><div class="tx"><b>'+esc(kName(k))+'</b><small>'+esc([k.firma?k.name:'',k.str,[k.plz,k.ort].join(' ').trim()].filter(Boolean).join(', '))+'</small></div><button class="btn sm" data-act="pickk">Ändern</button></div>';
  else h+='<button class="btn pri wide" data-act="pickk">'+ic('users')+'Kunde wählen</button>';
  h+='</div><div class="box"><div class="g2"><label class="fl"><span>'+({AN:'Angebotsdatum',AB:'Datum',LS:'Datum',GS:'Datum'}[d.typ]||'Rechnungsdatum')+'</span><input type="date" data-f="datum" value="'+esc(d.datum)+'"></label>';
  if(d.typ==='AN')h+='<label class="fl"><span>Gültig (Tage)</span><input type="number" inputmode="numeric" min="0" data-f="gueltig" value="'+esc(d.gueltig)+'"></label></div>';
  else if(d.typ==='AB'||d.typ==='LS'||d.typ==='GS')h+='<span></span></div><div class="g2"><label class="fl"><span>'+(d.typ==='LS'?'Lieferdatum':'Ausführung')+'</span><input type="date" data-f="leistung" value="'+esc(d.leistung)+'"></label><label class="fl"><span>bis (optional)</span><input type="date" data-f="leistungBis" value="'+esc(d.leistungBis||'')+'"></label></div>';
  else h+='<label class="fl"><span>Zahlungsziel (Tage)</span><input type="number" inputmode="numeric" min="0" data-f="ziel" value="'+esc(d.ziel)+'"></label></div>'+
    '<div class="g2"><label class="fl"><span>Leistungsdatum</span><input type="date" data-f="leistung" value="'+esc(d.leistung)+'"></label><label class="fl"><span>bis (bei Zeitraum)</span><input type="date" data-f="leistungBis" value="'+esc(d.leistungBis||'')+'"></label></div>';
  h+='<label class="fl"><span>Betreff (optional)</span><input type="text" data-f="betreff" value="'+esc(d.betreff||'')+'" placeholder="z. B. Gartenarbeiten Mai"></label>'+
    '<label class="fl"><span>Text oben</span><textarea data-f="intro">'+esc(d.intro||'')+'</textarea></label></div>';
  h+='<p class="lbl" style="margin:4px 0 -6px">Positionen</p><div class="list" id="posList">'+d.pos.map(function(p,i){return posHtml(p,i,ku,d.pos.length);}).join('')+'</div>'+
    '<div class="g2"><button class="btn" data-act="padd">'+ic('plus')+'Position</button><button class="btn" data-act="pickart">'+ic('box')+'Aus Artikeln</button></div>';
  h+='<div class="box"><label class="fl"><span>Text unten</span><textarea data-f="outro">'+esc(d.outro||'')+'</textarea></label></div>';
  h+=extrasBox(d);
  h+='<div class="box"><div class="sum" id="sum">'+sumHtml(d)+'</div></div>';
  h+='<div class="g2"><button class="btn" data-act="preview">'+ic('eye')+'Vorschau</button><button class="btn pri" data-act="finish">'+ic('check')+'Fertigstellen</button></div>'+
    '<p class="hint" style="text-align:center">Wird automatisch gespeichert.</p><button class="lnk" data-act="ddel">Entwurf löschen</button></div>';
  $('#main').innerHTML=h;
}
function kundeBox(k){
  var h='<div class="box"><p class="lbl" style="margin:0">Kunde</p>';
  if(k)h+='<div class="kbox"><div class="tx"><b>'+esc(kName(k))+'</b><small>'+esc([k.firma?k.name:'',k.str,[k.plz,k.ort].join(' ').trim()].filter(Boolean).join(', '))+'</small></div><button class="btn sm" data-act="pickk">Ändern</button></div>';
  else h+='<button class="btn pri wide" data-act="pickk">'+ic('users')+'Kunde wählen</button>';
  return h+'</div>';
}
/* Alte Rechnung nachtragen: Nummer und Daten wie auf dem Original */
function renderEditAlt(d){
  var k=kOf(d),ku=kuOf(d);
  var h='<div class="view f"><div class="topbar"><button class="ib" data-act="back" aria-label="Zurück">'+ic('back')+'</button><h2>Alte Rechnung nachtragen</h2></div>'+
    (d.ocr?'<div class="note'+(d.ocr.miss.length||d.ocr.dup?' bad':'')+'"><b>Automatisch aus der Datei erkannt.</b> Bitte kurz mit dem Original vergleichen'+(d.orig?' (unten „Ansehen“)':'')+'.'+
      (d.ocr.miss.length?'<br>Nicht gefunden: '+esc(d.ocr.miss.join(', '))+'.':'')+(d.ocr.dup?'<br>Achtung: Die Nummer '+esc(d.nr)+' gibt es schon.':'')+
      (d.ocr.gross!=null&&Math.abs(cents(d.ocr.gross)-calc(d).gross)>1?'<br>Auf dem Original steht als Gesamtbetrag '+eur(cents(d.ocr.gross))+'.':'')+'</div>':
    '<p class="hint">Übertrag die Angaben so, wie sie auf deiner alten Rechnung stehen. Es reicht eine Position mit dem Gesamtbetrag.</p>')+kundeBox(k);
  h+='<div class="box"><div class="g2"><label class="fl"><span>Rechnungsnummer</span><input type="text" data-f="nr" value="'+esc(d.nr||'')+'" placeholder="wie auf dem Original"></label>'+
    '<label class="fl"><span>Rechnungsdatum</span><input type="date" data-f="datum" value="'+esc(d.datum||'')+'"></label></div>'+
    '<div class="g2"><label class="fl"><span>Leistungsdatum</span><input type="date" data-f="leistung" value="'+esc(d.leistung||'')+'"></label>'+
    '<label class="fl"><span>Bezahlt am</span><input type="date" data-f="bezahltAm" value="'+esc(d.bezahltAm||'')+'"></label></div>'+
    '<small class="hint">„Bezahlt am“ leer lassen, wenn die Rechnung noch offen ist.</small>'+
    '<div class="srow line" style="padding:6px 0;background:none"><div><b>Ohne Umsatzsteuer</b><br><small>Kleinunternehmer (§ 19 UStG) zu der Zeit</small></div><input type="checkbox" class="sw" data-act="altku"'+(ku?' checked':'')+' aria-label="Ohne Umsatzsteuer"></div></div>';
  h+='<p class="lbl" style="margin:4px 0 -6px">Positionen</p><div class="list" id="posList">'+d.pos.map(function(p,i){return posHtml(p,i,ku,d.pos.length);}).join('')+'</div>'+
    '<div class="g2"><button class="btn" data-act="padd">'+ic('plus')+'Position</button><button class="btn" data-act="pickart">'+ic('box')+'Aus Artikeln</button></div>';
  h+='<div class="box"><div class="sum" id="sum">'+sumHtml(d)+'</div></div>';
  h+='<div class="box"><p class="lbl" style="margin:0">Original-PDF</p>'+(d.orig?'<div class="kbox"><div class="tx"><b>'+esc(d.orig.name)+'</b><small>gespeichert unter '+esc(d.orig.path||'Download › Fox Rechnung')+'</small></div><button class="btn sm" data-act="origview">Ansehen</button></div>':'<small class="hint">Optional: Häng das PDF der alten Rechnung an. Es wird unter Download › Fox Rechnung › Jahr abgelegt.</small>')+
    '<button class="btn wide" data-act="origpick">'+ic('plus')+(d.orig?'Anderes PDF wählen':'PDF anhängen')+'</button></div>';
  h+='<button class="btn pri wide" data-act="finish">'+ic('check')+'Speichern</button><p class="hint" style="text-align:center">Wird automatisch als Entwurf gespeichert.</p><button class="lnk" data-act="ddel">Verwerfen</button></div>';
  $('#main').innerHTML=h;
}
function extrasBox(d){
  var h='<div class="box"><p class="lbl" style="margin:0">Rabatt'+(d.typ==='RE'?', Skonto, Anzahlung':'')+'</p>'+
    '<div class="g'+(d.typ==='RE'?'3':'2')+'"><label class="fl"><span>Rabatt %</span><input type="text" inputmode="decimal" data-f="rabatt" value="'+(d.rabatt?String(d.rabatt).replace('.',','):'')+'" placeholder="0"></label>';
  if(d.typ==='RE')h+='<label class="fl"><span>Skonto %</span><input type="text" inputmode="decimal" data-f="skonto" value="'+(d.skonto?String(d.skonto).replace('.',','):'')+'" placeholder="0"></label><label class="fl"><span>Skonto Tage</span><input type="number" inputmode="numeric" data-f="skontoTage" value="'+(d.skontoTage||7)+'"></label>';
  h+='</div>';
  if(d.typ==='RE'){
    h+='<div class="srow line" style="padding:4px 0;background:none"><div><b>Abschlagsrechnung</b><br><small>Anzahlung, wird später mit der Schlussrechnung verrechnet</small></div><input type="checkbox" class="sw" data-act="abschlag"'+(d.abschlag?' checked':'')+'></div>';
    (d.abz||[]).forEach(function(a,i){h+='<div class="kpi"><span>abzgl. Abschlag '+esc(a.nr)+'</span><span>– '+eur(a.gross)+' <button class="ib sm" data-act="abz-del" data-i="'+i+'" aria-label="Entfernen">'+ic('x')+'</button></span></div>';});
    if(!d.abschlag&&abschlaegeFor(d).length)h+='<button class="btn sm" data-act="abz-pick">'+ic('plus')+'Abschläge abziehen (Schlussrechnung)</button>';
  }
  return h+'</div>';
}
function abschlaegeFor(d){
  var used={};D.docs.forEach(function(x){if(x!==d)(x.abz||[]).forEach(function(a){used[a.id]=1;});});
  (d.abz||[]).forEach(function(a){used[a.id]=1;});
  return D.docs.filter(function(x){return x.abschlag&&x.typ==='RE'&&x.status!=='entwurf'&&x.status!=='storniert'&&x.kundeId===d.kundeId&&!used[x.id];});
}
function posHtml(p,i,ku,n){
  return '<div class="pos" data-i="'+i+'"><div class="ph"><b>Position '+(i+1)+'</b>'+
    (i>0?'<button class="ib sm" data-act="pup" data-i="'+i+'" aria-label="Nach oben">'+ic('up')+'</button>':'')+
    (n>1?'<button class="ib sm" data-act="pdel" data-i="'+i+'" aria-label="Position löschen">'+ic('trash')+'</button>':'')+'</div>'+
    '<input type="text" data-p="t" data-i="'+i+'" value="'+esc(p.t)+'" placeholder="Leistung / Artikel">'+
    '<textarea data-p="d" data-i="'+i+'" placeholder="Beschreibung (optional)" style="min-height:52px">'+esc(p.d||'')+'</textarea>'+
    '<div class="g3"><label class="fl"><span>Menge</span><input type="text" inputmode="decimal" data-p="m" data-i="'+i+'" value="'+nf(p.m)+'"></label>'+
    '<label class="fl"><span>Einheit</span><input type="text" list="units" data-p="e" data-i="'+i+'" value="'+esc(p.e||'')+'"></label>'+
    '<label class="fl"><span>Preis €'+(ku?'':' netto')+'</span><input type="text" inputmode="decimal" data-p="p" data-i="'+i+'" value="'+(cents(p.p)?pf(p.p):'')+'" placeholder="0,00"></label></div>'+
    '<div class="row" style="justify-content:space-between">'+(ku?'<span></span>':'<label class="row" style="gap:6px;flex:none"><small class="hint">USt.</small>'+ustSelect(p.u,'data-p="u" data-i="'+i+'" style="width:96px;height:38px"')+'</label>')+
    '<span class="lt" id="lt'+i+'">'+eur(lineC(p))+'</span></div></div>';
}
function sumHtml(d){
  var c=calc(d),h='';
  if(c.disc)h+='<div><span>Zwischensumme</span><span>'+eur(c.sub)+'</span></div><div><span>Rabatt '+String(c.rb).replace('.',',')+' %</span><span>– '+eur(c.disc)+'</span></div>';
  if(!c.ku){h+='<div><span>Netto</span><span>'+eur(c.net)+'</span></div>';c.groups.forEach(function(g){h+='<div><span>USt. '+g.r+' %</span><span>'+eur(g.tax)+'</span></div>';});}
  h+='<div class="tot"><span>Gesamt</span><span>'+eur(c.gross)+'</span></div>';
  c.abz.forEach(function(a){h+='<div><span>abzgl. Abschlag '+esc(a.nr)+'</span><span>– '+eur(a.gross)+'</span></div>';});
  if(c.abz.length)h+='<div class="tot"><span>Noch zu zahlen</span><span>'+eur(c.pay)+'</span></div>';
  if(c.ku)h+='<small>Ohne Umsatzsteuer (Kleinunternehmer, § 19 UStG)</small>';
  var sk=skontoInfo(d);if(sk)h+='<small>Bei Zahlung bis '+dDE(sk.bis)+': '+String(sk.p).replace('.',',')+' % Skonto, dann '+eur(sk.zahl)+'</small>';
  return h;
}
var saveT;function saveSoon(){clearTimeout(saveT);saveT=setTimeout(store,400);}
document.addEventListener('input',function(e){
  var el=e.target;
  if(el.id==='docQ'){docQ=el.value;var list=D.docs.filter(docMatch).sort(function(a,b){return (b.datum||'').localeCompare(a.datum||'');}),s=0;list.forEach(function(d){s+=calc(d).pay;});$('#docList').innerHTML=docListHtml(list,s);return;}
  if(el.id==='kQ'){kQ=el.value;renderKunden();var q=$('#kQ');q.focus();q.setSelectionRange(q.value.length,q.value.length);return;}
  if(el.id==='aQ'){aQ=el.value;renderArtikel();var q2=$('#aQ');q2.focus();q2.setSelectionRange(q2.value.length,q2.value.length);return;}
  if(el.id==='pickQ'){pickFilter(el.value);return;}
  if(view!=='edit')return;
  var d=getDoc(cur);if(!d||d.status!=='entwurf')return;
  if(el.dataset.f){var f=el.dataset.f;d[f]=(f==='ziel'||f==='gueltig'||f==='skontoTage')?Math.max(0,parseInt(el.value,10)||0):(f==='rabatt'||f==='skonto')?Math.max(0,Math.min(100,num(el.value))):el.value;if(f==='rabatt'||f==='skonto'||f==='skontoTage')$('#sum').innerHTML=sumHtml(d);saveSoon();return;}
  if(el.dataset.p){var p=d.pos[+el.dataset.i];if(!p)return;var k=el.dataset.p;
    p[k]=(k==='m'||k==='p')?num(el.value):k==='u'?+el.value:el.value;
    var lt=$('#lt'+el.dataset.i);if(lt)lt.textContent=eur(lineC(p));
    $('#sum').innerHTML=sumHtml(d);saveSoon();}
});
document.addEventListener('change',function(e){if(e.target.dataset&&e.target.dataset.p==='u'){e.target.dispatchEvent(new Event('input',{bubbles:true}));}});

/* Auswahl-Blätter */
var pickMode='';
function pickKunde(){
  pickMode='k';
  openSheet('<h3>Kunde wählen</h3><button class="btn pri wide" data-act="kunde-new-for">'+ic('plus')+'Neuer Kunde</button>'+
    (D.kunden.length>5?'<div class="srch">'+ic('search')+'<input type="search" id="pickQ" placeholder="Suchen"></div>':'')+'<div class="list" id="pickList"></div>');
  pickFilter('');
}
function pickArtikel(){
  if(!D.artikel.length){toast('Noch keine Artikel. Leg sie unter „Artikel“ an.');return;}
  pickMode='a';
  openSheet('<h3>Artikel einfügen</h3>'+(D.artikel.length>5?'<div class="srch">'+ic('search')+'<input type="search" id="pickQ" placeholder="Suchen"></div>':'')+'<div class="list" id="pickList"></div>');
  pickFilter('');
}
function pickFilter(q){
  q=String(q||'').toLowerCase();var h='';
  if(pickMode==='k')D.kunden.slice().sort(function(a,b){return kName(a).localeCompare(kName(b),'de');}).forEach(function(k){
    if(q&&[k.firma,k.name,k.ort,k.nr].join(' ').toLowerCase().indexOf(q)<0)return;
    h+='<button class="drow" data-act="setk" data-id="'+k.id+'"><div class="tx"><b>'+esc(kName(k))+'</b><small>'+esc([k.nr,k.ort].filter(Boolean).join(' · '))+'</small></div></button>';});
  else D.artikel.slice().sort(function(a,b){return a.name.localeCompare(b.name,'de');}).forEach(function(a){
    if(q&&(a.name+' '+(a.beschr||'')).toLowerCase().indexOf(q)<0)return;
    h+='<button class="drow" data-act="seta" data-id="'+a.id+'"><div class="tx"><b>'+esc(a.name)+'</b><small>'+esc(a.beschr||'')+'</small></div><div class="am"><b>'+eur(cents(a.preis))+'</b></div></button>';});
  $('#pickList').innerHTML=h||'<p class="hint">Nichts gefunden.</p>';
}

/* Fertigstellen */
function checkDoc(d){
  var miss=[];var f=D.firm;
  if(d.alt){
    var nr=String(d.nr||'').trim();
    if(!nr)miss.push('die Rechnungsnummer');
    else if(D.docs.some(function(x){return x!==d&&x.nr===nr&&x.status!=='entwurf';}))miss.push('eine andere Rechnungsnummer – '+nr+' gibt es schon');
    if(!d.kundeId||!getK(d.kundeId))miss.push('einen Kunden');
    if(!d.datum)miss.push('das Rechnungsdatum');
    if(!d.pos.some(function(p){return p.t&&(+p.m);}))miss.push('mindestens eine Position mit Bezeichnung');
    return miss;
  }
  if(!f.name||!f.str||!f.plz||!f.ort)miss.push('deine Firmendaten (Name und Adresse)');
  if(!isOff(d.typ)&&!f.stnr&&!f.ustid)miss.push('deine Steuernummer oder USt-IdNr. (Pflicht auf Rechnungen)');
  if(!d.kundeId||!getK(d.kundeId))miss.push('einen Kunden');
  if(!d.datum)miss.push('das Datum');
  if(!d.pos.some(function(p){return p.t&&(+p.m);}))miss.push('mindestens eine Position mit Bezeichnung und Menge');
  if(d.pos.some(function(p){return !p.t&&cents(p.p);}))miss.push('eine Bezeichnung für jede Position mit Preis');
  return miss;
}
function finishSheet(){
  var d=getDoc(cur);if(!d)return;
  var miss=checkDoc(d);
  if(miss.length){
    var needFirm=miss.some(function(m){return /Firmendaten|Steuernummer/.test(m);});
    openSheet('<h3>Da fehlt noch etwas</h3><div class="srow"><small style="color:var(--fg)">Bitte ergänze:</small><ul style="margin:0;padding-left:20px">'+miss.map(function(m){return '<li>'+esc(m)+'</li>';}).join('')+'</ul></div>'+
      (needFirm?'<button class="btn pri wide" data-act="set-firm">Firmendaten öffnen</button>':'')+'<button class="btn wide" data-act="close">OK</button>');
    return;
  }
  if(d.alt){finishDoc();return;}
  var n=nextNr(d.typ,d.datum),c=calc(d);
  openSheet('<h3>'+docName(d)+' fertigstellen?</h3><div class="srow"><b>'+esc(n.nr)+' · '+eur(c.pay)+'</b><small>'+esc(kName(getK(d.kundeId)))+'</small></div>'+
    (isOff(d.typ)?'<p class="hint">'+(d.typ==='AN'?'Das Angebot':d.typ==='AB'?'Die Auftragsbestätigung':'Der Lieferschein')+' bekommt seine Nummer. Später kannst du daraus mit einem Tipp eine Rechnung machen.</p>':
    '<p class="hint">Die Rechnung bekommt die nächste Nummer und lässt sich danach <b>nicht mehr ändern</b> – so verlangt es das Finanzamt. Fehler korrigierst du mit „Stornieren“ und einer neuen Rechnung.</p>')+
    (D.set.autoPdf?'<p class="hint">Das PDF wird automatisch unter Download › Fox Rechnung gespeichert.</p>':'')+
    '<button class="btn pri wide" data-act="finish-go">'+ic('check')+'Jetzt fertigstellen</button><button class="btn wide" data-act="close">Noch nicht</button>');
}
async function finishDoc(){
  var d=getDoc(cur);if(!d||d.status!=='entwurf')return;
  if(checkDoc(d).length){finishSheet();return;}
  if(d.alt){
    d.nr=String(d.nr).trim();d.pos=d.pos.filter(function(p){return p.t||cents(p.p);});
    d.ku=kuOf(d);d.k=Object.assign({},getK(d.kundeId));d.f=firmSnap();d.fin=Date.now();if(!d.leistung)d.leistung=d.datum;
    d.ziel=0;d.status=d.bezahltAm?'bezahlt':'offen';if(!d.bezahltAm)delete d.bezahltAm;
    store();closeSheet();view='show';render();$('#main').scrollTop=0;toast('Rechnung '+d.nr+' nachgetragen.');return;
  }
  var n=nextNr(d.typ,d.datum);
  d.pos=d.pos.filter(function(p){return p.t||cents(p.p);});
  d.nr=n.nr;D.seq[n.key]=Math.max(D.seq[n.key]||0,n.n);
  d.status='offen';if(d.typ==='GS'){d.typ='ST';d.gs=true;d.status='gutschrift';d.ziel=0;d.pos.forEach(function(p){p.p=-Math.abs(+p.p||0);});}d.ku=!!D.set.ku;d.k=Object.assign({},getK(d.kundeId));d.f=firmSnap();d.fin=Date.now();
  if(d.typ!=='AN'&&!d.leistung)d.leistung=d.datum;
  store();closeSheet();view='show';render();$('#main').scrollTop=0;toast(docName(d)+' '+d.nr+' ist fertig.');
  if(D.set.autoPdf)await savePdf(d,true);
}
function firmSnap(){var f=Object.assign({},D.firm);delete f.logo;return f;}

/* ================= Beleg ansehen (fertig) ================= */
function renderShow(){
  var d=getDoc(cur);if(!d){go('docs');return;}
  if(d.status==='entwurf'){view='edit';renderEdit();return;}
  var k=kOf(d),c=calc(d),s=stat(d);
  var h='<div class="view"><div class="topbar"><button class="ib" data-act="back" aria-label="Zurück">'+ic('back')+'</button><h2>'+esc(d.nr)+'</h2>'+pill(d)+'</div>';
  h+='<div class="prev"><small class="hint">'+(d.alt?'Nachgetragene Rechnung an':docName(d)+' an')+'</small><b style="font-size:18px">'+esc(kName(k))+'</b><div class="big">'+eur(c.pay)+'</div>'+
    (c.ku?'<small class="hint">ohne USt. (§ 19 UStG)</small>':'<small class="hint">davon USt. '+eur(c.tax)+'</small>')+
    '<div class="pr" style="margin-top:6px"><span><small>Datum</small>'+dDE(d.datum)+'</span>'+
    (d.typ==='RE'&&!d.alt?'<span><small>Fällig</small><b'+(s==='ueber'?' style="color:var(--bad)"':'')+'>'+dDE(due(d))+'</b></span>':'')+
    (d.typ==='AN'?'<span><small>Gültig bis</small>'+dDE(addDays(d.datum,d.gueltig))+'</span>':'')+
    (d.bezahltAm?'<span><small>Bezahlt am</small>'+dDE(d.bezahltAm)+'</span>':'')+
    (d.ref?'<span><small>Storniert</small>'+esc(d.ref)+'</span>':'')+
    (d.stornoNr?'<span><small>Storno</small>'+esc(d.stornoNr)+'</span>':'')+'</div></div>';
  if(s==='ueber')h+='<div class="note bad">Seit '+dDE(due(d))+' überfällig. Schick eine freundliche Zahlungserinnerung.</div>';
  if(d.alt){
    h+='<div class="acts">'+(d.orig?'<button class="btn" data-act="origview">'+ic('eye')+'Original</button><button class="btn" data-act="origshare">'+ic('share')+'Teilen</button>':'<button class="btn" data-act="origpick">'+ic('plus')+'PDF anhängen</button>')+
      (d.status==='offen'?'<button class="btn grn" data-act="paid">'+ic('check')+'Bezahlt</button>':'')+(d.status==='bezahlt'?'<button class="btn" data-act="unpaid">'+ic('undo')+'Doch offen</button>':'')+
      (d.status!=='storniert'?'<button class="btn" data-act="altedit">'+ic('undo')+'Bearbeiten</button>':'')+
      '<button class="btn" data-act="new-alt">'+ic('plus')+'Nächste</button></div>';
  }else{
  h+='<div class="acts">'+
    '<button class="btn" data-act="pdf">'+ic('eye')+'PDF ansehen</button>'+
    '<button class="btn" data-act="mail">'+ic('mail')+'Per E-Mail</button>'+
    '<button class="btn" data-act="share">'+ic('share')+'Teilen</button>'+
    '<button class="btn" data-act="savepdf">'+ic('down')+'Speichern</button>';
  if(d.typ==='RE'){
    if(d.status==='offen')h+='<button class="btn grn" data-act="paid">'+ic('check')+'Bezahlt</button><button class="btn" data-act="remind">'+ic('bell')+'Erinnerung</button>';
    if(d.status==='bezahlt')h+='<button class="btn" data-act="unpaid">'+ic('undo')+'Doch offen</button>';
    if(d.status==='offen'||d.status==='bezahlt')h+='<button class="btn" data-act="storno">'+ic('x')+'Stornieren</button>';
  }
  if(isOff(d.typ)){
    h+='<button class="btn grn" data-act="toRE">'+ic('arrow')+'Zu Rechnung</button>';
    if(d.typ==='AN'||d.typ==='AB')h+='<button class="btn" data-act="toLS">'+ic('arrow')+'Lieferschein</button>';
    if(d.typ==='AN'){if(d.status==='offen')h+='<button class="btn" data-act="anno">'+ic('x')+'Abgelehnt</button>';else h+='<button class="btn" data-act="anopen">'+ic('undo')+'Wieder offen</button>';}
  }
  if(d.gs){if(d.status==='gutschrift')h+='<button class="btn grn" data-act="paid">'+ic('check')+'Ausgezahlt</button>';if(d.status==='bezahlt')h+='<button class="btn" data-act="unpaid">'+ic('undo')+'Doch nicht</button>';}
  h+=(window.extraActs?extraActs(d):'')+'<button class="btn" data-act="dup">'+ic('copy')+'Kopieren</button></div>';
  }
  if(window.extraShow)h+=extraShow(d);
  h+='<div class="box"><p class="lbl" style="margin:0">Positionen</p>';
  d.pos.forEach(function(p){h+='<div class="kpi"><span><b>'+esc(p.t)+'</b><br><small class="hint">'+nf(p.m)+' '+esc(p.e||'')+' × '+eur(cents(p.p))+(c.ku?'':' · '+(+p.u||0)+' %')+'</small></span><b>'+eur(lineC(p))+'</b></div>';});
  h+='<div class="sum" style="margin-top:6px">'+sumHtml(d)+'</div></div>';
  if(isOff(d.typ))h+='<button class="lnk" data-act="ddel">'+docName(d)+' löschen</button>';
  else{if(d.alt)h+='<p class="hint" style="text-align:center">Nachgetragen – zählt im Umsatz und in der Liste für den Steuerberater.</p>';
    h+='<button class="lnk" data-act="fdel">'+docName(d)+' löschen</button>';}
  $('#main').innerHTML=h+'</div>';
}
function cloneDoc(src,typ){
  var d={id:uid(),typ:typ,status:'entwurf',kundeId:src.kundeId,datum:today(),leistung:today(),leistungBis:'',ziel:+D.set.ziel,gueltig:+D.set.gueltig,betreff:src.betreff||'',
    intro:typ===src.typ?src.intro:D.set['intro'+typ],outro:typ===src.typ?src.outro:D.set['outro'+typ],
    pos:src.pos.map(function(p){return {t:p.t,d:p.d,m:p.m,e:p.e,p:Math.abs(+p.p||0),u:p.u};}),created:Date.now(),rabatt:src.rabatt||0,skonto:src.skonto||0,skontoTage:src.skontoTage||0};
  if(isOff(src.typ)&&(typ==='RE'||typ==='LS')){d.fromAN=src.nr;d.fromTyp=src.typ;}
  if(!getK(d.kundeId)&&src.k){var nk=Object.assign({},src.k,{id:uid()});D.kunden.push(nk);d.kundeId=nk.id;}
  D.docs.unshift(d);store();return d;
}
function stornoDoc(d){
  var n=nextNr('ST',today());
  var s={id:uid(),typ:'ST',status:'storno',nr:n.nr,kundeId:d.kundeId,k:d.k,f:firmSnap(),ku:d.ku,datum:today(),leistung:d.leistung,leistungBis:d.leistungBis,ziel:0,
    betreff:'Storno zu Rechnung '+d.nr,ref:d.nr,refDatum:d.datum,
    intro:'Hiermit stornieren wir die Rechnung '+d.nr+' vom '+dDE(d.datum)+' vollständig.',outro:d.status==='bezahlt'?'Der bereits gezahlte Betrag wird Ihnen erstattet.':'Die Rechnung '+d.nr+' ist damit hinfällig.',
    pos:d.pos.map(function(p){return {t:p.t,d:p.d,m:p.m,e:p.e,p:-(+p.p||0),u:p.u};}),created:Date.now(),fin:Date.now()};
  D.seq[n.key]=Math.max(D.seq[n.key]||0,n.n);
  d.status='storniert';d.stornoNr=s.nr;
  D.docs.unshift(s);store();return s;
}

/* ================= PDF ================= */
function payLink(f,amount,nr){var u=String((f&&f.paylink)||'').trim();if(!/^https?:\/\//i.test(u)||amount<=0)return '';return u.replace(/\{betrag\}/g,(amount/100).toFixed(2)).replace(/\{nr\}/g,encodeURIComponent(nr||''));}
function ppName(f){return String((f&&f.paypal)||'').trim().replace(/^https?:\/\//i,'').replace(/^(www\.)?paypal\.me\//i,'').replace(/\/.*$/,'').replace(/[^A-Za-z0-9_.-]/g,'');}
function ppLink(f,amount){return 'https://paypal.me/'+ppName(f)+'/'+(amount/100).toFixed(2)+'EUR';}
function giroPayload(f,amount,text){
  var iban=String(f.iban||'').replace(/\s+/g,'').toUpperCase(),bic=String(f.bic||'').replace(/\s+/g,'').toUpperCase();
  return ['BCD','002','1','SCT',bic,String(f.kontoinhaber||f.name||'').slice(0,70),iban,'EUR'+(amount/100).toFixed(2),'','',String(text).slice(0,140)].join('\n');
}
function drawQR(p,data,x,y,size){
  qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];
  var q=qrcode(0,'M');q.addData(data,'Byte');q.make();
  var n=q.getModuleCount(),m=size/n;p.setFillColor(0,0,0);
  for(var r=0;r<n;r++)for(var c=0;c<n;c++)if(q.isDark(r,c))p.rect(x+c*m,y+r*m,m+0.02,m+0.02,'F');
}
function makePdf(d,mode){
  var P=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true});
  var F=d.status==='entwurf'?D.firm:Object.assign({},d.f||D.firm),k=kOf(d)||{},c=calc(d),ku=c.ku,L=25,RX=190,y;
  var rem=!!MT[mode],EN=String(k.sprache||'')==='en',t=function(x){return EN&&PDF_EN[x]||x;};
  var DS=Object.assign({farbe:'neutral',schrift:'helvetica',logo:'rechts'},D.set.design||{}),FF=DS.schrift||'helvetica',AC=DCOL[DS.farbe]||DCOL.neutral;
  var money=EN?moneyEn:window.money,eur=function(cc){return money(cc)+' €';},dDE=EN?dEn:window.dDE;
  var title=function(){return EN?(rem?{erinnerung:'Payment reminder',mahnung1:'First reminder',mahnung2:'Final reminder'}[mode]:docNameEn(d)):(rem?MT[mode]:docName(d));};
  P.setProperties({title:(rem?MT[mode]+' ':docName(d)+' ')+(d.nr||'Entwurf'),author:F.name||'',creator:'Fox Rechnung'});
  function T(t,x,yy,o){P.text(String(t==null?'':t),x,yy,o);}
  function font(sz,st,col){P.setFontSize(sz);P.setFont(FF,st||'normal');var cc=col||[23,19,15];P.setTextColor(cc[0],cc[1],cc[2]);}
  var GR=[110,104,96];
  /* Kopf */
  var logoH=0;
  var LL=DS.logo==='links';
  if(D.firm.logo){try{var ip=P.getImageProperties(D.firm.logo),h=22,w=ip.width*h/ip.height;if(w>70){w=70;h=ip.height*w/ip.width;}P.addImage(D.firm.logo,ip.fileType||'PNG',LL?L:RX-w,12,w,h);logoH=h;}catch(e){}}
  if(!logoH){font(15,'bold',DS.farbe==='neutral'?null:AC);T(F.name||'',LL?L:RX,22,{align:LL?'left':'right'});if(F.inhaber&&F.inhaber!==F.name){font(9.5,'normal',GR);T(F.inhaber,LL?L:RX,27,{align:LL?'left':'right'});}}
  /* Falz- und Lochmarken */
  P.setDrawColor(190,190,190);P.setLineWidth(0.2);P.line(3,105,8,105);P.line(3,210,8,210);P.line(3,148.5,10,148.5);
  /* Absenderzeile + Empfänger (Fensterbereich DIN 5008) */
  font(7,'normal',GR);var abs=[F.name,F.str,[F.plz,F.ort].join(' ').trim()].filter(Boolean).join(' · ');T(abs,L,50);
  P.setDrawColor(200,200,200);P.line(L,51.2,L+Math.min(85,P.getTextWidth(abs)),51.2);
  font(10.5,'normal');y=57;
  [k.firma,k.name,k.str,[k.plz,k.ort].join(' ').trim(),(k.land&&!/^(deutschland|de|germany)$/i.test(k.land))?k.land.toUpperCase():''].filter(Boolean).forEach(function(l){T(l,L,y);y+=5;});
  /* Infoblock rechts */
  var info=[];
  if(rem){info.push([t('Datum'),dDE(today())],[t('Rechnungsnr.'),d.nr],[t('Rechnungsdatum'),dDE(d.datum)],[t('Fällig seit'),dDE(due(d))]);}
  else{
    info.push([t(NRL[d.typ]||(d.gs||d.typ==='GS'?'Gutschrift-Nr.':d.typ==='ST'?'Storno-Nr.':'Rechnungsnr.')),d.nr||t('Entwurf')]);
    info.push([t(d.typ==='AN'?'Angebotsdatum':'Datum'),dDE(d.datum)]);
    if(d.typ!=='AN')info.push([t(d.typ==='LS'?'Lieferdatum':d.leistungBis?'Leistungszeitraum':'Leistungsdatum'),d.leistungBis&&d.leistungBis!==d.leistung?dDE(d.leistung)+' – '+dDE(d.leistungBis):dDE(d.leistung||d.datum)]);
    if(d.typ==='AN')info.push([t('Gültig bis'),dDE(addDays(d.datum,d.gueltig))]);
    if(d.typ==='ST'&&d.ref)info.push([t('Storno zu'),d.ref]);
  }
  if(k.nr)info.push([t('Kundennr.'),k.nr]);
  if(k.ustid&&!rem)info.push([t('USt-IdNr. Kunde'),k.ustid]);
  y=57;info.forEach(function(r){font(9,'normal',GR);T(r[0],128,y);font(9,'normal');T(r[1],RX,y,{align:'right'});y+=5;});
  /* Titel */
  y=103;font(17,'bold',DS.farbe==='neutral'?null:AC);
  T(title()+(!rem&&d.nr?' '+d.nr:''),L,y);
  if(d.status==='entwurf'){P.saveGraphicsState&&P.saveGraphicsState();font(60,'bold',[236,232,226]);T(t('ENTWURF'),105,190,{align:'center',angle:30});if(P.restoreGraphicsState)P.restoreGraphicsState();}
  y+=8;
  if(d.betreff&&!rem){font(10.5,'bold');T(d.betreff,L,y);y+=7;}
  font(10.5,'normal');
  function para(txt,col){if(!txt)return;font(10.5,'normal',col);var ls=P.splitTextToSize(String(txt),RX-L);ls.forEach(function(l){if(y>262){newPage();}T(l,L,y);y+=5;});y+=2;}
  var pages=1;
  function newPage(){P.addPage();pages++;y=22;}
  if(rem){
    var c2=calc(d),fee=mahnFee(mode),frist=dDE(addDays(today(),+D.set.mahnFrist||7)),total=c2.pay+fee;
    var prev=(d.mahn||[]).filter(function(m){return m.s!==mode;}).map(function(m){return MT[m.s]+' vom '+dDE(m.datum);});
    para(t('Guten Tag,'));
    if(EN){
      para(mode==='erinnerung'?'This is a friendly reminder that our invoice '+d.nr+' dated '+dDE(d.datum)+' for '+eur(c2.pay)+' was due on '+dDE(due(d))+' and has not yet been paid.':
        mode==='mahnung1'?'Unfortunately we have not yet received payment for our invoice '+d.nr+' dated '+dDE(d.datum)+'.':'Despite our previous reminders, invoice '+d.nr+' dated '+dDE(d.datum)+' is still unpaid. This is our final reminder.');
      para('Please transfer the outstanding amount'+(fee?' including the reminder fee':'')+' by '+frist+' to the account below.'+(mode==='mahnung2'?' If we do not receive payment by then, we will take further steps without further notice.':''));
    }else if(mode==='erinnerung'){
      para('sicher ist es Ihrer Aufmerksamkeit entgangen: Unsere Rechnung '+d.nr+' vom '+dDE(d.datum)+' über '+eur(c2.pay)+' war am '+dDE(due(d))+' fällig und ist bei uns noch nicht eingegangen.');
      para('Bitte überweisen Sie den offenen Betrag bis zum '+frist+' auf das unten genannte Konto. Sollten Sie die Zahlung inzwischen veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.');
    }else if(mode==='mahnung1'){
      para('leider konnten wir bis heute keinen Zahlungseingang für unsere Rechnung '+d.nr+' vom '+dDE(d.datum)+' feststellen'+(prev.length?' – auch nicht nach unserer '+prev.join(' und ')+'.':'.'));
      para('Wir bitten Sie, den offenen Betrag'+(fee?' zuzüglich Mahngebühr':'')+' bis spätestens '+frist+' auf das unten genannte Konto zu überweisen.');
    }else{
      para('trotz '+(prev.length?'unserer '+prev.join(' und '):'unserer bisherigen Schreiben')+' ist die Rechnung '+d.nr+' vom '+dDE(d.datum)+' noch immer nicht bezahlt.');
      para('Dies ist unsere letzte Mahnung. Bitte überweisen Sie den Gesamtbetrag bis spätestens '+frist+'. Geht die Zahlung bis dahin nicht ein, werden wir ohne weitere Ankündigung weitere Schritte einleiten, zum Beispiel ein gerichtliches Mahnverfahren.');
    }
    /* Betragsaufstellung */
    y+=1;var sx=110;
    font(10,'normal');T(t('Rechnungsbetrag')+' ('+d.nr+')',sx,y);T(eur(c2.pay),RX,y,{align:'right'});y+=5.5;
    if(fee){T(t('Mahngebühr'),sx,y);T(eur(fee),RX,y,{align:'right'});y+=5.5;}
    P.setDrawColor(23,19,15);P.setLineWidth(0.35);P.line(sx,y-3.4,RX,y-3.4);P.setLineWidth(0.2);
    font(11,'bold');T(t('Offener Betrag'),sx,y+1.5);T(eur(total),RX,y+1.5,{align:'right'});y+=11;
    payBlock(total,(mode==='erinnerung'?'Rechnung ':'Mahnung ')+d.nr);
    para(t('Sollten Sie die Zahlung inzwischen veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.'),GR);
    para(t('Mit freundlichen Grüßen'));para(F.inhaber||F.name||'');
  }else{
    para(d.intro);
    /* Tabelle */
    var LS=d.typ==='LS',cM=LS?RX:ku?140:128,cU=146,cE=ku?166:166,cG=RX,dW=LS?120:(ku?cM-22:cM-24)-(L+9);
    function head(){var tn=DS.farbe==='neutral'?[239,235,230]:AC.map(function(v){return Math.round(v*0.16+255*0.84);});P.setFillColor(tn[0],tn[1],tn[2]);P.rect(L-2,y-4.6,RX-L+4,7,'F');font(9,'bold',GR);T(t('Pos.'),L,y);T(t('Beschreibung'),L+9,y);T(t('Menge'),cM,y,{align:'right'});if(!ku&&!LS)T(t('USt.'),cU,y,{align:'right'});if(!LS)T(t('Einzelpreis'),cE,y,{align:'right'});if(!LS)T(t('Gesamt'),cG,y,{align:'right'});y+=7;}
    if(y>240)newPage();
    head();
    d.pos.forEach(function(p,i){
      font(10,'bold');var tl=P.splitTextToSize(p.t||'',dW);font(9,'normal');var dl=p.d?P.splitTextToSize(p.d,dW):[];
      var hh=tl.length*4.6+dl.length*4.1+3;
      if(y+hh>262){newPage();head();}
      font(10,'normal');T(String(i+1),L,y);
      T((EN?nf(p.m).replace(',','.'):nf(p.m))+(p.e?' '+(EN&&UNIT_EN[p.e]||p.e):''),cM,y,{align:'right'});if(!ku&&!LS)T((+p.u||0)+' %',cU,y,{align:'right'});
      if(!LS){T(money(cents(p.p)),cE,y,{align:'right'});T(money(lineC(p)),cG,y,{align:'right'});}
      font(10,'bold');tl.forEach(function(l){T(l,L+9,y);y+=4.6;});
      font(9,'normal',GR);dl.forEach(function(l){T(l,L+9,y);y+=4.1;});
      y+=1.5;P.setDrawColor(225,220,214);P.line(L-2,y-2.2,RX+2,y-2.2);y+=1.5;
    });
    /* Summen */
    if(LS){y+=4;if(!d.sig)para(t('Ware/Leistung erhalten: ______________________________   Datum: ____________'),GR);para(d.fromAN?t('Bezug:')+' '+(EN?'':({AN:'Angebot',AB:'Auftragsbestätigung'}[d.fromTyp]||'Auftrag')+' ')+d.fromAN+'.':'',GR);para(d.outro);sigBlock();}
    else{
    if(y>240)newPage();
    y+=3;var sx=128;
    if(c.disc){font(10,'normal');T(t('Zwischensumme'),sx,y);T(eur(c.sub),RX,y,{align:'right'});y+=5.5;T(EN?'less '+c.rb+' % discount':'abzgl. '+String(c.rb).replace('.',',')+' % Rabatt',sx,y);T('– '+eur(c.disc),RX,y,{align:'right'});y+=5.5;}
    if(!ku){
      font(10,'normal');T(t('Nettobetrag'),sx,y);T(eur(c.net),RX,y,{align:'right'});y+=5.5;
      c.groups.forEach(function(g){T((EN?'plus VAT '+g.r+' % on ':'zzgl. USt. '+g.r+' % auf ')+money(g.base),sx,y);T(eur(g.tax),RX,y,{align:'right'});y+=5.5;});
    }
    if(DS.farbe!=='neutral')P.setDrawColor(AC[0],AC[1],AC[2]);else P.setDrawColor(23,19,15);P.setLineWidth(0.35);P.line(sx,y-3.4,RX,y-3.4);P.setLineWidth(0.2);
    font(11.5,'bold');T(t(d.typ==='ST'?'Gutschrift gesamt':'Gesamtbetrag'),sx,y+1.5);T(eur(c.gross),RX,y+1.5,{align:'right'});y+=11;
    if(c.abz.length){
      y-=3;c.abz.forEach(function(a){font(9.5,'normal');T((EN?'less partial invoice ':'abzgl. Abschlag ')+a.nr+(EN?' of ':' vom ')+dDE(a.datum),sx-40,y);T('– '+eur(a.gross),RX,y,{align:'right'});y+=4.6;
        if(!ku){font(8,'normal',GR);T((EN?'(net ':'(netto ')+money(a.net)+(EN?' €, VAT ':' €, USt. ')+money(a.gross-a.net)+' €)',sx-40,y);y+=4.6;}});
      P.setDrawColor(23,19,15);P.setLineWidth(0.35);P.line(sx,y-2.4,RX,y-2.4);P.setLineWidth(0.2);
      font(11.5,'bold');T(t('Noch zu zahlen'),sx,y+2.5);T(eur(c.pay),RX,y+2.5,{align:'right'});y+=12;
    }
    if(ku)para(t('Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).'),GR);
    if(d.typ==='RE'){
      var z=+d.ziel||0;
      if(EN)para(z>0?'Please transfer the amount of '+eur(c.pay)+' by '+dDE(due(d))+(d.nr?', quoting invoice number '+d.nr+',':'')+' to the account below.':'Please transfer the amount of '+eur(c.pay)+' immediately without deduction'+(d.nr?', quoting invoice number '+d.nr:'')+'.');
      else para(z>0?'Bitte überweisen Sie den Betrag von '+eur(c.pay)+' bis zum '+dDE(due(d))+(d.nr?' unter Angabe der Rechnungsnummer '+d.nr:'')+' auf das unten genannte Konto.':
        'Bitte überweisen Sie den Betrag von '+eur(c.pay)+' sofort ohne Abzug'+(d.nr?' unter Angabe der Rechnungsnummer '+d.nr:'')+'.');
      var sk=skontoInfo(d);if(sk&&EN)para('If paid by '+dDE(sk.bis)+', you may deduct '+sk.p+' % early payment discount ('+eur(sk.abzug)+'). You then pay only '+eur(sk.zahl)+'.');else if(sk)para('Bei Zahlung bis zum '+dDE(sk.bis)+' gewähren wir '+String(sk.p).replace('.',',')+' % Skonto ('+eur(sk.abzug)+'). Sie zahlen dann nur '+eur(sk.zahl)+'.');
      if(d.abschlag)para(t('Dies ist eine Abschlagsrechnung. Sie wird mit der Schlussrechnung verrechnet.'),GR);
      if(d.fromAN&&EN)para('Based on our '+({AB:'order confirmation',LS:'delivery note'}[d.fromTyp]||'quotation')+' '+d.fromAN+'.',GR);else if(d.fromAN)para('Grundlage: '+({AB:'unsere Auftragsbestätigung',LS:'unser Lieferschein'}[d.fromTyp]||'unser Angebot')+' '+d.fromAN+'.',GR);
      payBlock(c.pay,(EN?'Invoice ':'Rechnung ')+(d.nr||''));
    }
    if(d.typ==='AN')para(EN?'This quotation is valid until '+dDE(addDays(d.datum,d.gueltig))+'.':'Dieses Angebot ist gültig bis zum '+dDE(addDays(d.datum,d.gueltig))+'.');
    if(d.typ==='AB')para(EN?'You will receive the invoice after completion of the work.'+(d.fromAN?' Based on our quotation '+d.fromAN+'.':''):'Die Rechnung erhalten Sie nach Ausführung der Leistung.'+(d.fromAN?' Grundlage: unser Angebot '+d.fromAN+'.':''));
    para(d.outro);
    if(d.typ==='AN'||d.typ==='AB')sigBlock();
    }
  }
  function sigBlock(){
    if(!d.sig||!d.sig.img)return;
    if(y>235)newPage();
    y+=4;try{P.addImage(d.sig.img,'PNG',L,y,55,20);}catch(e){}
    P.setDrawColor(120,120,120);P.line(L,y+21,L+75,y+21);
    font(8.5,'normal',GR);T((d.typ==='LS'?t('Ware/Leistung erhalten'):t('Auftrag erteilt'))+': '+(d.sig.name||'')+', '+dDE(d.sig.datum),L,y+25);y+=31;
  }
  function payBlock(amount,purpose){
    if(amount<=0)return;
    var giro=D.set.giro&&F.iban,pp=ppName(F),pl=payLink(F,amount,d.nr);
    if(!giro&&!pp&&!pl)return;
    if(y>232)newPage();
    var qy=y,blocks=[];
    if(giro)blocks.push({qr:giroPayload(F,amount,purpose),t:t('Bezahlen mit GiroCode'),s:t('In der Banking-App scannen (Überweisung › Scannen). Betrag und Verwendungszweck sind schon eingetragen.')});
    if(pp)blocks.push({qr:ppLink(F,amount),t:t('Bezahlen mit PayPal'),s:(EN?'Scan with your phone camera or open: ':'Mit der Handy-Kamera scannen oder öffnen: ')+ppLink(F,amount).replace('https://','')+(EN?'. Please state the invoice number.':'. Bitte Rechnungsnummer angeben.')});
    if(pl)blocks.push({qr:pl,t:EN?'Pay online (card)':'Online bezahlen (Karte)',s:EN?'Scan with your phone camera.':'Mit der Handy-Kamera scannen und mit Karte, Apple Pay oder Google Pay zahlen.'});
    if(blocks.length>2){var SH=EN?['Scan in your banking app.','Scan with your phone camera.','Scan with your phone camera.']:['In der Banking-App: Überweisung › Scannen.','Mit der Handy-Kamera scannen.','Mit der Handy-Kamera scannen, mit Karte zahlen.'];blocks.forEach(function(b,i){b.s=SH[i]||b.s;});}
    var colW=(RX-L)/blocks.length,qs=blocks.length>2?20:24;
    blocks.forEach(function(b,i){
      var x=L+i*colW;
      try{drawQR(P,b.qr,x,qy,qs);}catch(e){return;}
      font(blocks.length>2?8.5:9.5,'bold');P.splitTextToSize(b.t,colW-qs-6).slice(0,2).forEach(function(l,j){T(l,x+qs+4,qy+5+j*4);});
      font(blocks.length>2?7.5:8.5,'normal',GR);P.splitTextToSize(b.s,colW-qs-6).slice(0,5).forEach(function(l,j){T(l,x+qs+4,qy+(blocks.length>2?14:10)+j*3.6);});
    });
    y=qy+33;
  }
  /* Fuß auf jeder Seite */
  var n=P.getNumberOfPages();
  for(var pg=1;pg<=n;pg++){
    P.setPage(pg);P.setDrawColor(210,204,197);P.setLineWidth(0.2);P.line(L,274,RX,274);
    font(7.3,'normal',GR);
    var c1=[F.name,F.inhaber&&F.inhaber!==F.name?t('Inh.')+' '+F.inhaber:'',F.str,[F.plz,F.ort].join(' ').trim()].filter(Boolean);
    var c2=[F.tel?t('Tel.')+' '+F.tel:'',F.email,F.web,F.stnr?t('Steuernr.')+' '+F.stnr:'',F.ustid?t('USt-IdNr.')+' '+F.ustid:''].filter(Boolean);
    var c3=[F.bank,F.iban?'IBAN '+F.iban:'',F.bic?'BIC '+F.bic:'',F.kontoinhaber&&F.kontoinhaber!==F.name?t('Kontoinh.')+' '+F.kontoinhaber:'',ppName(F)?'paypal.me/'+ppName(F):''].filter(Boolean);
    c1.slice(0,5).forEach(function(l,i){T(l,L,278+i*3.4);});
    c2.slice(0,5).forEach(function(l,i){T(l,85,278+i*3.4);});
    c3.slice(0,5).forEach(function(l,i){T(l,140,278+i*3.4);});
    if(n>1){font(8,'normal',GR);T(EN?'Page '+pg+' of '+n:'Seite '+pg+' von '+n,RX,270,{align:'right'});}
  }
  return P;
}
var MT={erinnerung:'Zahlungserinnerung',mahnung1:'1. Mahnung',mahnung2:'2. Mahnung'};
var MF={erinnerung:'Erinnerung',mahnung1:'Mahnung 1',mahnung2:'Mahnung 2'};
function mahnFee(mode){return mode==='mahnung2'?cents(D.set.mahnFee2||0):mode==='mahnung1'?cents(D.set.mahnFee1||0):0;}
var PDF_EN={'Datum':'Date','Rechnungsnr.':'Invoice no.','Rechnungsdatum':'Invoice date','Fällig seit':'Due since','Angebotsnr.':'Quotation no.','Auftragsnr.':'Order no.','Lieferscheinnr.':'Delivery note no.','Gutschrift-Nr.':'Credit note no.','Storno-Nr.':'Cancellation no.','Entwurf':'Draft','ENTWURF':'DRAFT',
  'Angebotsdatum':'Quotation date','Lieferdatum':'Delivery date','Leistungszeitraum':'Service period','Leistungsdatum':'Date of service','Gültig bis':'Valid until','Storno zu':'Cancels invoice','Kundennr.':'Customer no.','USt-IdNr. Kunde':'Customer VAT ID',
  'Guten Tag,':'Dear Sir or Madam,','Rechnungsbetrag':'Invoice amount','Mahngebühr':'Reminder fee','Offener Betrag':'Amount due','Sollten Sie die Zahlung inzwischen veranlasst haben, betrachten Sie dieses Schreiben bitte als gegenstandslos.':'If you have already paid, please disregard this letter.','Mit freundlichen Grüßen':'Kind regards',
  'Pos.':'Item','Beschreibung':'Description','Menge':'Qty','USt.':'VAT','Einzelpreis':'Unit price','Gesamt':'Total','Ware/Leistung erhalten: ______________________________   Datum: ____________':'Goods/services received: ______________________________   Date: ____________','Bezug:':'Reference:',
  'Zwischensumme':'Subtotal','Nettobetrag':'Net amount','Gutschrift gesamt':'Total credit','Gesamtbetrag':'Total amount','Noch zu zahlen':'Amount due','Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).':'No VAT is charged according to § 19 UStG (German small business regulation).',
  'Dies ist eine Abschlagsrechnung. Sie wird mit der Schlussrechnung verrechnet.':'This is a partial invoice. It will be offset against the final invoice.','Bezahlen mit GiroCode':'Pay with GiroCode (SEPA)','In der Banking-App scannen (Überweisung › Scannen). Betrag und Verwendungszweck sind schon eingetragen.':'Scan in your banking app. Amount and reference are filled in automatically.',
  'Bezahlen mit PayPal':'Pay with PayPal','Inh.':'Owner','Tel.':'Phone','Steuernr.':'Tax no.','USt-IdNr.':'VAT ID','Kontoinh.':'Account holder','Ware/Leistung erhalten':'Goods/services received','Auftrag erteilt':'Order placed'};
var UNIT_EN={'Std.':'hrs','Stück':'pcs','Pauschal':'lump sum','Tag':'days','Sack':'bags','Monat':'months','Woche':'weeks','Stk':'pcs','Stk.':'pcs'};
var DCOL={neutral:[23,19,15],orange:[230,104,18],blau:[29,91,191],gruen:[22,128,82],rot:[190,38,48],lila:[110,62,170],petrol:[14,116,128],schwarz:[23,19,15]};
function moneyEn(c){var neg=c<0;c=Math.abs(Math.round(c));return (neg?'-':'')+String(Math.floor(c/100)).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+pad(c%100,2);}
function dEn(s){if(!s)return '';var p=String(s).split('-');if(p.length!==3)return s;return (+p[2])+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+p[1]-1]+' '+p[0];}
function docNameEn(d){if(d.typ==='RE'&&d.abschlag)return 'Partial invoice';if(d.gs||d.typ==='GS')return 'Credit note';if(d.typ==='RE'&&d.abz&&d.abz.length)return 'Final invoice';return {RE:'Invoice',AN:'Quotation',AB:'Order confirmation',LS:'Delivery note',ST:'Cancellation invoice'}[d.typ]||'Invoice';}
function pdfB64(P){return P.output('datauristring').split(',')[1];}
var R=plug('Rechnung');
function webDownload(b64,name,mime){var a=document.createElement('a');a.href='data:'+mime+';base64,'+b64;a.download=name;document.body.appendChild(a);a.click();a.remove();}
async function savePdf(d,quiet,mode){
  try{
    var P=makePdf(d,mode),name=fileName(d,MF[mode]||''),b=pdfB64(P);
    if(R){var r=await R.saveFile({data:b,name:name,mime:'application/pdf',folder:yearOf(d)});toast('Gespeichert: '+(r.path||name),4500);}
    else webDownload(b,name,'application/pdf');
  }catch(e){toast('PDF speichern fehlgeschlagen: '+errText(e).slice(0,150),6000);}
}
var pv=null;
async function origB64(d){
  if(!d.orig)throw new Error('Kein Original angehängt');
  if(R&&d.orig.uri){var r=await R.readUri({uri:d.orig.uri});return r.data;}
  if(d.orig.web)return d.orig.web;
  throw new Error('Original nicht gefunden');
}
async function openOrig(d){
  try{var b=await origB64(d);
    if(d.orig.img){pv={d:d,orig:true,b64:b,name:d.orig.name};var el=$('#pv');el.innerHTML='<div class="pvbar"><button class="ib" data-act="pvclose" aria-label="Schließen">'+ic('back')+'</button><b>'+esc(d.nr||'Original')+'</b><button class="ib" data-act="pvshare" aria-label="Teilen">'+ic('share')+'</button></div><div class="pvpages"><img src="data:'+(/\.png$/i.test(d.orig.name)?'image/png':'image/jpeg')+';base64,'+b+'" data-act="pvzoom" alt="Original"></div>';el.hidden=false;return;}
    openB64(b,d.orig.name,d.nr+' (Original)',{orig:true,d:d});}
  catch(e){toast(errText(e).slice(0,200)+' – evtl. wurde die Datei gelöscht oder verschoben. Häng sie neu an.',7000);}
}
async function shareOrig(d){
  try{var b=await origB64(d);if(R)await R.share({data:b,name:d.orig.name,mime:d.orig.img?(/\.png$/i.test(d.orig.name)?'image/png':'image/jpeg'):'application/pdf',subject:'Rechnung '+d.nr,text:'',email:'',title:'Senden mit'});else webDownload(b,d.orig.name,'application/pdf');}
  catch(e){toast(errText(e).slice(0,200),6000);}
}
async function openPdf(d,mode){
  var P,name,b64;
  try{P=makePdf(d,mode);name=fileName(d,MF[mode]||'');b64=pdfB64(P);}catch(e){toast('PDF konnte nicht erstellt werden: '+errText(e).slice(0,150),6000);return;}
  openB64(b64,name,MT[mode]||(d.nr||'Vorschau'),{d:d,mode:mode});
}
async function openB64(b64,name,title,o){
  pv={d:o.d,mode:o.mode,orig:!!o.orig,b64:b64,name:name};
  var el=$('#pv');
  el.innerHTML='<div class="pvbar"><button class="ib" data-act="pvclose" aria-label="Schließen">'+ic('back')+'</button><b>'+esc(title)+'</b>'+
    (isNative()&&!o.orig&&R&&R.toFoxPdf?'<button class="ib" data-act="pvfox" aria-label="In Fox PDF bearbeiten">'+ic('sign')+'</button>':'')+'<button class="ib" data-act="pvmail" aria-label="Per E-Mail">'+ic('mail')+'</button><button class="ib" data-act="pvshare" aria-label="Teilen">'+ic('share')+'</button><button class="ib" data-act="pvext" aria-label="In anderer App öffnen">'+ic('arrow')+'</button></div>'+
    '<div class="pvpages" id="pvp"><div class="pvwait"><span class="spin"></span> Vorschau wird erstellt …</div></div>';
  el.hidden=false;
  try{
    if(R&&R.render){
      var r=await R.render({data:b64,width:Math.min(2000,Math.round(Math.max(window.innerWidth,400)*(window.devicePixelRatio||2)*1.4))});
      if(!pv)return;
      var pages=r.pages||[];
      if(!pages.length)throw new Error('Keine Seiten');
      $('#pvp').innerHTML=pages.map(function(p,i){return '<img src="data:image/jpeg;base64,'+p+'" alt="Seite '+(i+1)+'" data-act="pvzoom">';}).join('')+'<p class="pvhint">Tippen zum Vergrößern</p>';
    }else{
      var bs=atob(b64),bu=new Uint8Array(bs.length);for(var q=0;q<bs.length;q++)bu[q]=bs.charCodeAt(q);
      $('#pvp').innerHTML='<iframe src="'+URL.createObjectURL(new Blob([bu],{type:'application/pdf'}))+'" title="PDF"></iframe>';
    }
  }catch(e){
    $('#pvp').innerHTML='<div class="pvwait" style="flex-direction:column">Vorschau fehlgeschlagen: '+esc(errText(e).slice(0,200))+'<button class="btn pri" data-act="pvext">In PDF-App öffnen</button></div>';
  }
}
function closePv(){pv=null;var el=$('#pv');el.hidden=true;el.innerHTML='';}
async function pvExternal(){
  if(!pv)return;
  try{if(R)await R.open({data:pv.b64,name:pv.name,mime:'application/pdf'});else webDownload(pv.b64,pv.name,'application/pdf');}catch(e){toast(errText(e).slice(0,200),6000);}
}
function mailText(d,mode){
  var F=d.f||D.firm;
  return String(D.set.mail||DEF.mail).replace(/\{beleg\}/g,MT[mode]?'unsere '+MT[mode]+' zur Rechnung':({AN:'unser Angebot',AB:'unsere Auftragsbestätigung',LS:'unseren Lieferschein'}[d.typ]||(d.gs?'unsere Gutschrift':d.typ==='ST'?'die Stornorechnung':'die Rechnung')))
    .replace(/\{bezahllink\}/g,payLink(F,calc(d).pay,d.nr)).replace(/\{paypal\}/g,ppName(F)?ppLink(F,calc(d).pay):'').replace(/\{nr\}/g,d.nr||'').replace(/\{name\}/g,F.inhaber||F.name||'').replace(/\{betrag\}/g,eur(calc(d).pay)).replace(/\{faellig\}/g,dDE(due(d)));
}
async function sharePdf(d,email,mode){
  try{
    var P=makePdf(d,mode),name=fileName(d,MF[mode]||''),k=kOf(d)||{},F=d.f||D.firm;
    var subj=(MT[mode]?MT[mode]+' zur Rechnung ':docName(d)+' ')+(d.nr||'')+(F.name?' – '+F.name:'');
    if(R){
      if(email&&!k.email)toast('Beim Kunden ist keine E-Mail gespeichert – trag sie in der Mail-App ein.',4500);
      await R.share({data:pdfB64(P),name:name,mime:'application/pdf',subject:subj,text:mailText(d,mode),email:email?(k.email||''):'',title:email?'E-Mail-App wählen':'Senden mit'});
    }else webDownload(pdfB64(P),name,'application/pdf');
  }catch(e){toast('Teilen fehlgeschlagen: '+errText(e).slice(0,150),6000);}
}

/* ================= Einstellungen ================= */
var appVer=null,upd=null,UPL=false;
function openSheet(html){var s=$('#sheet');s.innerHTML='<div class="grip"></div>'+html;s.classList.add('open');$('#scrim').classList.add('open');s.scrollTop=0;}
function closeSheet(){$('#sheet').classList.remove('open');$('#scrim').classList.remove('open');}
$('#scrim').addEventListener('click',closeSheet);
async function loadVer(){var P=plug('Updater');if(!P||appVer)return;try{var i=await P.info();appVer={code:Number(i.versionCode),name:String(i.versionName||'')};}catch(e){}}
function sRow(act,title,sub){return '<button class="srow" style="border:0;text-align:left" data-act="'+act+'"><b>'+title+'</b><small>'+sub+'</small></button>';}
async function settingsSheet(){
  await loadVer();var f=D.firm;
  openSheet('<h3>Einstellungen</h3>'+
    sRow('set-firm','Firmendaten',esc([f.name,f.ort].filter(Boolean).join(', ')||'Noch nicht eingetragen'))+
    sRow('set-bank','Bankverbindung',esc(f.iban?'IBAN '+f.iban:'Noch nicht eingetragen'))+
    sRow('set-tax','Steuer',D.set.ku?'Kleinunternehmer (§ 19 UStG) – ohne Umsatzsteuer':'Mit Umsatzsteuer ('+D.set.ust+' %)')+
    sRow('set-nr','Rechnungsnummern','Nächste: '+esc(peekNr('RE'))+' · Angebot: '+esc(peekNr('AN')))+
    sRow('set-text','Texte und Zahlungsziel','Text oben/unten, E-Mail-Text, '+D.set.ziel+' Tage Zahlungsziel')+
    sRow('set-logo','Logo',D.firm.logo?'Logo ist hinterlegt':'Kein Logo – dann steht dein Firmenname oben')+
    '<div class="srow line"><div><b>GiroCode auf Rechnungen</b><br><small>QR-Code zum Bezahlen per Banking-App</small></div><input type="checkbox" class="sw" id="sw-giro"'+(D.set.giro?' checked':'')+' aria-label="GiroCode"></div>'+
    '<div class="srow line"><div><b>PDF automatisch speichern</b><br><small>Beim Fertigstellen nach Download › Fox Rechnung</small></div><input type="checkbox" class="sw" id="sw-autoPdf"'+(D.set.autoPdf?' checked':'')+' aria-label="PDF automatisch speichern"></div>'+
    sRow('set-data','Daten: Sicherung und Export','Für den Steuerberater, Handywechsel oder zur Sicherheit')+
    (isNative()?sRow('upd','App-Update',(appVer?'Version '+appVer.code+' · ':'')+'Tippen zum Prüfen'+(upd?' · Neu: '+upd.ver:''))+
    '<div class="srow line"><div><b>Updates automatisch suchen</b><br><small>Die Installation bestätigst du selbst</small></div><input type="checkbox" class="sw" id="sw-autoUpd"'+(D.set.autoUpd?' checked':'')+' aria-label="Updates automatisch suchen"></div>':'')+
    (window.extraSettings?extraSettings():'')+
    '<div class="srow"><b>Gut zu wissen</b><small>Alle Daten bleiben nur auf deinem Handy. Mach ab und zu eine Sicherung – wird die App gelöscht, sind sonst auch die Daten weg. Rechnungen musst du 8 Jahre aufbewahren; die PDFs liegen dafür unter Download › Fox Rechnung.</small></div>'+
    '<p class="hint" style="text-align:center">Fox Rechnung · Design by <b style="color:var(--accent)">Mr.Fox</b></p>');
  ['giro','autoPdf','autoUpd'].forEach(function(k){var el=$('#sw-'+k);if(el)el.addEventListener('change',function(e){D.set[k]=e.target.checked;store();});});
}
var FF=[['name','Firmenname','text','z. B. Fox Service oder dein Name'],['inhaber','Inhaber','text','Vor- und Nachname'],['str','Straße und Hausnummer','text',''],['plz','PLZ','text',''],['ort','Ort','text',''],
  ['tel','Telefon','tel',''],['email','E-Mail','email',''],['web','Webseite','text','optional'],['stnr','Steuernummer','text','z. B. 61/123/45678'],['ustid','USt-IdNr.','text','falls vorhanden, z. B. DE123456789']];
var BF=[['kontoinhaber','Kontoinhaber','text','wenn anders als Firmenname'],['iban','IBAN','text','DE..'],['bic','BIC','text','optional'],['bank','Bank','text','z. B. Kreissparkasse Esslingen-Nürtingen'],['paypal','PayPal.me-Name','text','z. B. maxmuster (von paypal.me/maxmuster)'],['paylink','Online-Bezahl-Link (optional)','text','z. B. von SumUp oder Stripe – {betrag} und {nr} werden ersetzt']];
function formSheet(title,fields,obj,act,extra){
  var h='<h3>'+title+'</h3><div class="srow">';
  fields.forEach(function(f,i){
    if(f[0]==='plz'){h+='<div class="g2" style="grid-template-columns:1fr 2fr">'+field(f,obj.plz,'data-s')+field(fields[i+1],obj.ort,'data-s')+'</div>';return;}
    if(f[0]==='ort')return;h+=field(f,obj[f[0]],'data-s');
  });
  openSheet(h+'</div>'+(extra||'')+'<button class="btn pri wide" data-act="'+act+'">'+ic('check')+'Speichern</button>');
}
function readS(obj){$$('[data-s]',$('#sheet')).forEach(function(el){obj[el.dataset.s]=el.type==='checkbox'?el.checked:el.value.trim();});}
function taxSheet(){
  openSheet('<h3>Steuer</h3><div class="srow line"><div><b>Kleinunternehmer (§ 19 UStG)</b><br><small>Keine Umsatzsteuer auf der Rechnung, mit Hinweis auf § 19 UStG</small></div><input type="checkbox" class="sw" id="kuSw"'+(D.set.ku?' checked':'')+'></div>'+
    '<div class="srow" id="ustRow"'+(D.set.ku?' hidden':'')+'><b>Standard-Steuersatz</b>'+ustSelect(D.set.ust,'id="ustDef"')+'<small>Kann pro Position geändert werden (19 %, 7 % oder 0 %).</small></div>'+
    '<div class="srow"><small>Seit 2025 gilt: Kleinunternehmer bleibst du, wenn der Umsatz im Vorjahr höchstens 25.000 € war und im laufenden Jahr 100.000 € nicht überschreitet. Die Änderung gilt nur für neue Entwürfe; fertige Rechnungen bleiben, wie sie sind. Im Zweifel frag deinen Steuerberater.</small></div>'+
    '<button class="btn pri wide" data-act="tax-save">'+ic('check')+'Speichern</button>');
  $('#kuSw').addEventListener('change',function(e){$('#ustRow').hidden=e.target.checked;});
}
function nrSheet(){
  var y=today().slice(0,4),r=nextNr('RE',today()),a=nextNr('AN',today());
  openSheet('<h3>Nummern</h3><div class="srow"><b>Rechnungen</b><div class="g2"><label class="fl"><span>Vorsilbe</span><input type="text" id="preRE" value="'+esc(D.set.preRE)+'"></label>'+
    '<label class="fl"><span>Nächste Nr. '+y+'</span><input type="number" inputmode="numeric" min="1" id="nRE" value="'+r.n+'"></label></div><small>Ergibt z. B. <b id="exRE">'+esc(r.nr)+'</b>. Hast du dieses Jahr schon Rechnungen woanders geschrieben, trag hier die nächste freie Nummer ein, damit es lückenlos weitergeht.</small></div>'+
    '<div class="srow"><b>Angebote</b><div class="g2"><label class="fl"><span>Vorsilbe</span><input type="text" id="preAN" value="'+esc(D.set.preAN)+'"></label>'+
    '<label class="fl"><span>Nächste Nr. '+y+'</span><input type="number" inputmode="numeric" min="1" id="nAN" value="'+a.n+'"></label></div></div>'+
    '<button class="btn pri wide" data-act="nr-save">'+ic('check')+'Speichern</button>');
}
function textSheet(){
  var s=D.set;
  openSheet('<h3>Texte</h3><div class="srow"><div class="g2"><label class="fl"><span>Zahlungsziel (Tage)</span><input type="number" inputmode="numeric" min="0" data-s="ziel" value="'+s.ziel+'"></label>'+
    '<label class="fl"><span>Angebot gültig (Tage)</span><input type="number" inputmode="numeric" min="0" data-s="gueltig" value="'+s.gueltig+'"></label></div></div>'+
    '<div class="srow"><b>Rechnung</b><label class="fl"><span>Text oben</span><textarea data-s="introRE">'+esc(s.introRE)+'</textarea></label><label class="fl"><span>Text unten</span><textarea data-s="outroRE">'+esc(s.outroRE)+'</textarea></label></div>'+
    '<div class="srow"><b>Angebot</b><label class="fl"><span>Text oben</span><textarea data-s="introAN">'+esc(s.introAN)+'</textarea></label><label class="fl"><span>Text unten</span><textarea data-s="outroAN">'+esc(s.outroAN)+'</textarea></label></div>'+
    '<div class="srow"><b>E-Mail-Text</b><textarea data-s="mail" style="min-height:120px">'+esc(s.mail)+'</textarea><small>Platzhalter: {beleg} {nr} {betrag} {faellig} {name} {paypal}</small></div>'+
    '<button class="btn pri wide" data-act="text-save">'+ic('check')+'Speichern</button>');
}
function logoSheet(){
  openSheet('<h3>Logo</h3>'+(D.firm.logo?'<div class="srow" style="align-items:center"><img class="logoimg" src="'+D.firm.logo+'" alt="Logo"></div>':'<p class="hint">Ohne Logo steht dein Firmenname groß oben rechts.</p>')+
    '<button class="btn pri wide" data-act="logo-pick">'+ic('plus')+(D.firm.logo?'Anderes Bild wählen':'Bild wählen')+'</button>'+
    (D.firm.logo?'<button class="lnk" data-act="logo-del">Logo entfernen</button>':''));
}
var fileMode='';
function pickFile(mode,accept){fileMode=mode;var i=$('#fileIn');i.value='';i.accept=accept;i.click();}
$('#fileIn').addEventListener('change',function(e){
  var file=e.target.files&&e.target.files[0];if(!file)return;
  var rd=new FileReader();
  if(fileMode==='logo'){
    rd.onload=function(){var img=new Image();img.onload=function(){
      var mw=600,mh=240,s=Math.min(1,mw/img.width,mh/img.height),cv=document.createElement('canvas');
      cv.width=Math.round(img.width*s);cv.height=Math.round(img.height*s);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
      D.firm.logo=cv.toDataURL('image/png');if(D.firm.logo.length>400000)D.firm.logo=(function(){var c2=document.createElement('canvas');c2.width=cv.width;c2.height=cv.height;var x=c2.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c2.width,c2.height);x.drawImage(cv,0,0);return c2.toDataURL('image/jpeg',0.85);})();
      store();logoSheet();toast('Logo gespeichert.');};img.onerror=function(){toast('Bild konnte nicht gelesen werden.');};img.src=rd.result;};
    rd.readAsDataURL(file);
  }else if(fileMode==='orig'){
    var od=getDoc(cur);if(!od)return;
    if(!/pdf$/i.test(file.type||'')&&!/\.pdf$/i.test(file.name||'')){toast('Bitte eine PDF-Datei wählen.');return;}
    rd.onload=async function(){
      var b64=String(rd.result).split(',')[1]||'';
      var nm=safe((od.nr?od.nr+' ':'')+'Original '+(file.name||'').replace(/\.pdf$/i,'')).slice(0,90)+'.pdf';
      try{
        if(R){var r=await R.saveFile({data:b64,name:nm,mime:'application/pdf',folder:yearOf(od)||'Alt'});od.orig={uri:r.uri,path:r.path,name:nm};}
        else od.orig={name:nm,web:b64.length<300000?b64:''};
        store();render();toast('PDF angehängt.');
      }catch(e){toast('Anhängen fehlgeschlagen: '+errText(e).slice(0,150),6000);}
    };rd.readAsDataURL(file);
  }else if(fileMode==='backup'){
    rd.onload=function(){
      try{var j=JSON.parse(rd.result);if(j&&j.fox==='enc'&&window.decryptBackup){decryptBackup(j);return;}if(!j||!Array.isArray(j.docs)||!j.set)throw new Error('Das ist keine Fox-Rechnung-Sicherung.');
        window._imp=j;
        openSheet('<h3>Sicherung laden?</h3><div class="srow"><b>'+j.docs.length+' Belege · '+(j.kunden||[]).length+' Kunden · '+(j.artikel||[]).length+' Artikel</b><small>Alles, was jetzt in der App ist, wird dadurch ersetzt.</small></div><button class="btn pri wide" data-act="imp-go">Ja, ersetzen</button><button class="btn wide" data-act="close">Abbrechen</button>');
      }catch(x){toast(errText(x),5000);}
    };rd.readAsText(file);
  }
});
function dataSheet(){
  var years={};D.docs.forEach(function(d){if(d.status!=='entwurf')years[yearOf(d)]=1;});years[today().slice(0,4)]=1;
  var ys=Object.keys(years).sort().reverse();
  openSheet('<h3>Sicherung und Export</h3>'+
    '<div class="srow"><b>Für den Steuerberater</b><small>Liste aller Rechnungen eines Jahres (CSV für Excel) und alle PDFs gesammelt unter Download › Fox Rechnung › Jahr.</small>'+
    '<label class="fl"><span>Jahr</span><select id="expY">'+ys.map(function(y){return '<option>'+y+'</option>';}).join('')+'</select></label>'+
    '<div class="g2"><button class="btn sm" data-act="exp-csv">'+ic('down')+'Liste (CSV)</button><button class="btn sm" data-act="exp-pdfs">'+ic('down')+'Alle PDFs</button></div>'+
    '<button class="btn sm" data-act="exp-share">'+ic('share')+'Liste direkt senden</button></div>'+
    '<div class="srow"><b>Sicherung</b><small>Eine Datei mit allen Kunden, Artikeln, Belegen und Einstellungen. Bewahre sie z. B. in Google Drive auf.</small>'+
    '<div class="g2"><button class="btn sm" data-act="bak-save">'+ic('down')+'Ohne Passwort speichern</button><button class="btn sm" data-act="bak-share">'+ic('share')+'Ohne Passwort senden</button></div>'+
    '<button class="btn sm" data-act="bak-load">'+ic('undo')+'Sicherung laden</button></div>'+
    '<div class="srow"><b>Kontoauszug abgleichen</b><small>CSV aus dem Online-Banking laden: Zahlungen werden offenen Rechnungen zugeordnet, Abbuchungen kannst du als Ausgaben übernehmen.</small><button class="btn sm" data-act="bk-start">'+ic('check')+'Kontoauszug wählen</button></div>'+
    '<div class="srow"><b>PayPal</b><small>Zahlungen und PayPal-Rechnungen abrufen, offenen Rechnungen zuordnen und als Beleg archivieren.</small><button class="btn sm" data-act="pp-view">💳 PayPal-Archiv</button></div>'+
    '<div class="srow"><b>viagogo</b><small>Ticket-Käufe und -Verkäufe aus deinen E-Mails holen und als Ausgabe oder Einnahme übernehmen.</small><button class="btn sm" data-act="vg-view">🎟️ viagogo-Archiv</button></div>'+
    '<div class="srow"><b>Einnahmen-Überschuss-Rechnung</b><small>EÜR als PDF und die Ausgaben-Liste findest du im Tab „Ausgaben“ › Gewinn.</small></div>'+
    '<div class="srow"><b>Rechnungen aus PDF einlesen</b><small>PDFs oder Fotos alter Rechnungen wählen (auch mehrere). Die App erkennt Nummer, Datum, Kunde, Positionen und Beträge.</small><small><b>Aus Gmail:</b> gesendete Mail öffnen › beim PDF-Anhang auf Teilen › Fox Rechnung.</small><button class="btn sm" data-act="ocr-start">'+ic('eye')+'PDFs wählen</button></div>'+
    '<div class="srow"><b>Alte Rechnungen importieren</b><small>Aus einer CSV- oder Excel-Datei, z. B. dem Export aus lexoffice, sevDesk oder deiner eigenen Liste.</small>'+
    '<button class="btn sm" data-act="imp-start">'+ic('down')+'Datei wählen</button>'+
    (D.lastImp?'<button class="btn sm" data-act="imp-undo">'+ic('undo')+'Letzten Import rückgängig ('+D.lastImp.n+' Rechnungen)</button>':'')+'</div>');
}
function csvFor(y){
  var rows=[['Belegnummer','Belegart','Datum','Leistungsdatum','Kunde','Kundennr.','Netto','USt.','Brutto','Status','Fällig am','Bezahlt am','Bezug']];
  D.docs.filter(function(d){return isUms(d)&&yearOf(d)===y;}).sort(function(a,b){return (a.nr||'').localeCompare(b.nr||'');}).forEach(function(d){
    var c=calc(d),k=kOf(d)||{};
    rows.push([d.nr,docName(d),dDE(d.datum),dDE(d.leistung)+(d.leistungBis?' – '+dDE(d.leistungBis):''),kName(k),k.nr||'',money(c.payNet),money(c.pay-c.payNet),money(c.pay),(STL[stat(d)]||[d.status])[0],d.typ==='RE'&&!d.alt?dDE(due(d)):'',dDE(d.bezahltAm||''),d.ref||d.stornoNr||'']);
  });
  return '﻿'+rows.map(function(r){return r.map(function(v){v=String(v==null?'':v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(';');}).join('\r\n');
}
function b64utf8(s){return btoa(unescape(encodeURIComponent(s)));}
async function exportFile(text,name,mime,share,folder){
  var b=b64utf8(text);
  try{
    if(!R){webDownload(b,name,mime);return;}
    if(share)await R.share({data:b,name:name,mime:mime,subject:name,text:'',email:'',title:'Senden mit'});
    else{var r=await R.saveFile({data:b,name:name,mime:mime,folder:folder||''});toast('Gespeichert: '+(r.path||name),5000);}
  }catch(e){toast('Fehlgeschlagen: '+errText(e).slice(0,150),6000);}
}
async function exportPdfs(y){
  var list=D.docs.filter(function(d){return d.status!=='entwurf'&&yearOf(d)===y&&!isOff(d.typ);});
  if(!list.length){toast('Keine Rechnungen in '+y+'.');return;}
  closeSheet();var ok=0;
  for(var i=0;i<list.length;i++){
    toast('Speichere PDF '+(i+1)+' von '+list.length+' …',2000);
    try{var P=makePdf(list[i]),b=pdfB64(P),nm=fileName(list[i]);if(R){await R.saveFile({data:b,name:nm,mime:'application/pdf',folder:y});}else webDownload(b,nm,'application/pdf');ok++;}catch(e){}
  }
  toast(ok+' PDFs gespeichert unter Download › Fox Rechnung › '+y,6000);
}

/* ================= App-Update über GitHub ================= */
async function checkUpdate(manual){
  var P=plug('Updater');if(!P)return;await loadVer();
  if(REPO.indexOf('__')===0){if(manual)toast('Diese Version kennt ihr GitHub-Repository nicht.');return;}
  if(manual)toast('Suche nach Updates …');
  try{
    var r=await fetchT('https://api.github.com/repos/'+REPO+'/releases/latest',{headers:{'Accept':'application/vnd.github+json'}},12000);
    if(!r.ok)throw new Error('GitHub '+r.status);
    var j=await r.json(),m=String(j.tag_name||'').match(/(\d+)\s*$/),ver=m?parseInt(m[1],10):0;
    var asset=(j.assets||[]).filter(function(a){return /\.apk$/i.test(a.name);})[0];
    if(!asset)throw new Error('keine APK im Release');
    if(appVer&&ver>appVer.code){
      upd={ver:ver,url:asset.browser_download_url,size:asset.size,done:false,notes:String(j.body||'').split(/\r?\n/).map(function(l){return l.replace(/^[\s*•-]+/,'').trim();}).filter(function(l){return l&&!/^(co-authored-by|claude-session)/i.test(l)&&!/^https?:/.test(l);})};
      updateSheet();
    }else if(manual)toast('Du hast die neueste Version ('+(appVer?appVer.code:'?')+').');
  }catch(e){if(manual)toast('Update-Prüfung fehlgeschlagen: '+errText(e).slice(0,100));}
}
function updateSheet(){
  var s=upd.size?' · '+mb(upd.size):'';
  openSheet('<h3>Neues Update bereit</h3><div class="srow"><b>Version '+upd.ver+'</b><small>Installiert: '+(appVer?appVer.code:'?')+s+'</small></div>'+
    '<div class="srow"><b>Was ist neu</b>'+(upd.notes.length?'<ul style="margin:0;padding-left:20px">'+upd.notes.slice(0,12).map(function(l){return '<li>'+esc(l)+'</li>';}).join('')+'</ul>':'<small>Kleine Verbesserungen und Fehlerbehebungen</small>')+'</div>'+
    '<button class="btn pri wide" data-act="updgo">Jetzt aktualisieren</button><button class="btn wide" data-act="close">Später</button>');
}
async function doUpdate(){
  var P=plug('Updater');if(!P||!upd)return;
  if(!UPL){UPL=true;
    try{P.addListener('progress',function(e){var a=$('#updP'),b=$('#updB'),p=(e&&e.percent)||0;if(a)a.textContent='Lade … '+p+' %';if(b)b.style.width=p+'%';});}catch(x){}
    try{P.addListener('installResult',function(e){var st=e&&e.status,m=String((e&&e.message)||'');if(st===0)return;if(st===3){toast('Installation abgebrochen.');return;}
      var t=(st===7||st===5||/INCOMPATIBLE|signature|CONFLICT/i.test(m))?'Die Signatur passt nicht zur installierten App. Mach zuerst eine Sicherung, deinstalliere Fox Rechnung und installiere die neueste Version von GitHub von Hand.':st===6?'Auf dem Handy ist zu wenig Speicher frei.':'Android hat die Installation abgelehnt.';
      openSheet('<h3>Installation fehlgeschlagen</h3><div class="srow"><small style="color:var(--fg)">'+esc(t)+'</small><small>Technisch: '+esc(m.slice(0,160)||('Code '+st))+'</small></div><button class="btn wide" data-act="close">OK</button>');});}catch(x){}
  }
  try{
    if(!upd.done){openSheet('<h3>Update wird geladen</h3><div class="srow"><b id="updP">Lade … 0 %</b><div class="prog"><i id="updB" style="width:0"></i></div></div>');await P.download({url:upd.url});upd.done=true;}
    closeSheet();await P.install();
  }catch(e){var m=errText(e);closeSheet();
    if(/permission/i.test(m))toast('Erlaube Fox Rechnung in den Einstellungen „Apps installieren“ und tippe danach nochmal auf App-Update.',6000);
    else toast('Update fehlgeschlagen: '+m.slice(0,200),6000);}
}

/* ================= Klicks ================= */
$('#bnav').addEventListener('click',function(e){var b=e.target.closest('button[data-tab]');if(b){closeSheet();go(b.dataset.tab);}});
document.addEventListener('click',async function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  var a=b.dataset.act,d=cur?getDoc(cur):null,i=b.dataset.i!=null?+b.dataset.i:-1;
  switch(a){
    case 'close':closeSheet();break;
    case 'settings':settingsSheet();break;
    case 'back':goBack();break;
    case 'new':newDoc(b.dataset.t,b.dataset.k||'');break;
    case 'open':{var od=getDoc(b.dataset.id);if(od)go(od.status==='entwurf'?'edit':'show',od.id);break;}
    case 'filter':docFilter=b.dataset.f;if(view!=='docs')go('docs');else renderDocs();break;
    /* Kunden */
    case 'kunde':kundeSheet(b.dataset.id);break;
    case 'kunde-new':kundeSheet('');break;
    case 'kunde-new-for':kundeSheet('',cur);break;
    case 'kunde-save':kundeSave(b.dataset.id);break;
    case 'kunde-del':{var kk=getK(b.dataset.id);if(kk){D.kunden.splice(D.kunden.indexOf(kk),1);store();closeSheet();render();toast('Kunde gelöscht.');}break;}
    /* Artikel */
    case 'art':artSheet(b.dataset.id);break;
    case 'art-new':artSheet('');break;
    case 'art-save':artSave(b.dataset.id);break;
    case 'art-del':{var aa=getA(b.dataset.id);if(aa){D.artikel.splice(D.artikel.indexOf(aa),1);store();closeSheet();render();}break;}
    /* Editor */
    case 'etyp':if(d&&d.status==='entwurf'&&d.typ!==b.dataset.t){var ot=d.typ;d.typ=b.dataset.t;if(!d.intro||d.intro===D.set['intro'+ot])d.intro=D.set['intro'+d.typ];if(!d.outro||d.outro===D.set['outro'+ot])d.outro=D.set['outro'+d.typ];store();renderEdit();}break;
    case 'pickk':pickKunde();break;
    case 'abschlag':if(d){d.abschlag=b.checked;if(d.abschlag)d.abz=[];store();renderEdit();}break;
    case 'abz-del':if(d&&d.abz){d.abz.splice(i,1);store();renderEdit();}break;
    case 'abz-pick':if(d)openSheet('<h3>Abschläge abziehen</h3><p class="hint">Bezahlte oder offene Abschlagsrechnungen dieses Kunden:</p><div class="list">'+abschlaegeFor(d).map(function(x){return '<button class="drow" data-act="abz-add" data-id="'+x.id+'"><div class="tx"><b>'+esc(x.nr)+'</b><small>'+dDE(x.datum)+' · '+(STL[stat(x)]||[''])[0]+'</small></div><div class="am"><b>'+eur(calc(x).gross)+'</b></div></button>';}).join('')+'</div>');break;
    case 'abz-add':{var ax=getDoc(b.dataset.id);if(d&&ax){var cx=calc(ax);d.abz=d.abz||[];d.abz.push({id:ax.id,nr:ax.nr,datum:ax.datum,net:cx.net,gross:cx.gross});store();closeSheet();renderEdit();}break;}
    case 'setk':if(d){d.kundeId=b.dataset.id;store();closeSheet();renderEdit();}break;
    case 'pickart':pickArtikel();break;
    case 'seta':{var ar=getA(b.dataset.id);if(d&&ar){var last=d.pos[d.pos.length-1];var np={t:ar.name,d:ar.beschr||'',m:1,e:ar.einheit||'',p:+ar.preis||0,u:ar.ust==null?+D.set.ust:+ar.ust};
      if(last&&!last.t&&!cents(last.p))d.pos[d.pos.length-1]=np;else d.pos.push(np);store();closeSheet();renderEdit();toast('Eingefügt: '+ar.name);}break;}
    case 'padd':if(d){d.pos.push({t:'',d:'',m:1,e:'Stück',p:0,u:+D.set.ust});store();renderEdit();var ins=$$('#posList .pos');var lp=ins[ins.length-1];if(lp){lp.scrollIntoView({block:'center'});var ti=$('input',lp);if(ti)ti.focus();}}break;
    case 'pdel':if(d&&d.pos.length>1){d.pos.splice(i,1);store();renderEdit();}break;
    case 'pup':if(d&&i>0){var t0=d.pos[i];d.pos[i]=d.pos[i-1];d.pos[i-1]=t0;store();renderEdit();}break;
    case 'preview':if(d)openPdf(d);break;
    case 'finish':store();finishSheet();break;
    case 'finish-go':finishDoc();break;
    case 'ddel':if(d&&(d.status==='entwurf'||isOff(d.typ))){openSheet('<h3>'+(d.status==='entwurf'?'Entwurf':'Angebot')+' löschen?</h3><button class="btn pri wide" data-act="ddel-go" style="background:var(--bad);color:#fff">Löschen</button><button class="btn wide" data-act="close">Abbrechen</button>');}break;
    case 'fdel':if(d&&d.status!=='entwurf'){var ln=lastNrInfo(d),sentish=!d.alt&&(d.mahn&&d.mahn.length||d.status==='bezahlt');
      openSheet('<h3>'+esc(docName(d)+' '+d.nr)+' löschen?</h3>'+
        (d.alt?'<div class="srow"><small style="color:var(--fg)">Die nachgetragene Rechnung wird aus der App entfernt. Ein angehängtes Original-PDF bleibt im Download-Ordner.</small></div>':
        '<div class="note bad"><b>Wichtig:</b> Rechnungen, die schon beim Kunden sind, musst du 8 Jahre aufbewahren und darfst sie nicht einfach löschen – dafür gibt es <b>Stornieren</b>. Löschen ist für Test- oder Fehlrechnungen gedacht, die noch nicht verschickt wurden.'+(sentish?'<br>Diese Rechnung ist bezahlt oder wurde schon gemahnt.':'')+'</div>')+
        (ln?'<label class="srow line" style="gap:10px"><div style="flex:1"><b>Nummer '+esc(d.nr)+' wieder freigeben</b><br><small>Die nächste Rechnung bekommt dann wieder diese Nummer – so bleiben die Nummern lückenlos.</small></div><input type="checkbox" class="sw" id="fdelNr" checked></label>':
          (!d.alt&&!isOff(d.typ)?'<p class="hint">Es ist nicht die letzte Nummer – dadurch entsteht eine Lücke in den Rechnungsnummern. Notier dir am besten, warum.</p>':''))+
        '<button class="btn pri wide" data-act="fdel-go" style="background:var(--bad);color:#fff">'+ic('trash')+'Endgültig löschen</button>'+
        (d.typ==='RE'&&!d.alt&&(d.status==='offen'||d.status==='bezahlt')?'<button class="btn wide" data-act="storno">'+ic('x')+'Lieber stornieren</button>':'')+
        '<button class="btn wide" data-act="close">Abbrechen</button>');}break;
    case 'fdel-go':if(d){var free=$('#fdelNr')&&$('#fdelNr').checked,info=lastNrInfo(d);
      if(d.typ==='ST'&&d.ref){var o=D.docs.filter(function(x){return x.nr===d.ref&&x.status==='storniert';})[0];if(o){o.status=o.bezahltAm?'bezahlt':'offen';delete o.stornoNr;}}
      D.docs.forEach(function(x){if(x.typ==='ST'&&x.ref===d.nr&&d.stornoNr===x.nr){x.refGeloescht=true;}});
      if(free&&info)D.seq[info.key]=info.n-1;
      var nr=d.nr;D.docs.splice(D.docs.indexOf(d),1);store();closeSheet();cur=null;back=[];go('docs');
      toast(nr+' gelöscht.'+(free&&info?' Die Nummer wird wieder vergeben.':''),5000);}break;
    case 'ddel-go':if(d){D.docs.splice(D.docs.indexOf(d),1);store();closeSheet();cur=null;back=[];go('docs');toast('Gelöscht.');}break;
    /* Fertiger Beleg */
    case 'pdf':if(d)openPdf(d);break;
    case 'pvclose':closePv();break;
    case 'pvext':pvExternal();break;
    case 'pvshare':if(pv&&!pv.d){try{if(R)await R.share({data:pv.b64,name:pv.name,mime:'application/pdf',subject:pv.name,text:'',email:'',title:'Senden mit'});else webDownload(pv.b64,pv.name,'application/pdf');}catch(x){toast(errText(x));}break;}if(pv){if(pv.orig)shareOrig(pv.d);else sharePdf(pv.d,false,pv.mode);}break;
    case 'pvmail':if(pv&&!pv.d){try{if(R)await R.share({data:pv.b64,name:pv.name,mime:'application/pdf',subject:pv.name,text:'',email:'',title:'E-Mail-App wählen'});}catch(x){toast(errText(x));}break;}if(pv){if(pv.orig)shareOrig(pv.d);else sharePdf(pv.d,true,pv.mode);}break;
    case 'pvzoom':b.classList.toggle('z');break;
    case 'share':if(d)sharePdf(d,false);break;
    case 'mail':if(d)sharePdf(d,true);break;
    case 'savepdf':if(d)savePdf(d);break;
    case 'paid':if(d)openSheet('<h3>Als bezahlt markieren</h3><div class="srow"><b>'+esc(d.nr)+' · '+eur(calc(d).pay)+'</b><label class="fl"><span>Zahlung eingegangen am</span><input type="date" id="paidAt" value="'+today()+'"></label><label class="fl"><span>Eingegangener Betrag €</span><input type="text" inputmode="decimal" id="paidAmt" value="'+money(calc(d).pay)+'"></label>'+(skontoInfo(d)?'<small>Mit Skonto: '+eur(skontoInfo(d).zahl)+'</small>':'')+'</div><button class="btn grn wide" data-act="paid-go">'+ic('check')+'Bezahlt</button><button class="btn wide" data-act="close">Abbrechen</button>');break;
    case 'paid-go':if(d){d.status='bezahlt';d.bezahltAm=$('#paidAt').value||today();var pa=cents(num($('#paidAmt').value));if(pa&&pa!==calc(d).pay)d.bezahltBetrag=pa;else delete d.bezahltBetrag;store();closeSheet();renderShow();toast('Super, '+d.nr+' ist bezahlt.');}break;
    case 'new-alt':newDoc('RE',d&&d.alt?d.kundeId:'',true);break;
    case 'altku':if(d){d.kuAlt=b.checked;store();renderEdit();}break;
    case 'origpick':pickFile('orig','application/pdf');break;
    case 'origview':if(d)openOrig(d);break;
    case 'origshare':if(d)shareOrig(d);break;
    case 'altedit':if(d&&d.alt){d.status='entwurf';d.kuAlt=d.ku;store();go('edit',d.id);}break;
    case 'unpaid':if(d){d.status=d.gs?'gutschrift':'offen';delete d.bezahltAm;delete d.bezahltBetrag;store();renderShow();}break;
    case 'remind':if(d&&window.remindSheet){remindSheet(d);break;}if(d)openSheet('<h3>Zahlungserinnerung</h3><p class="hint">Freundliches Schreiben mit Betrag, neuer Frist (7 Tage) und GiroCode.</p><div class="acts"><button class="btn" data-act="rem-pdf">'+ic('eye')+'Ansehen</button><button class="btn" data-act="rem-mail">'+ic('mail')+'Per E-Mail</button><button class="btn" data-act="rem-share">'+ic('share')+'Teilen</button><button class="btn" data-act="rem-save">'+ic('down')+'Speichern</button></div>');break;
    case 'rem-pdf':if(d){closeSheet();openPdf(d,'erinnerung');}break;
    case 'rem-mail':if(d){d.erinnert=today();store();sharePdf(d,true,'erinnerung');}break;
    case 'rem-share':if(d){d.erinnert=today();store();sharePdf(d,false,'erinnerung');}break;
    case 'rem-save':if(d)savePdf(d,false,'erinnerung');break;
    case 'storno':if(d)openSheet('<h3>Rechnung stornieren?</h3><div class="srow"><b>'+esc(d.nr)+' · '+eur(calc(d).pay)+'</b><small>Es wird eine Stornorechnung mit eigener Nummer erstellt, die den Betrag aufhebt. Die Original-Rechnung bleibt als „Storniert“ erhalten. Danach kannst du eine korrigierte Rechnung schreiben.</small></div><button class="btn pri wide" data-act="storno-go">Stornorechnung erstellen</button><button class="btn wide" data-act="close">Abbrechen</button>');break;
    case 'storno-go':if(d){var s=stornoDoc(d);closeSheet();cur=s.id;renderShow();$('#main').scrollTop=0;toast('Stornorechnung '+s.nr+' erstellt.');
      if(D.set.autoPdf)savePdf(s,true);
      setTimeout(function(){openSheet('<h3>Korrigierte Rechnung schreiben?</h3><p class="hint">Ich lege einen neuen Entwurf mit den Positionen der alten Rechnung an. Den kannst du dann korrigieren.</p><button class="btn pri wide" data-act="dup-of" data-id="'+d.id+'">Ja, neuen Entwurf</button><button class="btn wide" data-act="close">Nein danke</button>');},600);}break;
    case 'dup-of':{var src=getDoc(b.dataset.id);if(src){var nd=cloneDoc(src,'RE');closeSheet();go('edit',nd.id);}break;}
    case 'dup':if(d){var nd2=cloneDoc(d,d.typ==='ST'?'RE':d.typ);go('edit',nd2.id);toast('Kopie als Entwurf angelegt.');}break;
    case 'toLS':if(d){var nl=cloneDoc(d,'LS');if(d.typ==='AN')d.status='angenommen';store();go('edit',nl.id);toast('Lieferschein angelegt.');}break;
    case 'toRE':if(d){var nd3=cloneDoc(d,'RE');d.status=d.typ==='AN'?'angenommen':'erledigt';store();go('edit',nd3.id);toast('Rechnung aus '+docName(d)+' '+d.nr+' angelegt.');}break;
    case 'anno':if(d){d.status='abgelehnt';store();renderShow();}break;
    case 'anopen':if(d){d.status='offen';store();renderShow();}break;
    /* Einstellungen */
    case 'set-firm':formSheet('Firmendaten',FF,D.firm,'firm-save','<p class="hint">Steuernummer oder USt-IdNr. muss auf jeder Rechnung stehen.</p>');break;
    case 'firm-save':readS(D.firm);store();closeSheet();render();toast('Firmendaten gespeichert.');break;
    case 'set-bank':formSheet('Bankverbindung',BF,D.firm,'bank-save','<p class="hint">PayPal: Wenn du einen PayPal.me-Link hast, kommt ein PayPal-QR-Code mit dem Rechnungsbetrag auf die Rechnung. Den Link findest du in der PayPal-App unter Profil › PayPal.me. Achtung: Für geschäftliche Zahlungen berechnet PayPal Gebühren.</p>');break;
    case 'bank-save':readS(D.firm);D.firm.iban=String(D.firm.iban||'').toUpperCase().replace(/\s+/g,'').replace(/(.{4})/g,'$1 ').trim();D.firm.paypal=ppName(D.firm);store();closeSheet();toast('Bankverbindung gespeichert.');break;
    case 'set-tax':taxSheet();break;
    case 'tax-save':D.set.ku=$('#kuSw').checked;if($('#ustDef'))D.set.ust=+$('#ustDef').value;store();closeSheet();render();toast('Gespeichert.');break;
    case 'set-nr':nrSheet();break;
    case 'nr-save':{var y=today().slice(0,4);D.set.preRE=$('#preRE').value.trim();D.set.preAN=$('#preAN').value.trim();
      D.seq['RE-'+y]=Math.max(0,(parseInt($('#nRE').value,10)||1)-1);D.seq['AN-'+y]=Math.max(0,(parseInt($('#nAN').value,10)||1)-1);store();closeSheet();toast('Nächste Rechnung: '+peekNr('RE'));break;}
    case 'set-text':textSheet();break;
    case 'text-save':readS(D.set);D.set.ziel=Math.max(0,parseInt(D.set.ziel,10)||0);D.set.gueltig=Math.max(0,parseInt(D.set.gueltig,10)||0);store();closeSheet();toast('Texte gespeichert.');break;
    case 'set-logo':logoSheet();break;
    case 'logo-pick':pickFile('logo','image/*');break;
    case 'logo-del':delete D.firm.logo;store();logoSheet();break;
    case 'set-data':dataSheet();break;
    case 'exp-csv':exportFile(csvFor($('#expY').value),'Rechnungen '+$('#expY').value+'.csv','text/csv',false,$('#expY').value);break;
    case 'exp-share':exportFile(csvFor($('#expY').value),'Rechnungen '+$('#expY').value+'.csv','text/csv',true);break;
    case 'exp-pdfs':exportPdfs($('#expY').value);break;
    case 'bak-save':exportFile(JSON.stringify(D),'Fox-Rechnung-Sicherung '+today()+'.json','application/json',false);break;
    case 'bak-share':exportFile(JSON.stringify(D),'Fox-Rechnung-Sicherung '+today()+'.json','application/json',true);break;
    case 'bak-load':pickFile('backup','application/json,.json,*/*');break;
    case 'imp-go':if(window._imp){D=window._imp;D.firm=D.firm||{};D.kunden=D.kunden||[];D.artikel=D.artikel||[];D.seq=D.seq||{};D.set=Object.assign({},DEF,D.set||{});window._imp=null;store();closeSheet();go('home');toast('Sicherung geladen.');}break;
    case 'upd':closeSheet();checkUpdate(true);break;
    case 'updgo':doUpdate();break;
  }
});
document.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.type==='search')e.target.blur();});

/* ================= Start ================= */
if(view==='edit'||view==='show')view='home';
render();
setTimeout(function(){$('#splash').classList.add('hide');},900);
if(isNative()&&D.set.autoUpd){
  var lastU=0;try{lastU=Number(localStorage.getItem('fr-upd-t')||0);}catch(e){}
  if(Date.now()-lastU>6*3600e3){try{localStorage.setItem('fr-upd-t',String(Date.now()));}catch(e){}setTimeout(function(){checkUpdate(false);},3000);}
}
