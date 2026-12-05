'use strict';
/* ================= PayPal: Zahlungen und PayPal-Rechnungen abrufen, zuordnen, archivieren =================
   Weg 1: PayPal-REST-API (eigene App im PayPal-Entwicklerbereich, Client-ID + Secret; das Secret bleibt verschlüsselt auf dem Gerät).
   Weg 2: Aktivitäten-Download von paypal.com als CSV.
   Jede Buchung landet im Archiv D.ppTx (wird mit dem PC abgeglichen). Eingänge werden offenen Rechnungen zugeordnet,
   Zahlungen können als Ausgabe mit erzeugtem PayPal-Beleg (PDF) übernommen werden. */
D.pp=D.pp||{};D.ppTx=D.ppTx||[];
if(window.SYNC_COLS&&SYNC_COLS.indexOf('ppTx')<0)SYNC_COLS.push('ppTx');
var PP={has:false,busy:false,y:today().slice(0,4),q:'',intern:false,M:null};
function ppIntern(code){return /^T(02|03|04|15|21|22)/.test(code||'');}
function ppArt(t){
  var c=t.code||'';
  if(t.intern){if(/^T02/.test(c))return 'Währungsumrechnung';if(/^T03/.test(c))return 'Aufladung vom Bankkonto';if(/^T04/.test(c))return 'Auszahlung aufs Bankkonto';if(/^T15/.test(c))return 'Einbehalt / Freigabe';return 'Umbuchung';}
  if(/^T11/.test(c))return t.c<0?'Rückzahlung gesendet':'Rückzahlung erhalten';
  if(/^T01/.test(c))return 'PayPal-Gebühr';
  return t.c<0?'Zahlung gesendet':'Zahlung erhalten';
}
function ppEur(t){return t.cur&&t.cur!=='EUR'?(t.eur!=null?t.eur:null):t.c;}
function getPP(id){for(var i=0;i<D.ppTx.length;i++)if(D.ppTx[i].id===id)return D.ppTx[i];return null;}
async function ppCheckHas(){try{if(R&&R.ppHas){var r=await R.ppHas();PP.has=!!(r&&r.has);}}catch(e){PP.has=false;}return PP.has;}
function ppOn(){return !!(D.pp.clientId&&PP.has);}

