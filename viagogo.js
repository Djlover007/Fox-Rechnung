'use strict';
/* ================= viagogo: Bestellungen, Verkäufe und Auszahlungen aus dem E-Mail-Postfach =================
   Liest per IMAP alle Mails von viagogo (gleiches App-Passwort wie beim Senden, Einstellungen › E-Mail-Versand).
   Kauf → Ausgabe mit Beleg, Verkauf → Einnahme (Beleg „VG-…“ an viagogo), Auszahlung → Verkauf als bezahlt.
   Alles landet im Archiv D.vgTx (wird mit dem PC abgeglichen). */
D.vg=D.vg||{};D.vgTx=D.vgTx||[];
if(window.SYNC_COLS&&SYNC_COLS.indexOf('vgTx')<0)SYNC_COLS.push('vgTx');
var VG={busy:false,y:today().slice(0,4),q:'',M:null};
var VGT={kauf:'Kauf',verkauf:'Verkauf',auszahlung:'Auszahlung',info:'Sonstiges'};
var IMAPH={gmail:'imap.gmail.com',gmx:'imap.gmx.net',webde:'imap.web.de',tonline:'secureimap.t-online.de',icloud:'imap.mail.me.com',ionos:'imap.ionos.de',strato:'imap.strato.de',outlook:'outlook.office365.com'};
function vgImapHost(){var s=smtp()||{};if(s.imap)return s.imap;return IMAPH[s.prov]||String(s.host||'').replace(/^(smtp|mail|securesmtp)[.-]/i,'imap.');}
function vgReady(){var s=smtp();return !!(R&&R.mailFetch&&s&&s.user&&mailHas);}
function getVG(id){for(var i=0;i<D.vgTx.length;i++)if(D.vgTx[i].id===id)return D.vgTx[i];return null;}