/* ---------- PayPal-API ---------- */
async function ppApi(path){
  if(!R||!R.ppApi)throw new Error('Der direkte PayPal-Abruf geht nur in der Handy- oder Windows-App.');
  var r=await R.ppApi({clientId:D.pp.clientId,sandbox:!!D.pp.sandbox,path:path,method:'GET'});
  var j={};try{j=JSON.parse(r.text||'{}');}catch(e){}
  if(r.status===403||j.name==='PERMISSION_DENIED'||j.name==='NOT_AUTHORIZED'){var e1=new Error('PERM');e1.perm=true;throw e1;}
  if(r.status>=400)throw new Error('PayPal meldet Fehler '+r.status+(j.message?': '+j.message:''));
  return j;
}
function ppStamp(d,end){return d+(end?'T23:59:59-0000':'T00:00:00-0000');}
function ppLocal(s){/* "2026-11-30T14:12:03+0000" → lokales Datum + Uhrzeit */
  var dt=new Date(String(s||'').replace(/([+-]\d\d)(\d\d)$/,'$1:$2'));
  if(isNaN(dt))return {datum:String(s||'').slice(0,10),zeit:''};
  return {datum:iso(dt),zeit:pad(dt.getHours(),2)+':'+pad(dt.getMinutes(),2)};
}
function ppFromApi(x){
  var ti=x.transaction_info||{},pi=x.payer_info||{},ci=x.cart_info||{},si=x.shipping_info||{};
  var amt=ti.transaction_amount||{},fee=ti.fee_amount||{},w=ppLocal(ti.transaction_initiation_date||ti.transaction_updated_date);
  var pn=pi.payer_name||{},nm=pn.alternate_full_name||[pn.given_name,pn.surname].filter(Boolean).join(' ')||si.name||'';
  var items=(ci.item_details||[]).map(function(i){var m=+i.item_quantity||1,ia=i.item_amount&&i.item_amount.value!=null?+i.item_amount.value:(+((i.item_unit_price||{}).value||0))*m;return {t:i.item_name||i.item_description||'',m:m,c:cents(ia)};}).filter(function(i){return i.t;});
  return {id:ti.transaction_id,datum:w.datum,zeit:w.zeit,c:cents(amt.value),fee:cents(fee.value||0),cur:amt.currency_code||'EUR',code:ti.transaction_event_code||'',
    st:ti.transaction_status||'S',name:nm,email:pi.email_address||'',betreff:ti.transaction_subject||'',notiz:ti.transaction_note||'',inv:ti.invoice_id||'',ref:ti.paypal_reference_id||'',items:items,quelle:'api'};
}
/* Fremdwährung: Euro-Betrag aus der zugehörigen Umrechnung holen */
function ppFx(list){
  list.forEach(function(t){
    if(!t.cur||t.cur==='EUR'||t.eur!=null)return;
    var fx=list.filter(function(u){return u!==t&&/^T02/.test(u.code||'')&&u.cur==='EUR'&&(u.ref===t.id||t.ref&&u.ref===t.ref);})[0];
    if(fx)t.eur=fx.c;
  });
}
function ppAdd(list){
  var n=0,have={};D.ppTx.forEach(function(t){have[t.id]=t;});
  list.forEach(function(t){
    if(!t.id||t.st==='D')return;
    t.intern=ppIntern(t.code)||!!t.intern;
    var o=have[t.id];
    if(o){/* Status kann sich ändern (ausstehend → abgeschlossen); Zuordnungen bleiben */if(o.st!==t.st||o.eur==null&&t.eur!=null){o.st=t.st;if(t.eur!=null)o.eur=t.eur;}return;}
    if(!t.intern)t.neu=true;D.ppTx.push(t);have[t.id]=t;n++;
  });
  ppFx(D.ppTx);
  D.ppTx.sort(function(a,b){return (b.datum+b.zeit).localeCompare(a.datum+a.zeit);});
  return n;
}
async function ppFetch(from,to,status){
  var list=[],d0=new Date(from+'T12:00:00'),end=new Date(to+'T12:00:00');
  while(d0<=end){
    var d1=new Date(d0.getTime()+30*864e5);if(d1>end)d1=end;
    var a=iso(d0),b=iso(d1),page=1,pages=1;
    do{
      if(status)status('Zahlungen '+dDE(a)+' – '+dDE(b)+(pages>1?' (Seite '+page+')':''));
      var j=await ppApi('/v1/reporting/transactions?start_date='+encodeURIComponent(ppStamp(a))+'&end_date='+encodeURIComponent(ppStamp(b,true))+'&fields=all&page_size=500&page='+page);
      (j.transaction_details||[]).forEach(function(x){list.push(ppFromApi(x));});
      pages=+j.total_pages||1;page++;
    }while(page<=pages&&page<50);
    d0=new Date(d1.getTime()+864e5);
  }
  return list;
}
/* PayPal-Rechnungen (Rechnungsstellung bei PayPal) */
async function ppInvoices(status){
  var out=[],page=1,pages=1;
  do{
    if(status)status('PayPal-Rechnungen'+(pages>1?' (Seite '+page+')':''));
    var j=await ppApi('/v2/invoicing/invoices?page='+page+'&page_size=100&total_required=true');
    (j.items||[]).forEach(function(x){out.push(x);});
    pages=+j.total_pages||1;page++;
  }while(page<=pages&&page<30);
  var have={};D.docs.forEach(function(d){if(d.pp)have[d.pp]=1;});
  var neu=out.filter(function(x){return !have[x.id]&&/^(SENT|UNPAID|PAID|MARKED_AS_PAID|PARTIALLY_PAID|SCHEDULED|PAYMENT_PENDING)$/.test(x.status||'');});
  for(var i=0;i<neu.length;i++){try{if(status)status('PayPal-Rechnung '+(i+1)+' von '+neu.length);neu[i]=await ppApi('/v2/invoicing/invoices/'+encodeURIComponent(neu[i].id));}catch(e){if(e.perm)throw e;}}
  return neu;
}
function ppInvDoc(x){
  var det=x.detail||{},rc=((x.primary_recipients||[])[0]||{}).billing_info||{},nm=rc.name||{};
  var name=nm.full_name||[nm.given_name,nm.surname].filter(Boolean).join(' '),firma=rc.business_name||'',mail=rc.email_address||'';
  var ad=rc.address||{};
  var k=D.kunden.filter(function(k){return mail&&k.email&&k.email.toLowerCase()===mail.toLowerCase();})[0]||D.kunden.filter(function(k){var a=nrm(k.firma||k.name||'');return a&&(a===nrm(firma)||a===nrm(name));})[0];
  if(!k){k={id:uid(),firma:firma,name:name,email:mail,str:ad.address_line_1||'',plz:ad.postal_code||'',ort:ad.admin_area_2||'',land:ad.country_code&&ad.country_code!=='DE'?ad.country_code:''};
    D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;D.kunden.push(k);}
  var pos=(x.items||[]).map(function(i){return {t:i.name+(i.description?' – '+i.description:''),m:+i.quantity||1,e:i.unit_of_measure==='HOURS'?'Std.':'',p:+((i.unit_amount||{}).value||0),u:i.tax&&i.tax.percent!=null?+i.tax.percent:(D.set.ku?0:19)};});
  var gross=+((x.amount||{}).value||0);
  if(!pos.length)pos=[{t:'Laut PayPal-Rechnung',m:1,p:gross,u:0}];
  var paid=/PAID/.test(x.status)&&x.status!=='PARTIALLY_PAID';
  var pd=((x.payments||{}).transactions||[])[0];
  return {id:uid(),typ:'RE',alt:true,status:paid?'bezahlt':'offen',nr:det.invoice_number||'',kundeId:k.id,datum:det.invoice_date||today(),leistung:det.invoice_date||today(),leistungBis:'',
    ziel:det.payment_term&&det.payment_term.due_date&&det.invoice_date?Math.max(0,Math.round((new Date(det.payment_term.due_date)-new Date(det.invoice_date))/864e5)):14,gueltig:0,
    betreff:'',intro:'',outro:det.note||'',bezahltAm:paid?(pd&&pd.payment_date||det.invoice_date||today()).slice(0,10):'',kuAlt:!(x.items||[]).some(function(i){return i.tax&&+i.tax.percent>0;}),
    rabatt:0,pos:pos,created:Date.now(),pp:x.id,zahlart:'paypal',ppGross:cents(gross)};
}

/* ---------- Abruf ---------- */
async function ppRun(o){
  o=o||{};if(PP.busy)return;PP.busy=true;
  var st=function(m){var el=$('#ppS');if(el)el.textContent=m;};
  if(!o.silent)openSheet('<h3>PayPal wird abgerufen …</h3><div class="srow"><b id="ppS"><span class="spin"></span></b><small>Das kann bei vielen Monaten etwas dauern.</small></div>');
  var from=o.from||(D.pp.last?iso(new Date(new Date(D.pp.last+'T12:00:00').getTime()-3*864e5)):iso(new Date(Date.now()-90*864e5)));
  var to=o.to||today(),n=0,inv=[],invNote='';
  try{
    var list=await ppFetch(from,to,st);
    n=ppAdd(list);
    if(!o.to||o.to>=today())D.pp.last=today();
    if(D.pp.inv!==false){try{inv=await ppInvoices(st);}catch(e){invNote=e.perm?'PayPal-Rechnungen: keine Berechtigung (in der PayPal-App „Invoicing“ einschalten).':'PayPal-Rechnungen konnten nicht geladen werden.';}}
    var ni=0;inv.forEach(function(x){D.docs.unshift(ppInvDoc(x));ni++;});
    D.pp.lastRun=Date.now();D.pp.err='';store();
    PP.busy=false;
    if(o.silent){if(n||ni){toast('PayPal: '+(n?n+' neue Zahlung'+(n===1?'':'en'):'')+(n&&ni?', ':'')+(ni?ni+' PayPal-Rechnung'+(ni===1?'':'en'):'')+'.',5000);if(view==='paypal'||view==='home')render();}return;}
    var open=D.ppTx.filter(function(t){return t.neu&&!t.intern;}).length;
    openSheet('<h3>PayPal abgerufen</h3><div class="srow"><b>'+n+' neue Buchung'+(n===1?'':'en')+' archiviert</b><small>Zeitraum '+dDE(from)+' – '+dDE(to)+(ni?' · '+ni+' PayPal-Rechnung'+(ni===1?'':'en')+' übernommen':'')+'</small>'+(invNote?'<small>'+esc(invNote)+'</small>':'')+'</div>'+
      (open?'<button class="btn pri wide" data-act="pp-match">'+ic('check')+open+' neue Zahlung'+(open===1?'':'en')+' zuordnen</button>':'')+'<button class="btn wide" data-act="pp-view">Zum PayPal-Archiv</button>');
    if(view==='paypal')render();
  }catch(e){
    PP.busy=false;
    var msg=e.perm?'PayPal erlaubt den Abruf noch nicht. Im PayPal-Entwicklerbereich bei deiner App „Transaction Search“ anhaken und speichern. Danach kann es ein paar Stunden dauern, bis es freigeschaltet ist.':errText(e);
    D.pp.err=msg.slice(0,200);try{store();}catch(x){}
    if(o.silent)return;
    openSheet('<h3>Abruf nicht möglich</h3><div class="srow"><small style="color:var(--fg)">'+esc(msg)+'</small></div><button class="btn wide" data-act="pp-set">PayPal-Verbindung prüfen</button><button class="btn wide" data-act="pp-csv">Stattdessen CSV-Datei laden</button>');
  }
}
function ppRangeSheet(){
  var y=today().slice(0,4);
  openSheet('<h3>PayPal abrufen</h3><div class="srow"><small>PayPal liefert Buchungen der letzten 3 Jahre. Neue Zahlungen erscheinen dort mit bis zu 3 Stunden Verzögerung.</small></div>'+
    '<button class="btn pri wide" data-act="pp-run">'+(D.pp.last?'Seit letztem Abruf ('+dDE(D.pp.last)+')':'Letzte 90 Tage')+'</button>'+
    '<button class="btn wide" data-act="pp-run" data-from="'+y+'-01-01">Ganzes Jahr '+y+'</button>'+
    '<button class="btn wide" data-act="pp-run" data-from="'+(+y-1)+'-01-01" data-to="'+(+y-1)+'-12-31">Jahr '+(+y-1)+'</button>'+
    '<div class="srow"><div class="g2"><label class="fl"><span>Von</span><input type="date" id="ppF" value="'+(+y-2)+'-01-01"></label><label class="fl"><span>Bis</span><input type="date" id="ppT" value="'+today()+'"></label></div><button class="btn sm" data-act="pp-run-own">Diesen Zeitraum abrufen</button></div>');
}

/* ---------- CSV von paypal.com ---------- */
var PPG=[['datum',/^datum$|^date$/i],['zeit',/^uhrzeit$|^time$/i],['name',/^name$/i],['typ',/^typ$|^type$|^beschreibung$|^description$/i],['st',/^status$/i],['cur',/^währung$|^waehrung$|^currency$/i],
  ['brutto',/^brutto$|^gross$/i],['fee',/^gebühr$|^gebuehr$|^fee$/i],['von',/absender.*mail|^from email/i],['an',/empfänger.*mail|empfaenger.*mail|^to email/i],['id',/^transaktionscode$|^transaction id$/i],
  ['art',/artikelbezeichnung|item title/i],['ref',/zugehöriger transaktionscode|zugehoeriger|reference txn/i],['inv',/^rechnungsnummer$|^invoice number$/i],['notiz',/^hinweis$|^note$/i],['betreff',/^betreff$|^subject$/i]];
function ppCsvRows(r){
  var m={};PPG.forEach(function(g){for(var j=0;j<r.head.length;j++){if(g[1].test(String(r.head[j]).trim())){m[g[0]]=j;break;}}});
  if(m.datum==null||m.brutto==null||m.id==null)throw new Error('Das sieht nicht wie ein PayPal-Aktivitätenbericht aus. Auf paypal.com: Aktivitäten › Kontoauszüge › Aktivitäten-Download, Format CSV.');
  var out=[];
  r.rows.forEach(function(row){
    var g=function(k){return m[k]==null?'':impStr(row[m[k]]);};
    var dt=impDate(row[m.datum]),a=impAmt(row[m.brutto]);if(!dt||isNaN(a)||!g('id'))return;
    var typ=g('typ'),stt=g('st');
    if(/abgelehnt|denied|storniert|canceled|cancelled/i.test(stt))return;
    var intern=/umrechnung|conversion|bankgutschrift|bank deposit|aufladung|auszahlung|abbuchung auf|withdraw|einbehalt|freigabe|hold|release|reserve|überweisung auf (das )?bankkonto|transfer to bank/i.test(typ);
    var fee=impAmt(row[m.fee]);
    out.push({id:g('id'),datum:dt,zeit:g('zeit').slice(0,5),c:cents(a),fee:isNaN(fee)?0:cents(fee),cur:g('cur')||'EUR',code:intern?(/umrechnung|conversion/i.test(typ)?'T0200':'T0400'):(/rückzahlung|rueckzahlung|refund|erstattung/i.test(typ)?'T1107':'T0000'),
      st:/ausstehend|pending/i.test(stt)?'P':'S',name:g('name'),email:a<0?g('an'):g('von'),betreff:g('betreff')||typ,notiz:g('notiz'),inv:g('inv'),ref:g('ref'),items:g('art')?[{t:g('art'),m:1,c:Math.abs(cents(a))}]:[],quelle:'csv',intern:intern});
  });
  return out;
}
function ppCsvStart(){fileMode='paypal';var i=$('#fileIn');i.value='';i.multiple=false;i.removeAttribute('capture');i.accept='.csv,.txt,.xlsx,text/csv,*/*';i.click();}
$('#fileIn').addEventListener('change',async function(e){
  if(fileMode!=='paypal')return;
  var f=e.target.files&&e.target.files[0];if(!f)return;
  openSheet('<h3>PayPal-Datei wird gelesen …</h3><div class="srow"><span class="spin"></span></div>');
  try{
    var r=await impRead(f),list=ppCsvRows(r),n=ppAdd(list);store();
    var open=D.ppTx.filter(function(t){return t.neu&&!t.intern;}).length;
    openSheet('<h3>PayPal-Datei gelesen</h3><div class="srow"><b>'+n+' neue Buchung'+(n===1?'':'en')+' archiviert</b><small>'+list.length+' Zeilen in '+esc(r.name)+(list.length-n?' · '+(list.length-n)+' waren schon da':'')+'</small></div>'+
      (open?'<button class="btn pri wide" data-act="pp-match">'+ic('check')+open+' neue Zahlung'+(open===1?'':'en')+' zuordnen</button>':'')+'<button class="btn wide" data-act="pp-view">Zum PayPal-Archiv</button>');
    if(view==='paypal')render();
  }catch(x){openSheet('<h3>Lesen nicht möglich</h3><div class="srow"><small style="color:var(--fg)">'+esc(errText(x))+'</small></div><button class="btn wide" data-act="close">OK</button>');}
});