/* ---------- Mail lesen und verstehen ---------- */
var VGINV=/[͏­؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁤⁪-⁯ㅤ﻿ﾠ]/g;
function vgHtmlText(h){
  if(!h)return '';
  try{
    var d=new DOMParser().parseFromString(String(h),'text/html');
    d.querySelectorAll('style,script,head,title,meta,link,img,svg,[hidden]').forEach(function(x){x.remove();});
    d.querySelectorAll('[style]').forEach(function(x){if(/display\s*:\s*none|max-height\s*:\s*0|font-size\s*:\s*0|opacity\s*:\s*0/i.test(x.getAttribute('style')))x.remove();});
    d.querySelectorAll('br').forEach(function(x){x.replaceWith('\n');});
    d.querySelectorAll('p,div,tr,h1,h2,h3,h4,h5,h6,li,table,section').forEach(function(x){x.append('\n');});
    d.querySelectorAll('td,th').forEach(function(x){x.append(' ');});
    return d.body?d.body.textContent:'';
  }catch(e){return String(h).replace(/<[^>]+>/g,' ');}
}
function vgClean(t){return String(t||'').replace(VGINV,'').replace(/\r/g,'').replace(/https?:\/\/\S{60,}/g,'').replace(/[ \t   ]+/g,' ').replace(/ ?\n ?/g,'\n').replace(/\n{3,}/g,'\n\n').trim();}
function vgNum(s){/* "1.234,50" / "1,234.50" / "95.00" → Cent */
  s=String(s).replace(/\s/g,'');
  if(/,\d{2}$/.test(s))s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'');
  var v=parseFloat(s);return isNaN(v)?null:Math.round(v*100);
}
var VGAMT=/(?:(€|EUR|CHF|GBP|£|USD|\$)\s*(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?))|(?:(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{2})|\d+[.,]\d{2})\s*(€|EUR|CHF|GBP|£|USD|\$))/;
function vgCur(c){c=String(c||'');return /€|EUR/i.test(c)?'EUR':/£|GBP/i.test(c)?'GBP':/CHF/i.test(c)?'CHF':/\$|USD/i.test(c)?'USD':'EUR';}
function vgAmtAfter(text,labels){
  var lines=text.split('\n');
  for(var k=0;k<labels.length;k++){
    for(var i=0;i<lines.length;i++){
      if(!labels[k].test(lines[i]))continue;
      var seg=lines[i].slice(lines[i].search(labels[k]))+' '+(lines[i+1]||'')+' '+(lines[i+2]||'');
      var m=seg.match(VGAMT);if(m){var c=vgNum(m[2]||m[3]);if(c!=null&&c>0)return {c:c,cur:vgCur(m[1]||m[4])};}
    }
  }
  return null;
}
function vgParse(m){
  var text=vgClean(m.html?vgHtmlText(m.html):m.text);if(text.length<40&&m.text)text=vgClean(m.text);
  var sub=String(m.subject||''),all=sub+'\n'+text,typ='info';
  if(/auszahlung|zahlung (wurde |ist )?(gesendet|veranlasst|überwiesen|unterwegs)|payment (has been )?sent|payout|we('ve| have) paid you|geld (ist )?unterwegs/i.test(all))typ='auszahlung';
  if(/verkauft|verkaufsbestätigung|bestätigung (ihres|deines) verkaufs|ihre tickets wurden|deine tickets wurden|you('ve)? sold|sale confirm|your tickets (have )?sold|ticket(s)? sold/i.test(sub)||(typ==='info'&&/sie haben .* verkauft|du hast .* verkauft|you sold/i.test(text)))typ='verkauf';
  else if(typ==='info'&&/bestellbestätigung|bestellung|order confirm|your order|ihr(e)? kauf|dein kauf|purchase|buchungsbestätigung|tickets? (sind|ist) (unterwegs|bereit)|zahlungsbestätigung|rechnung|receipt|invoice/i.test(sub))typ='kauf';
  if(/newsletter|empfehlungen|recommended for you|nicht verpassen|jetzt sichern|% rabatt|sale ends|abmelden.*newsletter/i.test(sub))typ='info';
  var nr=(all.match(/(?:bestell|auftrags|verkaufs?|order|sale|buchungs|referenz|reference)[\s-]*(?:nummer|nr\.?|id|number|no\.?)?\s*[:#]?\s*#?\s*((?=[A-Z-]*\d)[A-Z0-9][A-Z0-9-]{4,})/i)||all.match(/#\s?(\d{6,})/)||[])[1]||'';
  if(/^(nummer|number|bestellung|order)$/i.test(nr))nr='';
  var L={kauf:[/gesamt(betrag|summe|preis)?|total|summe|bezahlt|zu zahlen|amount paid|order total|rechnungsbetrag/i,/preis|price|betrag|amount/i],
    verkauf:[/sie erhalten|du erhältst|you('ll| will)? (receive|get)|auszahlungsbetrag|ihr erlös|dein erlös|verkaufserlös|erlös|proceeds|payout|zahlung an sie/i,/gesamt|total|betrag|amount|preis|price/i],
    auszahlung:[/auszahlung|ausgezahlt|betrag|amount|summe|total|gesamt/i],info:[/gesamt|total|betrag|amount/i]};
  var a=vgAmtAfter(text,L[typ])||vgAmtAfter(sub,[/./]);
  var ev='',em=text.match(/(?:veranstaltung|event|tickets? für|tickets? for|für die veranstaltung)\s*[:\-–]?\s*\n?\s*([^\n]{4,90})/i);
  if(em)ev=em[1].trim();
  if(!ev||/^(datum|date|ort|venue|bestell|order)/i.test(ev))ev=sub.replace(/^(re|aw|fwd?|wg)\s*:\s*/i,'').replace(/viagogo|bestellbestätigung|bestätigung|ihre|deine|bestellung|order confirmation|verkauft|tickets wurden|[:\-–|]+/gi,' ').replace(/\s+/g,' ').trim();
  var q=(text.match(/(\d{1,2})\s*(?:x\s*)?(?:tickets?|karten|eintrittskarten)\b/i)||[])[1];
  var dt=new Date(+m.date||Date.now());
  return {id:String(m.id),datum:iso(dt),zeit:pad(dt.getHours(),2)+':'+pad(dt.getMinutes(),2),typ:typ,c:a?a.c:0,cur:a?a.cur:'EUR',nr:nr,event:ev.slice(0,90),anz:q?+q:0,
    betreff:sub.slice(0,200),from:String(m.from||'').slice(0,120),text:text.slice(0,8000),neu:true};
}

/* ---------- Original-Mail (HTML) lokal in IndexedDB, damit sie wie in Gmail aussieht ---------- */
function vgDb(){return new Promise(function(ok,no){try{var r=indexedDB.open('fox-rechnung');r.onsuccess=function(){ok(r.result);};r.onerror=function(){no(r.error);};}catch(e){no(e);}});}
async function vgHtmlPut(id,html){try{var db=await vgDb();await new Promise(function(ok){var tx=db.transaction('daten','readwrite');tx.objectStore('daten').put(html,'vgm:'+id);tx.oncomplete=ok;tx.onerror=ok;});return true;}catch(e){return false;}}
async function vgHtmlGet(id){try{var db=await vgDb();return await new Promise(function(ok){var tx=db.transaction('daten','readonly'),q=tx.objectStore('daten').get('vgm:'+id);q.onsuccess=function(){ok(q.result||'');};q.onerror=function(){ok('');};});}catch(e){return '';}}
function vgSafeHtml(h){
  var d=new DOMParser().parseFromString(String(h),'text/html');
  d.querySelectorAll('script,iframe,object,embed,form,meta[http-equiv],link[rel=import]').forEach(function(x){x.remove();});
  d.querySelectorAll('*').forEach(function(x){for(var i=x.attributes.length-1;i>=0;i--){var a=x.attributes[i];if(/^on/i.test(a.name)||/^\s*javascript:/i.test(a.value))x.removeAttribute(a.name);}});
  var b=d.createElement('base');b.target='_blank';d.head.prepend(b);
  var st=d.createElement('style');st.textContent='body{margin:8px;font-family:Arial,sans-serif;word-wrap:break-word}img{max-width:100%;height:auto}table{max-width:100%!important}';d.head.append(st);
  return '<!DOCTYPE html>'+d.documentElement.outerHTML;
}

/* ---------- Abruf ---------- */
async function vgRun(o){
  o=o||{};if(VG.busy)return;
  if(!vgReady()){if(!o.silent)vgSetSheet();return;}
  VG.busy=true;
  var since=o.from||(D.vg.last?iso(new Date(new Date(D.vg.last+'T12:00:00').getTime()-5*864e5)):(+today().slice(0,4)-1)+'-01-01');
  if(!o.silent)openSheet('<h3>viagogo-Mails werden gesucht …</h3><div class="srow"><b><span class="spin"></span> Postfach '+esc(smtp().user)+'</b><small>Ab '+dDE(since)+'. Bei vielen Mails kann das eine Minute dauern.</small></div>');
  try{
    var old=D.vgTx.filter(function(t){return !t.h;}).map(function(t){return t.datum;}).sort()[0];
    if(old&&old<since)since=old;
    var s=smtp(),skip=D.vgTx.filter(function(t){return t.h;}).map(function(t){return t.id;});
    var r=await R.mailFetch({host:vgImapHost(),user:s.user,from:D.vg.from||'viagogo',since:since,max:300,skip:skip});
    var mails=(r&&r.mails)||[],neu=[];
    for(var i=0;i<mails.length;i++){
      var t=vgParse(mails[i]),ex=getVG(t.id);
      t.h=mails[i].html&&await vgHtmlPut(t.id,mails[i].html)?1:2;
      if(ex){/* schon im Archiv: nur Text und Original auffrischen, Zuordnung bleibt */
        ex.text=t.text;ex.h=t.h;if(ex.neu){ex.typ=t.typ;ex.c=t.c;ex.nr=t.nr;ex.event=t.event;ex.anz=t.anz;}else{if(!ex.nr)ex.nr=t.nr;if(!ex.event||/^\s*$/.test(ex.event))ex.event=t.event;}continue;}
      t.pdf=(mails[i].atts||[])[0]||null;/* nur bis zur Übernahme im Speicher, nicht im Archiv */
      neu.push(t);
    }
    VG.pdfs=VG.pdfs||{};
    neu.forEach(function(t){if(t.pdf){VG.pdfs[t.id]=t.pdf;}delete t.pdf;D.vgTx.push(t);});
    D.vgTx.sort(function(a,b){return (b.datum+b.zeit).localeCompare(a.datum+a.zeit);});
    D.vg.last=today();D.vg.lastRun=Date.now();D.vg.err='';store();VG.busy=false;
    var open=D.vgTx.filter(function(t){return t.neu;}).length;
    if(o.silent){if(neu.length){toast('viagogo: '+neu.length+' neue Mail'+(neu.length===1?'':'s')+' gefunden.',5000);if(view==='viagogo'||view==='home')render();}return;}
    openSheet('<h3>viagogo abgerufen</h3><div class="srow"><b>'+neu.length+' neue viagogo-Mail'+(neu.length===1?'':'s')+'</b><small>'+(r.total||0)+' viagogo-Mails seit '+dDE(since)+' im Ordner „'+esc(r.folder||'Posteingang')+'“.</small></div>'+
      (open?'<button class="btn pri wide" data-act="vg-check">'+ic('check')+open+' prüfen und übernehmen</button>':'')+'<button class="btn wide" data-act="vg-view">Zum viagogo-Archiv</button>');
    if(view==='viagogo')render();
  }catch(e){
    VG.busy=false;var msg=errText(e);D.vg.err=msg.slice(0,200);try{store();}catch(x){}
    if(o.silent)return;
    openSheet('<h3>Abruf nicht möglich</h3><div class="srow"><small style="color:var(--fg)">'+esc(msg)+'</small><small>Postfach-Server: '+esc(vgImapHost())+'</small></div><button class="btn wide" data-act="vg-set">Einstellungen prüfen</button>');
  }
}
function vgRangeSheet(){
  var y=today().slice(0,4);
  openSheet('<h3>viagogo abrufen</h3><div class="srow"><small>Gesucht werden alle Mails von viagogo in deinem Postfach '+esc((smtp()||{}).user||'')+' – auch archivierte.</small></div>'+
    '<button class="btn pri wide" data-act="vg-run">'+(D.vg.last?'Seit letztem Abruf ('+dDE(D.vg.last)+')':'Seit 1.1.'+(+y-1))+'</button>'+
    '<button class="btn wide" data-act="vg-run" data-from="'+y+'-01-01">Ganzes Jahr '+y+'</button>'+
    '<div class="srow"><label class="fl"><span>Ab Datum</span><input type="date" id="vgF" value="'+(+y-3)+'-01-01"></label><button class="btn sm" data-act="vg-run-own">Ab diesem Datum abrufen</button></div>');
}

/* ---------- Prüfen und übernehmen ---------- */
function vgCheck(){
  var L=D.vgTx.filter(function(t){return t.neu;}).slice().reverse();
  if(!L.length){toast('Keine neuen viagogo-Mails.');return;}
  VG.M=L.map(function(t){return {t:t,typ:t.typ,on:t.typ!=='info'&&t.c>0};});
  vgCheckSheet();
}
function vgCheckSheet(){
  var h='<h3>viagogo prüfen</h3><div class="srow"><small>Ich habe die Mails vorsortiert. Bitte Art und Betrag kurz prüfen. <b>Kauf</b> wird eine Ausgabe, <b>Verkauf</b> eine Einnahme (Beleg an viagogo), <b>Auszahlung</b> markiert passende Verkäufe als bezahlt.</small></div>';
  VG.M.forEach(function(x,i){
    var t=x.t;
    h+='<div class="srow" style="gap:6px"><div class="row" style="gap:10px;align-items:center"><div style="flex:1;min-width:0"><b>'+esc(t.event||t.betreff||'viagogo')+'</b><br><small>'+dDE(t.datum)+(t.nr?' · Nr. '+esc(t.nr):'')+(t.anz?' · '+t.anz+' Tickets':'')+(VG.pdfs&&VG.pdfs[t.id]?' · PDF-Anhang':'')+'</small><br><small class="hint">'+esc(t.betreff)+'</small></div>'+
      '<input type="checkbox" class="sw" data-vgo="'+i+'"'+(x.on?' checked':'')+'></div>'+
      '<div class="g2"><label class="fl"><span>Art</span><select data-vgt="'+i+'">'+Object.keys(VGT).map(function(k){return '<option value="'+k+'"'+(x.typ===k?' selected':'')+'>'+VGT[k]+'</option>';}).join('')+'</select></label>'+
      '<label class="fl"><span>Betrag '+(t.cur!=='EUR'?esc(t.cur):'€')+'</span><input type="text" inputmode="decimal" data-vgc="'+i+'" value="'+(t.c?money(t.c):'')+'"></label></div>'+
      '<button class="btn sm" data-act="vg-mail" data-id="'+esc(t.id)+'">'+ic('eye')+'Mail ansehen</button></div>';
  });
  h+='<button class="btn pri wide" data-act="vg-apply">'+ic('check')+'Übernehmen</button><p class="hint">Nicht Angehaktes bleibt nur im viagogo-Archiv.</p>';
  openSheet(h);
}
document.addEventListener('change',function(e){
  var t=e.target;if(!VG.M)return;
  if(t.dataset.vgo!=null)VG.M[+t.dataset.vgo].on=t.checked;
  if(t.dataset.vgt!=null){var x=VG.M[+t.dataset.vgt];x.typ=t.value;if(t.value!=='info'&&x.t.c>0){x.on=true;var cb=document.querySelector('[data-vgo="'+t.dataset.vgt+'"]');if(cb)cb.checked=true;}}
  if(t.dataset.vgc!=null){var v=impAmt(t.value);if(!isNaN(v))VG.M[+t.dataset.vgc].t.c=Math.abs(cents(v));}
});
function vgKunde(){
  var k=D.kunden.filter(function(k){return /viagogo/i.test((k.firma||'')+' '+(k.name||''));})[0];
  if(!k){k={id:uid(),firma:'viagogo',name:'',email:'',str:'',plz:'',ort:'',notiz:'Ticket-Marktplatz (automatisch angelegt)'};D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;D.kunden.push(k);}
  return k;
}
async function vgBelegB64(t){
  if(VG.pdfs&&VG.pdfs[t.id])return {b64:VG.pdfs[t.id].data,name:VG.pdfs[t.id].name};
  return {b64:pdfB64(vgMailPdf(t)),name:vgPdfName(t)};
}
async function vgToAus(t){
  var a={id:uid(),datum:t.datum,c:t.c,lieferant:'viagogo',kat:'Material / Waren',zart:'',notiz:('Tickets: '+(t.event||'')+(t.anz?' ('+t.anz+' St.)':'')+(t.nr?' · Bestellung '+t.nr:'')).slice(0,120),vg:t.id};
  try{var b=await vgBelegB64(t);await ausStore({b64:b.b64,name:b.name,type:'application/pdf'},a);}catch(e){console.error(e);}
  D.ausgaben.push(a);t.aus=a.id;t.typ='kauf';return a;
}
async function vgToDoc(t){
  var k=vgKunde(),ku=!!D.set.ku,gross=t.c/100,nr='VG-'+(t.nr||t.datum.replace(/-/g,''));
  var d={id:uid(),typ:'RE',alt:true,status:'offen',nr:nr,kundeId:k.id,datum:t.datum,leistung:t.datum,leistungBis:'',ziel:14,gueltig:0,betreff:'Ticketverkauf über viagogo',intro:'',outro:'',bezahltAm:'',kuAlt:ku,rabatt:0,
    pos:[{t:'Ticketverkauf'+(t.event?': '+t.event:'')+(t.anz?' ('+t.anz+' Tickets)':''),m:1,p:ku?gross:Math.round(gross/1.19*100)/100,u:ku?0:19}],created:Date.now(),vg:t.id};
  try{var b=await vgBelegB64(t);if(R){var s=await R.saveFile({data:b.b64,name:safe(nr+' viagogo')+'.pdf',mime:'application/pdf',folder:'Rechnungen '+t.datum.slice(0,4)});d.orig={uri:s.uri,path:s.path,name:safe(nr+' viagogo')+'.pdf'};}}catch(e){console.error(e);}
  D.docs.unshift(d);t.doc=d.id;t.typ='verkauf';return d;
}
function vgPayout(t){
  /* Auszahlung: passenden offenen viagogo-Verkauf (gleicher Betrag, sonst Summe aller offenen) als bezahlt markieren */
  var open=D.docs.filter(function(d){return d.vg&&d.status==='offen'&&d.datum<=t.datum;}).sort(function(a,b){return a.datum.localeCompare(b.datum);});
  var one=open.filter(function(d){return Math.abs(calc(d).pay-t.c)<=1;})[0],hit=one?[one]:[];
  if(!one){var sum=open.reduce(function(s,d){return s+calc(d).pay;},0);if(open.length&&Math.abs(sum-t.c)<=open.length)hit=open;}
  hit.forEach(function(d){d.status='bezahlt';d.bezahltAm=t.datum;});
  t.typ='auszahlung';if(hit.length)t.paid=hit.map(function(d){return d.id;});
  return hit.length;
}
async function vgApply(){
  openSheet('<h3>Wird übernommen …</h3><div class="srow"><span class="spin"></span></div>');
  var k=0,v=0,p=0,pend=[];
  for(var i=0;i<VG.M.length;i++){var x=VG.M[i],t=x.t;delete t.neu;t.typ=x.typ;if(!x.on||!t.c)continue;
    if(x.typ==='kauf'){await vgToAus(t);k++;}else if(x.typ==='verkauf'){await vgToDoc(t);v++;}else if(x.typ==='auszahlung')pend.push(t);}
  pend.forEach(function(t){p+=vgPayout(t);});
  VG.M=null;VG.pdfs={};store();closeSheet();render();
  toast([k?k+' Kauf'+(k===1?'':'e')+' als Ausgabe':'',v?v+' Verkauf'+(v===1?'':'e')+' als Einnahme':'',p?p+' Verkauf'+(p===1?'':'e')+' bezahlt':''].filter(Boolean).join(', ')||'Im viagogo-Archiv abgelegt.',5500);
}

/* ---------- Beleg aus der Mail (PDF) ---------- */
function vgPdfName(t){return safe('viagogo '+t.datum+' '+(VGT[t.typ]||'')+(t.nr?' '+t.nr:'')).slice(0,80)+'.pdf';}
function vgPdfSafe(x){return String(x||'').replace(VGINV,'').replace(/[–—]/g,'-').replace(/[‘’]/g,"'").replace(/[“”„]/g,'"').replace(/…/g,'...').replace(/[^\n\x20-\x7e -ÿ€]/g,'').replace(/[^\S\n]+/g,' ');}
function vgMailPdf(t){
  var P=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true}),L=20,W=170,y=20;
  P.setFont('helvetica','bold');P.setFontSize(16);P.setTextColor(60,140,40);P.text('viagogo',L,y);
  P.setFontSize(11);P.setTextColor(40,40,40);P.text(VGT[t.typ]||'E-Mail',L+W,y,{align:'right'});y+=8;
  P.setFont('helvetica','normal');P.setFontSize(9);P.setTextColor(100,100,100);
  [['Von',t.from],['Datum',dDE(t.datum)+(t.zeit?', '+t.zeit+' Uhr':'')],['Betreff',t.betreff],['Nummer',t.nr],['Betrag',t.c?money(t.c)+' '+(t.cur==='EUR'?'€':t.cur):'']].forEach(function(r){
    if(!r[1])return;P.text(r[0]+':',L,y);var w=P.splitTextToSize(vgPdfSafe(r[1]),W-25);P.setTextColor(30,30,30);P.text(w,L+25,y);P.setTextColor(100,100,100);y+=4.6*w.length;});
  y+=2;P.setDrawColor(210,210,210);P.line(L,y,L+W,y);y+=6;P.setFontSize(9.5);P.setTextColor(30,30,30);
  var lines=P.splitTextToSize(vgPdfSafe(t.text),W);
  lines.forEach(function(l){if(y>282){P.addPage();y=20;}P.text(l,L,y);y+=4.4;});
  P.setFontSize(7.5);P.setTextColor(140,140,140);P.text('Beleg aus der viagogo-E-Mail, erstellt von Fox Rechnung.',L,292);
  return P;
}

/* ---------- Archiv-Ansicht ---------- */
function vgYears(){var s={};s[today().slice(0,4)]=1;D.vgTx.forEach(function(t){s[String(t.datum).slice(0,4)]=1;});return Object.keys(s).sort().reverse();}
function vgList(y){var q=VG.q.toLowerCase();return D.vgTx.filter(function(t){return String(t.datum).slice(0,4)===y&&(!q||[t.event,t.betreff,t.nr,t.text].join(' ').toLowerCase().indexOf(q)>=0);});}
function renderViagogo(){
  var y=VG.y,list=vgList(y),kauf=0,verk=0,neu=D.vgTx.filter(function(t){return t.neu;}).length;
  list.forEach(function(t){if(t.aus)kauf+=t.c;if(t.doc)verk+=t.c;});
  var h='<div class="view"><div class="kpi"><b style="font-size:1.15rem">viagogo</b><small class="hint">'+(vgReady()?'über '+esc(smtp().user):'Postfach nicht eingerichtet')+(D.vg.last?' · abgerufen '+dDE(D.vg.last):'')+'</small></div>';
  if(D.vg.err)h+='<div class="note">'+esc(D.vg.err)+'</div>';
  h+='<div class="newrow">'+(vgReady()?'<button class="btn pri" data-act="vg-range">'+ic('down')+'Abrufen</button>':'<button class="btn pri" data-act="vg-set">'+ic('plus')+'Einrichten</button>')+'<button class="btn" data-act="vg-set">'+ic('gear')+'Einstellungen</button></div>';
  if(neu)h+='<button class="btn wide" data-act="vg-check" style="border-color:var(--brand)">'+ic('check')+neu+' neue Mail'+(neu===1?'':'s')+' prüfen</button>';
  h+='<div class="chips scroll">'+vgYears().map(function(x){return '<button class="chip" data-act="vg-y" data-y="'+x+'" aria-pressed="'+(x===y)+'">'+x+'</button>';}).join('')+'</div>';
  h+='<div class="tiles"><div class="tile ok"><small>Verkäufe '+y+'</small><b>'+eur(verk)+'</b></div><div class="tile warn"><small>Käufe '+y+'</small><b>'+eur(kauf)+'</b></div></div>';
  h+='<div class="srch">'+ic('search')+'<input type="search" id="vgQ" placeholder="Veranstaltung, Nummer" value="'+esc(VG.q)+'"></div><div class="list">';
  if(!list.length)h+='<div class="empty">'+ic('doc')+'<div>'+(D.vgTx.length?'Keine viagogo-Mails in '+y+'.':'Noch nichts abgerufen.')+'</div></div>';
  list.forEach(function(t){
    var tag=t.doc?' · ✓ Einnahme':t.aus?' · ✓ Ausgabe':t.paid?' · ✓ zugeordnet':t.neu?' · neu':'';
    h+='<button class="drow" data-act="vg-tx" data-id="'+esc(t.id)+'"'+(t.typ==='info'&&!t.neu?' style="opacity:.6"':'')+'><div class="tx"><b>'+esc(t.event||t.betreff||'viagogo')+'</b><small>'+(VGT[t.typ]||'')+' · '+dDE(t.datum)+tag+'</small></div><div class="am"><b style="color:'+(t.typ==='kauf'?'var(--bad)':t.typ==='info'?'var(--mut)':'var(--ok)')+'">'+(t.c?(t.typ==='kauf'?'-':'')+money(t.c)+' '+(t.cur==='EUR'?'€':esc(t.cur)):'')+'</b></div></button>';
  });
  $('#main').innerHTML=h+'</div></div>';
  var qi=$('#vgQ');if(qi)qi.addEventListener('input',function(){VG.q=qi.value;var p=qi.selectionStart;renderViagogo();var n=$('#vgQ');n.focus();try{n.setSelectionRange(p,p);}catch(e){}});
}
window.extraViews=window.extraViews||{};extraViews.viagogo=renderViagogo;
function vgTxSheet(id){
  var t=getVG(id);if(!t)return;VG.cur=id;
  var d=t.doc&&getDoc(t.doc),a=t.aus&&getAus(t.aus);
  var h='<h3>'+esc(t.event||'viagogo')+'</h3><div class="srow"><b>'+(VGT[t.typ]||'')+(t.c?' · '+money(t.c)+' '+(t.cur==='EUR'?'€':esc(t.cur)):'')+'</b><small>'+dDE(t.datum)+(t.zeit?', '+t.zeit+' Uhr':'')+(t.nr?' · Nr. '+esc(t.nr):'')+'</small><small class="hint">'+esc(t.betreff)+'</small></div>';
  if(d)h+='<button class="btn wide" data-act="pp-opendoc" data-id="'+d.id+'">'+ic('doc')+'Beleg '+esc(d.nr)+' öffnen</button>';
  if(a)h+='<button class="btn wide" data-act="pp-openaus" data-id="'+a.id+'">'+ic('doc')+'Ausgabe öffnen</button>';
  if(!d&&!a){
    h+='<div class="g2"><label class="fl"><span>Betrag</span><input type="text" inputmode="decimal" id="vgC" value="'+(t.c?money(t.c):'')+'"></label><label class="fl"><span>Art</span><select id="vgT">'+Object.keys(VGT).map(function(k){return '<option value="'+k+'"'+(t.typ===k?' selected':'')+'>'+VGT[k]+'</option>';}).join('')+'</select></label></div>'+
      '<button class="btn pri wide" data-act="vg-one">'+ic('check')+'Übernehmen</button>';
  }
  h+='<div class="g2"><button class="btn" data-act="vg-mail" data-id="'+esc(t.id)+'">'+ic('eye')+'Mail ansehen</button><button class="btn" data-act="vg-pdf">'+ic('share')+'Als PDF</button></div>';
  if(d||a)h+='<button class="btn wide" data-act="vg-unlink">Zuordnung lösen</button>';
  openSheet(h);
}
async function vgMailSheet(id,asText){
  var t=getVG(id);if(!t)return;
  var back=VG.M?'<button class="btn wide" data-act="vg-back">Zurück zur Prüfung</button>':'<button class="btn wide" data-act="vg-tx" data-id="'+esc(t.id)+'">Zurück</button>';
  var html=asText?'':await vgHtmlGet(id);
  var head='<h3>'+esc(t.betreff||'viagogo-Mail')+'</h3><div class="srow"><small>'+esc(t.from)+' · '+dDE(t.datum)+(t.zeit?', '+t.zeit+' Uhr':'')+'</small></div>';
  if(html){
    openSheet(head+'<iframe id="vgFrame" sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin" referrerpolicy="no-referrer" style="width:100%;height:62vh;border:1px solid var(--line);border-radius:12px;background:#fff"></iframe>'+
      '<button class="btn sm" data-act="vg-mailtext" data-id="'+esc(id)+'">Nur Text zeigen</button>'+back);
    var f=$('#vgFrame');if(f)f.srcdoc=vgSafeHtml(html);
  }else{
    openSheet(head+'<div class="srow" style="white-space:pre-wrap;font-size:.88rem;line-height:1.45;max-height:62vh;overflow:auto;word-break:break-word">'+esc(t.text||'(kein Text)')+'</div>'+
      (t.h===1?'<button class="btn sm" data-act="vg-mail" data-id="'+esc(id)+'">Original-Ansicht</button>':t.h?'':'<small class="hint">Für die Original-Ansicht einmal „Abrufen“ tippen – dann lädt die App die Mail neu.</small>')+back);
  }
}
/* ---------- Einrichtung ---------- */
async function vgSetSheet(){
  await mailCheck();
  var s=smtp(),ok=vgReady();
  var h='<h3>viagogo einrichten</h3>';
  if(!R||!R.mailFetch)h+='<div class="note">Der Abruf geht in der Handy- und Windows-App.</div>';
  h+='<div class="srow"><b>So funktioniert es</b><small>Fox Rechnung liest die Mails von viagogo direkt aus deinem Postfach – mit demselben App-Passwort wie beim E-Mail-Versand. Nichts wird gelöscht oder verändert.</small></div>';
  if(!s||!s.user||!mailHas)h+='<div class="srow"><b>Zuerst E-Mail einrichten</b><small>Unter Einstellungen › E-Mail-Versand dein Postfach und das App-Passwort eintragen.</small><button class="btn sm" data-act="mail-set">E-Mail-Versand einrichten</button></div>';
  else h+='<div class="srow"><b>Postfach: '+esc(s.user)+'</b><small>Server zum Lesen: '+esc(vgImapHost())+'</small></div>';
  h+='<div class="srow"><label class="fl"><span>Absender enthält</span><input type="text" id="vgFrom" value="'+esc(D.vg.from||'viagogo')+'"></label><small>Normalerweise „viagogo“ lassen.</small>'+
    '<label class="fl"><span>Server zum Lesen (nur falls nötig)</span><input type="text" id="vgImap" placeholder="'+esc(IMAPH[(s||{}).prov]||'imap.…')+'" value="'+esc((s&&s.imap)||'')+'"></label>'+
    '<label class="srow line" style="gap:10px;padding:0;border:0"><span style="flex:1">Beim Start automatisch abrufen (1× am Tag)</span><input type="checkbox" class="sw" id="vgAuto"'+(D.vg.auto!==false?' checked':'')+'></label></div>';
  h+='<button class="btn pri wide" data-act="vg-save">'+ic('check')+'Speichern'+(ok?' und abrufen':'')+'</button>';
  openSheet(h);
}

/* ---------- Klicks ---------- */
document.addEventListener('click',async function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'vg-view':closeSheet();go('viagogo');break;
    case 'vg-set':vgSetSheet();break;
    case 'vg-save':{D.vg.from=$('#vgFrom').value.trim()||'viagogo';D.vg.auto=$('#vgAuto').checked;var im=$('#vgImap').value.trim();if(D.set.smtp){if(im)D.set.smtp.imap=im;else delete D.set.smtp.imap;}store();
      if(vgReady())vgRangeSheet();else{closeSheet();render();toast('Gespeichert. Bitte noch den E-Mail-Versand einrichten.');}break;}
    case 'vg-range':vgRangeSheet();break;
    case 'vg-run':vgRun({from:b.dataset.from});break;
    case 'vg-run-own':{var f=$('#vgF').value;if(!f){toast('Bitte ein Datum wählen.');break;}vgRun({from:f});break;}
    case 'vg-check':vgCheck();break;
    case 'vg-apply':if(VG.M)vgApply();break;
    case 'vg-back':vgCheckSheet();break;
    case 'vg-y':VG.y=b.dataset.y;renderViagogo();break;
    case 'vg-tx':vgTxSheet(b.dataset.id);break;
    case 'vg-mail':vgMailSheet(b.dataset.id);break;
    case 'vg-mailtext':vgMailSheet(b.dataset.id,true);break;
    case 'vg-one':{var t=getVG(VG.cur);if(!t)break;var v=impAmt($('#vgC').value);if(!isNaN(v))t.c=Math.abs(cents(v));t.typ=$('#vgT').value;delete t.neu;
      if(!t.c&&t.typ!=='info'){toast('Bitte den Betrag eintragen.');break;}
      if(t.typ==='kauf')await vgToAus(t);else if(t.typ==='verkauf')await vgToDoc(t);else if(t.typ==='auszahlung'){var n=vgPayout(t);toast(n?n+' Verkauf'+(n===1?'':'e')+' als bezahlt markiert.':'Kein offener viagogo-Verkauf mit diesem Betrag gefunden.',4500);}
      store();vgTxSheet(t.id);render();break;}
    case 'vg-unlink':{var t2=getVG(VG.cur);if(!t2)break;
      if(t2.doc){D.docs=D.docs.filter(function(d){return d.id!==t2.doc;});delete t2.doc;}
      if(t2.aus){D.ausgaben=D.ausgaben.filter(function(a){return a.id!==t2.aus;});delete t2.aus;}
      store();vgTxSheet(t2.id);render();toast('Zuordnung gelöst.');break;}
    case 'vg-pdf':{var t3=getVG(VG.cur);if(!t3)break;closeSheet();openB64(pdfB64(vgMailPdf(t3)),vgPdfName(t3),'viagogo-Beleg',{d:null});break;}
  }
});

/* ---------- Einbindung ---------- */
(function(){var _es=window.extraSettings;window.extraSettings=function(){return (_es?_es():'')+sRow('vg-set','viagogo',D.vg.last?'Zuletzt abgerufen '+dDE(D.vg.last):'Ticket-Käufe und -Verkäufe aus deinen E-Mails holen');};})();
(function(){var _eh=window.extraHome;window.extraHome=function(y){
  var h=_eh?_eh(y):'',neu=D.vgTx.filter(function(t){return t.neu;}).length;
  if(neu)h='<button class="btn wide" data-act="vg-check" style="min-height:48px">🎟️ viagogo: '+neu+' neue Mail'+(neu===1?'':'s')+' prüfen</button>'+h;
  else if(D.vgTx.length||D.vg.last)h+='<button class="btn wide" data-act="vg-view" style="min-height:44px">🎟️ viagogo-Archiv</button>';
  return h;};})();
setTimeout(async function(){
  await mailCheck();
  if(vgReady()&&D.vg.last&&D.vg.auto!==false&&(!D.vg.lastRun||Date.now()-D.vg.lastRun>20*3600e3))vgRun({silent:true});
},7000);