/* ---------- Zuordnen: Eingänge → offene Rechnungen, Zahlungen → Ausgaben ---------- */
function ppMatch(){
  var cand=D.ppTx.filter(function(t){return t.neu&&!t.intern;});
  if(!cand.length){toast('Keine neuen PayPal-Zahlungen.');return;}
  var open=D.docs.filter(function(d){return d.typ==='RE'&&d.status==='offen';}),taken={},hits=[],rest=[],outs=[],fees={};
  cand.forEach(function(t){
    var c=ppEur(t);
    if(t.fee&&t.c>0&&c!=null){var mo=t.datum.slice(0,7);fees[mo]=(fees[mo]||0)+t.fee;}
    if(c==null){rest.push(t);return;}
    if(c<0){outs.push({t:t,on:false,kat:katGuess(t.name+' '+t.betreff+' '+(t.items||[]).map(function(i){return i.t;}).join(' '))});return;}
    if(/^T11/.test(t.code)){rest.push(t);return;}
    var r={datum:t.datum,c:c,name:t.name,zweck:[t.betreff,t.notiz,t.inv].join(' '),email:t.email,all:[t.betreff,t.notiz,t.inv,t.name].join(' ')};
    var b=bkBest(r,open,taken);
    if(b&&b.sc>=5){taken[b.best.d.id]=1;hits.push({t:t,d:b.best.d,why:b.best.why,on:true});}else rest.push(t);
  });
  var fl=Object.keys(fees).sort().map(function(m){return {m:m,c:-fees[m],on:true};}).filter(function(f){return f.c>0;});
  PP.M={cand:cand,hits:hits,rest:rest,outs:outs,fees:fl};
  ppMatchSheet();
}
function ppMatchSheet(){
  var M=PP.M,h='<h3>PayPal zuordnen</h3>';
  h+='<div class="srow"><b>'+M.hits.length+' Zahlung'+(M.hits.length===1?'':'en')+' zu offenen Rechnungen</b>'+(M.rest.length?'<small>'+M.rest.length+' weitere Eingänge passen zu keiner offenen Rechnung (z. B. privat). Sie bleiben im Archiv.</small>':'')+'</div>';
  M.hits.forEach(function(x,i){h+='<label class="srow line" style="gap:10px"><div style="flex:1;min-width:0"><b>'+esc(x.d.nr)+' · '+esc(kName(kOf(x.d)))+'</b><br><small>'+dDE(x.t.datum)+' · '+eur(ppEur(x.t))+' von '+esc(x.t.name||x.t.email||'?')+' · '+esc(x.why.join(', '))+'</small></div><input type="checkbox" class="sw" data-pph="'+i+'"'+(x.on?' checked':'')+'></label>';});
  if(M.outs.length){
    h+='<div class="srow"><b>'+M.outs.length+' Zahlung'+(M.outs.length===1?'':'en')+' gesendet</b><small>Geschäftliches anhaken: wird als Ausgabe mit PayPal-Beleg (PDF) übernommen.</small><button class="btn sm" data-act="pp-all">Alle anhaken</button></div>';
    M.outs.forEach(function(x,i){h+='<label class="srow line" style="gap:10px"><div style="flex:1;min-width:0"><b>'+esc(x.t.name||x.t.betreff||'Zahlung')+'</b><br><small>'+dDE(x.t.datum)+' · '+eur(-ppEur(x.t))+(x.t.cur!=='EUR'?' ('+money(-x.t.c)+' '+esc(x.t.cur)+')':'')+' · '+esc(x.kat)+'</small></div><input type="checkbox" class="sw" data-ppo="'+i+'"'+(x.on?' checked':'')+'></label>';});
  }
  if(M.fees.length){
    h+='<div class="srow"><b>PayPal-Gebühren</b><small>Gebühren für erhaltene Zahlungen, je Monat eine Ausgabe (Bank / Gebühren).</small></div>';
    M.fees.forEach(function(f,i){h+='<label class="srow line" style="gap:10px"><div style="flex:1"><b>'+new Date(+f.m.slice(0,4),+f.m.slice(5,7)-1,1).toLocaleDateString('de-DE',{month:'long',year:'numeric'})+'</b><br><small>'+eur(f.c)+'</small></div><input type="checkbox" class="sw" data-ppf="'+i+'"'+(f.on?' checked':'')+'></label>';});
  }
  h+='<button class="btn pri wide" data-act="pp-apply">'+ic('check')+'Übernehmen</button><p class="hint">Nicht Angehaktes bleibt nur im PayPal-Archiv. Du kannst es dort später noch übernehmen.</p>';
  openSheet(h);
}
async function ppAusFrom(t,kat){
  var a={id:uid(),datum:t.datum,c:-ppEur(t),lieferant:(t.name||t.betreff||'PayPal').slice(0,60),kat:kat||katGuess(t.name+' '+t.betreff),zart:'paypal',
    notiz:((t.items||[]).map(function(i){return i.t;}).join(', ')||t.betreff||t.notiz||'').slice(0,120),pp:t.id};
  try{var b=pdfB64(ppBelegPdf([t]));await ausStore({b64:b,name:ppBelegName(t),type:'application/pdf'},a);}catch(e){console.error(e);}
  D.ausgaben.push(a);t.aus=a.id;return a;
}
async function ppApply(){
  var M=PP.M,n=0,m=0,g=0;
  openSheet('<h3>Wird übernommen …</h3><div class="srow"><span class="spin"></span></div>');
  M.hits.forEach(function(x){if(!x.on)return;var d=x.d,c=ppEur(x.t);d.status='bezahlt';d.bezahltAm=x.t.datum;d.zahlart='paypal';if(c!==calc(d).pay)d.bezahltBetrag=c;else delete d.bezahltBetrag;x.t.doc=d.id;n++;});
  for(var i=0;i<M.outs.length;i++){var x=M.outs[i];if(!x.on)continue;await ppAusFrom(x.t,x.kat);m++;}
  M.fees.forEach(function(f){if(!f.on)return;var last=new Date(+f.m.slice(0,4),+f.m.slice(5,7),0);
    D.ausgaben.push({id:uid(),datum:iso(last)>today()?today():iso(last),c:f.c,lieferant:'PayPal (Gebühren)',kat:'Bank / Gebühren',zart:'paypal',notiz:'PayPal-Gebühren '+f.m});g++;});
  M.cand.forEach(function(t){delete t.neu;});
  store();closeSheet();PP.M=null;render();
  toast([n?n+' Rechnung'+(n===1?'':'en')+' bezahlt':'',m?m+' Ausgabe'+(m===1?'':'n'):'',g?g+'× Gebühren':''].filter(Boolean).join(', ')||'Alles im Archiv abgelegt.',5000);
}
document.addEventListener('change',function(e){
  var t=e.target;if(!PP.M)return;
  if(t.dataset.pph!=null)PP.M.hits[+t.dataset.pph].on=t.checked;
  if(t.dataset.ppo!=null)PP.M.outs[+t.dataset.ppo].on=t.checked;
  if(t.dataset.ppf!=null)PP.M.fees[+t.dataset.ppf].on=t.checked;
});

/* ---------- Beleg (PDF) aus den PayPal-Daten ---------- */
function ppBelegName(t){return safe('PayPal '+t.datum+' '+(t.name||t.betreff||t.id)).slice(0,80)+'.pdf';}
function ppBelegPdf(list){
  var P=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true}),f=D.firm||{};
  list.forEach(function(t,ix){
    if(ix)P.addPage();
    var y=22,L=20,W=170;
    P.setFont('helvetica','bold');P.setFontSize(17);P.setTextColor(0,48,135);P.text('PayPal',L,y);
    P.setFontSize(12);P.setTextColor(40,40,40);P.text(ppArt(t),L+W,y,{align:'right'});
    y+=7;P.setFont('helvetica','normal');P.setFontSize(9);P.setTextColor(110,110,110);
    P.text('Kontoinhaber: '+[f.name,f.inhaber].filter(Boolean).join(' · '),L,y);y+=10;
    var big=ppEur(t),sign=t.c<0?'-':'+';
    P.setFont('helvetica','bold');P.setFontSize(22);P.setTextColor(t.c<0?150:20,t.c<0?40:110,t.c<0?40:60);
    P.text(sign+money(Math.abs(t.c))+' '+(t.cur==='EUR'?'€':t.cur),L,y);
    if(t.cur!=='EUR'&&big!=null){P.setFontSize(11);P.setTextColor(90,90,90);P.text('= '+money(Math.abs(big))+' €',L+80,y);}
    y+=10;P.setDrawColor(220,220,220);P.line(L,y,L+W,y);y+=8;
    var rows=[['Datum',dDE(t.datum)+(t.zeit?', '+t.zeit+' Uhr':'')],['Transaktionscode',t.id],[t.c<0?'Empfänger':'Absender',t.name||'–'],['E-Mail',t.email||'–'],
      ['Status',t.st==='P'?'Ausstehend':t.st==='V'?'Rückgängig gemacht':'Abgeschlossen'],['Betreff',t.betreff],['Mitteilung',t.notiz],['Rechnungsnummer',t.inv],['Zugehörige Transaktion',t.ref]];
    P.setFontSize(10);
    rows.forEach(function(r){if(!r[1])return;P.setFont('helvetica','normal');P.setTextColor(110,110,110);P.text(r[0],L,y);P.setTextColor(30,30,30);
      var w=P.splitTextToSize(String(r[1]),W-50);P.text(w,L+50,y);y+=6*w.length;});
    if(t.items&&t.items.length){
      y+=4;P.setFont('helvetica','bold');P.setTextColor(30,30,30);P.text('Artikel',L,y);P.text('Menge',L+120,y,{align:'right'});P.text('Betrag',L+W,y,{align:'right'});y+=2;P.line(L,y,L+W,y);y+=5;
      P.setFont('helvetica','normal');
      t.items.forEach(function(i){var w=P.splitTextToSize(i.t,105);P.text(w,L,y);P.text(String(i.m),L+120,y,{align:'right'});P.text(money(i.c)+' '+(t.cur==='EUR'?'€':t.cur),L+W,y,{align:'right'});y+=5*w.length+1;if(y>260){P.addPage();y=20;}});
    }
    y+=6;P.line(L,y,L+W,y);y+=7;
    var sum=[['Brutto',t.c]];if(t.fee)sum.push(['PayPal-Gebühr',t.fee]);if(t.fee)sum.push(['Netto',t.c+t.fee]);
    sum.forEach(function(s,k){P.setFont('helvetica',k===sum.length-1?'bold':'normal');P.text(s[0],L+100,y);P.text(money(s[1])+' '+(t.cur==='EUR'?'€':t.cur),L+W,y,{align:'right'});y+=6;});
    P.setFont('helvetica','normal');P.setFontSize(8);P.setTextColor(130,130,130);
    P.text(P.splitTextToSize('Zahlungsbeleg, erstellt von Fox Rechnung aus den Daten des PayPal-Kontos ('+(t.quelle==='csv'?'Aktivitäten-Download':'PayPal-Schnittstelle')+'). Er ersetzt keine Rechnung des Verkäufers, belegt aber die Zahlung.',W),L,282);
  });
  return P;
}

/* ---------- Ansicht: PayPal-Archiv ---------- */
function ppYears(){var s={};s[today().slice(0,4)]=1;D.ppTx.forEach(function(t){s[String(t.datum).slice(0,4)]=1;});return Object.keys(s).sort().reverse();}
function ppList(y){
  var q=PP.q.toLowerCase();
  return D.ppTx.filter(function(t){return String(t.datum).slice(0,4)===y&&(PP.intern||!t.intern)&&(!q||[t.name,t.email,t.betreff,t.notiz,t.id,t.inv,(t.items||[]).map(function(i){return i.t;}).join(' ')].join(' ').toLowerCase().indexOf(q)>=0);});
}
function renderPayPal(){
  var y=PP.y,list=ppList(y),ein=0,aus=0,fee=0,neu=D.ppTx.filter(function(t){return t.neu&&!t.intern;}).length;
  list.forEach(function(t){if(t.intern)return;var c=ppEur(t)||0;if(c>0)ein+=c;else aus+=-c;fee+=-(t.fee||0);});
  var h='<div class="view"><div class="kpi"><b style="font-size:1.15rem">PayPal</b><small class="hint">'+(D.pp.clientId?(PP.has?'verbunden':'Secret fehlt'):'nicht verbunden')+(D.pp.last?' · abgerufen '+dDE(D.pp.last):'')+'</small></div>';
  if(D.pp.err)h+='<div class="note">'+esc(D.pp.err)+'</div>';
  h+='<div class="newrow">'+(ppOn()?'<button class="btn pri" data-act="pp-range">'+ic('down')+'Abrufen</button>':'<button class="btn pri" data-act="pp-set">'+ic('plus')+'Verbinden</button>')+'<button class="btn" data-act="pp-csv">'+ic('doc')+'CSV laden</button></div>';
  if(neu)h+='<button class="btn wide" data-act="pp-match" style="border-color:var(--brand)">'+ic('check')+neu+' neue Zahlung'+(neu===1?'':'en')+' zuordnen</button>';
  h+='<div class="chips scroll">'+ppYears().map(function(x){return '<button class="chip" data-act="pp-y" data-y="'+x+'" aria-pressed="'+(x===y)+'">'+x+'</button>';}).join('')+'</div>';
  h+='<div class="tiles"><div class="tile ok"><small>Erhalten '+y+'</small><b>'+eur(ein)+'</b></div><div class="tile warn"><small>Gesendet '+y+'</small><b>'+eur(aus)+'</b></div></div>';
  if(fee)h+='<p class="hint" style="margin:-4px 0 0">Davon PayPal-Gebühren: '+eur(fee)+'</p>';
  h+='<div class="srch">'+ic('search')+'<input type="search" id="ppQ" placeholder="Name, Artikel, Transaktionscode" value="'+esc(PP.q)+'"></div>';
  h+='<div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn sm" data-act="pp-xls">'+ic('down')+'Liste '+y+'</button><button class="btn sm" data-act="pp-pdfs">'+ic('doc')+'Alle Belege '+y+' (PDF)</button><button class="btn sm" data-act="pp-intern">'+(PP.intern?'Umbuchungen ausblenden':'Umbuchungen zeigen')+'</button></div>';
  h+='<div class="list">';
  if(!list.length)h+='<div class="empty">'+ic('doc')+'<div>'+(D.ppTx.length?'Keine Buchungen in '+y+'.':'Noch nichts archiviert. Verbinde PayPal oder lade den Aktivitäten-Download (CSV) von paypal.com.')+'</div></div>';
  var lastM='';
  list.forEach(function(t){
    var m=String(t.datum).slice(0,7);
    if(m!==lastM){lastM=m;h+='<p class="lbl" style="margin:6px 0 -2px">'+new Date(+m.slice(0,4),+m.slice(5,7)-1,1).toLocaleDateString('de-DE',{month:'long'})+'</p>';}
    var c=ppEur(t),tag=t.doc?' · ✓ '+esc((getDoc(t.doc)||{}).nr||'Rechnung'):t.aus?' · ✓ Ausgabe':t.neu?' · neu':'';
    h+='<button class="drow" data-act="pp-tx" data-id="'+esc(t.id)+'"'+(t.intern?' style="opacity:.6"':'')+'><div class="tx"><b>'+esc(t.name||t.betreff||ppArt(t))+'</b><small>'+esc(ppArt(t))+' · '+dDE(t.datum)+tag+(t.st==='P'?' · ausstehend':'')+'</small></div><div class="am"><b style="color:'+(t.c<0?'var(--bad)':'var(--ok)')+'">'+(c!=null?eur(c):money(t.c)+' '+esc(t.cur))+'</b></div></button>';
  });
  $('#main').innerHTML=h+'</div></div>';
  var qi=$('#ppQ');if(qi)qi.addEventListener('input',function(){PP.q=qi.value;var p=qi.selectionStart;renderPayPal();var n=$('#ppQ');n.focus();try{n.setSelectionRange(p,p);}catch(e){}});
}
window.extraViews=window.extraViews||{};extraViews.paypal=renderPayPal;
function ppTxSheet(id){
  var t=getPP(id);if(!t)return;PP.cur=id;
  var c=ppEur(t),d=t.doc&&getDoc(t.doc),a=t.aus&&getAus(t.aus);
  var h='<h3>'+esc(ppArt(t))+'</h3><div class="srow"><b style="font-size:1.4rem;color:'+(t.c<0?'var(--bad)':'var(--ok)')+'">'+(c!=null?eur(c):'')+(t.cur!=='EUR'?' <small>('+money(t.c)+' '+esc(t.cur)+')</small>':'')+'</b>'+
    '<small>'+dDE(t.datum)+(t.zeit?', '+t.zeit+' Uhr':'')+(t.st==='P'?' · ausstehend':'')+'</small>'+
    '<small><b>'+esc(t.name||'–')+'</b>'+(t.email?' · '+esc(t.email):'')+'</small>'+
    (t.betreff?'<small>'+esc(t.betreff)+'</small>':'')+(t.notiz?'<small>„'+esc(t.notiz)+'“</small>':'')+
    ((t.items||[]).length?'<small>'+t.items.map(function(i){return esc((i.m>1?i.m+'× ':'')+i.t)+' – '+eur(i.c);}).join('<br>')+'</small>':'')+
    (t.fee?'<small>PayPal-Gebühr: '+eur(t.fee)+'</small>':'')+'<small class="hint">Transaktionscode '+esc(t.id)+'</small></div>';
  if(d)h+='<button class="btn wide" data-act="pp-opendoc" data-id="'+d.id+'">'+ic('doc')+'Rechnung '+esc(d.nr)+' öffnen</button>';
  if(a)h+='<button class="btn wide" data-act="pp-openaus" data-id="'+a.id+'">'+ic('doc')+'Ausgabe öffnen</button>';
  if(!t.intern&&!d&&!a&&c!=null){
    if(c<0)h+='<button class="btn pri wide" data-act="pp-toaus">'+ic('plus')+'Als Ausgabe übernehmen</button>';
    else{var open=D.docs.filter(function(x){return x.typ==='RE'&&x.status==='offen';});
      if(open.length)h+='<label class="fl"><span>Offener Rechnung zuordnen</span><select id="ppDoc"><option value="">– wählen –</option>'+open.map(function(x){return '<option value="'+x.id+'">'+esc(x.nr+' · '+kName(kOf(x))+' · '+eur(calc(x).pay))+'</option>';}).join('')+'</select></label><button class="btn pri wide" data-act="pp-todoc">'+ic('check')+'Als bezahlt markieren</button>';}
  }
  h+='<div class="g2"><button class="btn" data-act="pp-beleg">'+ic('eye')+'Beleg ansehen</button><button class="btn" data-act="pp-beleg-share">'+ic('share')+'Beleg teilen</button></div>';
  if(t.doc||t.aus)h+='<button class="btn wide" data-act="pp-unlink">Zuordnung lösen</button>';
  openSheet(h);
}
function ppCsvExport(y){
  var rows=[['Datum','Uhrzeit','Art','Name','E-Mail','Betreff / Artikel','Brutto','Gebühr','Netto','Währung','Betrag in €','Transaktionscode','Status','Zuordnung']];
  ppList(y).slice().reverse().forEach(function(t){var c=ppEur(t),d=t.doc&&getDoc(t.doc);
    rows.push([dDE(t.datum),t.zeit||'',ppArt(t),t.name,t.email,[t.betreff,(t.items||[]).map(function(i){return i.t;}).join(', '),t.notiz].filter(Boolean).join(' | '),money(t.c),money(t.fee||0),money(t.c+(t.fee||0)),t.cur,c!=null?money(c):'',t.id,t.st==='P'?'ausstehend':'abgeschlossen',d?'Rechnung '+d.nr:t.aus?'Ausgabe':'']);});
  return '﻿'+rows.map(function(r){return r.map(function(v){v=String(v==null?'':v);return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(';');}).join('\r\n');
}

/* ---------- Verbindung einrichten ---------- */
async function ppSetSheet(){
  await ppCheckHas();
  var desk=!!window.FoxDesk,canApi=!!(R&&R.ppApi);
  var h='<h3>PayPal verbinden</h3>';
  if(!canApi)h+='<div class="note">Der direkte Abruf geht in der Handy- und Windows-App. Hier kannst du die CSV-Datei von paypal.com laden.</div>';
  h+='<div class="srow"><b>So bekommst du die Zugangsdaten (einmalig, ca. 5 Minuten)</b><small>1. Am PC <b>developer.paypal.com</b> öffnen und mit deinem PayPal-<b>Geschäftskonto</b> anmelden (ein Privatkonto kannst du bei PayPal kostenlos umstellen).<br>'+
    '2. „Apps &amp; Credentials“ › oben auf <b>Live</b> stellen › „Create App“, Name z. B. Fox Rechnung, Typ „Merchant“.<br>'+
    '3. In der App unten bei den Funktionen <b>Transaction Search</b> und <b>Invoicing</b> anhaken und speichern.<br>'+
    '4. <b>Client ID</b> und <b>Secret</b> kopieren und hier einfügen.<br>Hinweis: Nach dem Anhaken kann es ein paar Stunden dauern, bis PayPal den Abruf freigibt.</small>'+
    '<button class="btn sm" data-act="pp-dev">developer.paypal.com öffnen</button></div>';
  h+='<div class="srow"><label class="fl"><span>Client ID</span><input type="text" id="ppCid" value="'+esc(D.pp.clientId||'')+'" autocomplete="off" spellcheck="false"></label>'+
    '<label class="fl"><span>Secret '+(PP.has?'(gespeichert – nur zum Ändern eintragen)':'')+'</span><input type="password" id="ppSec" placeholder="'+(PP.has?'••••••••':'')+'" autocomplete="off"></label>'+
    '<label class="srow line" style="gap:10px;padding:0;border:0"><span style="flex:1">PayPal-Rechnungen mit abrufen</span><input type="checkbox" class="sw" id="ppInv"'+(D.pp.inv!==false?' checked':'')+'></label>'+
    '<label class="srow line" style="gap:10px;padding:0;border:0"><span style="flex:1">Beim Start automatisch abrufen (1× am Tag)</span><input type="checkbox" class="sw" id="ppAuto"'+(D.pp.auto!==false?' checked':'')+'></label>'+
    '<small>Das Secret wird nur verschlüsselt auf diesem '+(desk?'PC':'Handy')+' gespeichert, nicht in Sicherungen und nicht beim Abgleich.</small></div>';
  h+='<button class="btn pri wide" data-act="pp-save">'+ic('check')+'Speichern und testen</button>';
  if(D.pp.clientId)h+='<button class="btn wide" data-act="pp-off">Verbindung trennen</button>';
  h+='<div class="srow"><b>Ohne Zugangsdaten: CSV-Datei</b><small>Auf paypal.com: Aktivitäten › Kontoauszüge › <b>Aktivitäten-Download</b>, Zeitraum wählen, Format CSV. Die Datei hier laden.</small><button class="btn sm" data-act="pp-csv">'+ic('doc')+'CSV-Datei laden</button></div>';
  openSheet(h);
}
async function ppSave(){
  var cid=$('#ppCid').value.trim(),sec=$('#ppSec').value.trim();
  D.pp.inv=$('#ppInv').checked;D.pp.auto=$('#ppAuto').checked;
  if(!cid){toast('Bitte die Client ID eintragen.');return;}
  D.pp.clientId=cid;D.pp.err='';
  try{if(sec&&R&&R.ppSetSecret)await R.ppSetSecret({secret:sec});}catch(e){toast(errText(e));return;}
  await ppCheckHas();store();
  if(!PP.has){toast('Bitte auch das Secret eintragen.');return;}
  openSheet('<h3>Verbindung wird getestet …</h3><div class="srow"><span class="spin"></span></div>');
  try{
    var d=iso(new Date(Date.now()-5*864e5));
    await ppApi('/v1/reporting/transactions?start_date='+encodeURIComponent(ppStamp(d))+'&end_date='+encodeURIComponent(ppStamp(today(),true))+'&fields=transaction_info&page_size=1');
    openSheet('<h3>PayPal ist verbunden ✓</h3><div class="srow"><small>Jetzt kannst du deine Zahlungen abrufen. Beim ersten Mal am besten das ganze Jahr.</small></div><button class="btn pri wide" data-act="pp-range">'+ic('down')+'Jetzt abrufen</button><button class="btn wide" data-act="pp-view">Zum PayPal-Archiv</button>');
  }catch(e){
    var msg=e.perm?'Die Anmeldung klappt, aber PayPal erlaubt den Abruf der Zahlungen noch nicht. Bei der App im Entwicklerbereich „Transaction Search“ anhaken und speichern. Danach kann es ein paar Stunden dauern.':errText(e);
    openSheet('<h3>Noch nicht ganz</h3><div class="srow"><small style="color:var(--fg)">'+esc(msg)+'</small></div><button class="btn wide" data-act="pp-set">Zurück</button>');
  }
}

/* ---------- Klicks ---------- */
document.addEventListener('click',async function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'pp-view':closeSheet();go('paypal');break;
    case 'pp-set':ppSetSheet();break;
    case 'pp-dev':if(window.FoxDesk)FoxDesk.openExternal('https://developer.paypal.com/dashboard/applications/live');else window.open('https://developer.paypal.com/dashboard/applications/live','_blank');break;
    case 'pp-save':ppSave();break;
    case 'pp-off':D.pp.clientId='';D.pp.err='';try{if(R&&R.ppSetSecret)await R.ppSetSecret({secret:''});}catch(x){}PP.has=false;store();closeSheet();render();toast('PayPal getrennt. Das Archiv bleibt erhalten.');break;
    case 'pp-range':if(!ppOn()){ppSetSheet();break;}ppRangeSheet();break;
    case 'pp-run':ppRun({from:b.dataset.from,to:b.dataset.to});break;
    case 'pp-run-own':{var f=$('#ppF').value,t2=$('#ppT').value;if(!f||!t2||f>t2){toast('Bitte einen gültigen Zeitraum wählen.');break;}ppRun({from:f,to:t2>today()?today():t2});break;}
    case 'pp-csv':ppCsvStart();break;
    case 'pp-match':ppMatch();break;
    case 'pp-all':PP.M.outs.forEach(function(x){x.on=true;});ppMatchSheet();break;
    case 'pp-apply':if(PP.M)ppApply();break;
    case 'pp-y':PP.y=b.dataset.y;renderPayPal();break;
    case 'pp-intern':PP.intern=!PP.intern;renderPayPal();break;
    case 'pp-tx':ppTxSheet(b.dataset.id);break;
    case 'pp-opendoc':closeSheet();go('show',b.dataset.id);break;
    case 'pp-openaus':closeSheet();go('ausgaben');setTimeout(function(){ausSheet(b.dataset.id);},50);break;
    case 'pp-toaus':{var t=getPP(PP.cur);if(!t)break;var a=await ppAusFrom(t);delete t.neu;store();render();ausSheet(a.id);toast('Als Ausgabe übernommen – bitte Kategorie prüfen.',4500);break;}
    case 'pp-todoc':{var t3=getPP(PP.cur),id=$('#ppDoc').value,d=getDoc(id);if(!t3||!d){toast('Bitte eine Rechnung wählen.');break;}var c=ppEur(t3);
      d.status='bezahlt';d.bezahltAm=t3.datum;d.zahlart='paypal';if(c!==calc(d).pay)d.bezahltBetrag=c;else delete d.bezahltBetrag;t3.doc=d.id;delete t3.neu;store();closeSheet();render();toast(d.nr+' ist als bezahlt markiert.');break;}
    case 'pp-unlink':{var t4=getPP(PP.cur);if(!t4)break;
      if(t4.doc){var d4=getDoc(t4.doc);if(d4&&d4.status==='bezahlt'&&d4.bezahltAm===t4.datum){d4.status='offen';d4.bezahltAm='';delete d4.bezahltBetrag;}delete t4.doc;}
      if(t4.aus){D.ausgaben=D.ausgaben.filter(function(x){return x.id!==t4.aus;});delete t4.aus;}
      store();ppTxSheet(t4.id);render();toast('Zuordnung gelöst.');break;}
    case 'pp-beleg':{var t5=getPP(PP.cur);if(!t5)break;closeSheet();openB64(pdfB64(ppBelegPdf([t5])),ppBelegName(t5),'PayPal-Beleg',{d:null});break;}
    case 'pp-beleg-share':{var t6=getPP(PP.cur);if(!t6)break;var b6=pdfB64(ppBelegPdf([t6])),n6=ppBelegName(t6);
      try{if(R)await R.share({data:b6,name:n6,mime:'application/pdf',subject:n6,text:'',email:'',title:'Senden mit'});else webDownload(b6,n6,'application/pdf');}catch(x){toast(errText(x));}break;}
    case 'pp-xls':exportFile(ppCsvExport(PP.y),'PayPal '+PP.y+'.csv','text/csv',false,'PayPal '+PP.y);break;
    case 'pp-pdfs':{var L=ppList(PP.y).filter(function(t){return !t.intern;}).slice().reverse();if(!L.length){toast('Keine Buchungen in '+PP.y+'.');break;}
      var b7=pdfB64(ppBelegPdf(L)),n7='PayPal-Belege '+PP.y+'.pdf';
      try{if(R){var r7=await R.saveFile({data:b7,name:n7,mime:'application/pdf',folder:'PayPal '+PP.y});toast('Gespeichert: '+(r7.path||n7)+' ('+L.length+' Belege)',5000);}else webDownload(b7,n7,'application/pdf');}catch(x){toast(errText(x));}break;}
  }
});

/* ---------- Einbindung: Einstellungen, Startseite, Steuerberater-Paket ---------- */
(function(){var _es=window.extraSettings;window.extraSettings=function(){return sRow('pp-set','PayPal',D.pp.clientId?'Verbunden'+(D.pp.last?' · zuletzt abgerufen '+dDE(D.pp.last):''):'Zahlungen und PayPal-Rechnungen abrufen und archivieren')+(_es?_es():'');};})();
(function(){var _eh=window.extraHome;window.extraHome=function(y){
  var h=_eh?_eh(y):'',neu=D.ppTx.filter(function(t){return t.neu&&!t.intern;}).length;
  if(neu)h='<button class="btn wide" data-act="pp-match" style="min-height:48px">💳 PayPal: '+neu+' neue Zahlung'+(neu===1?'':'en')+' zuordnen</button>'+h;
  else if(D.pp.clientId||D.ppTx.length)h='<button class="btn wide" data-act="pp-view" style="min-height:44px">💳 PayPal-Archiv</button>'+h;
  return h;};})();
/* Beim Start: Secret prüfen und 1× am Tag still abrufen */
setTimeout(async function(){
  await ppCheckHas();
  if(ppOn()&&D.pp.auto!==false&&(!D.pp.lastRun||Date.now()-D.pp.lastRun>20*3600e3))ppRun({silent:true});
},5000);
