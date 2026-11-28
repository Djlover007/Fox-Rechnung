'use strict';
/* ================= Import alter Rechnungen (CSV / Excel) =================
   Datei wählen → Spalten zuordnen (automatisch erraten) → Vorschau → importieren.
   Importierte Rechnungen sind „nachgetragen“ (alt:true) und lassen sich rückgängig machen. */
var IMP=null;
var IMPF=[
  ['nr','Rechnungsnummer',1],['datum','Rechnungsdatum',1],['kunde','Kunde / Firma',1],['brutto','Betrag brutto (Gesamt)',1],
  ['netto','Nettobetrag',0],['ust','USt.-Betrag',0],['bezahlt','Bezahlt am',0],['status','Status',0],['text','Beschreibung / Leistung',0],
  ['knr','Kundennummer',0],['str','Straße',0],['plz','PLZ',0],['ort','Ort',0],['email','E-Mail',0]];
var GUESS=[
  ['netto',/netto/i,null],['ust',/^(ust|mwst|umsatzsteuer|mehrwertsteuer|steuer|vat|tax)/i,/steuersatz|ust.?satz|mwst.?satz|%|nr\b|id\b/i],['bezahlt',/bezahlt|zahlungsdatum|zahlungseingang|bezahldatum|paid/i,/status/i],
  ['knr',/kunden.?n|kd.?.?nr|kontaktn|customer.?(no|nr|id)/i,null],['nr',/rechnungs.?n|beleg.?n|^nr\.?$|^nummer|invoice/i,/kund|kontakt/i],
  ['datum',/rechnungsdat|belegdat|^datum|^date|ausstellungs/i,/bezahlt|zahl|fällig|leistung/i],['brutto',/brutto|gesamt|^betrag|summe|total|amount|rechnungsbetrag/i,/netto|ust|mwst|steuer|offen/i],
  ['kunde',/kunde|firma|kontakt|empf|^name|customer|unternehmen/i,/nr|nummer|id$/i],['status',/status/i,null],['text',/beschreib|leistung|betreff|titel|position|text|bemerkung/i,null],
  ['str',/stra|adresse/i,null],['plz',/^plz|postleit|zip/i,null],['ort',/^ort|stadt|city/i,null],['email',/mail/i,null]];

function impLoadXlsx(){
  return new Promise(function(res,rej){
    if(window.XLSX)return res();
    var s=document.createElement('script');s.src='xlsx.js';s.onload=function(){res();};s.onerror=function(){rej(new Error('Excel-Leser fehlt'));};document.head.appendChild(s);
  });
}
function impDecode(buf){
  try{return new TextDecoder('utf-8',{fatal:true}).decode(buf);}catch(e){return new TextDecoder('windows-1252').decode(buf);}
}
function impCsv(text){
  text=text.replace(/^﻿/,'');
  var first=text.split(/\r?\n/).slice(0,5).join('\n');
  var cnt=function(c){return first.split(c).length;};
  var del=[';',',','\t'].sort(function(a,b){return cnt(b)-cnt(a);})[0];
  var rows=[],row=[],cell='',q=false;
  for(var i=0;i<text.length;i++){
    var ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else q=false;}else cell+=ch;continue;}
    if(ch==='"'){q=true;continue;}
    if(ch===del){row.push(cell);cell='';continue;}
    if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';continue;}
    cell+=ch;
  }
  if(cell!==''||row.length){row.push(cell);rows.push(row);}
  return rows;
}
function impStr(v){if(v==null)return '';if(v instanceof Date)return iso(v);return String(v).trim();}
function impDate(v){
  if(v==null||v==='')return '';
  if(v instanceof Date&&!isNaN(v))return iso(new Date(v.getTime()+12*3600e3));
  if(typeof v==='number'&&v>20000&&v<80000){var d=new Date(Math.round((v-25569)*864e5));return iso(new Date(d.getTime()+12*3600e3));}
  var s=String(v).trim(),m;
  if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)))return m[1]+'-'+pad(+m[2],2)+'-'+pad(+m[3],2);
  if((m=s.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/))){var y=+m[3];if(y<100)y+=2000;return y+'-'+pad(+m[2],2)+'-'+pad(+m[1],2);}
  return '';
}
function impAmt(v){
  if(typeof v==='number')return v;
  var s=String(v==null?'':v).replace(/[\s€]|EUR/gi,'');
  if(!s)return NaN;
  if(/^-?\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');
  var n=num(s);
  return /\d/.test(s)?n:NaN;
}
async function impRead(file){
  var buf=await file.arrayBuffer(),rows;
  if(/\.(xlsx|xls|ods)$/i.test(file.name||'')||/sheet|excel/i.test(file.type||'')){
    await impLoadXlsx();
    var wb=XLSX.read(buf,{type:'array',cellDates:true});
    var ws=wb.Sheets[wb.SheetNames[0]];
    rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:''});
  }else rows=impCsv(impDecode(buf));
  rows=rows.filter(function(r){return r&&r.some(function(c){return impStr(c)!=='';});});
  if(rows.length<2)throw new Error('In der Datei stehen keine Zeilen.');
  /* Kopfzeile: erste Zeile mit mind. 3 Textzellen ohne reine Zahlen */
  var hi=0;
  for(var i=0;i<Math.min(10,rows.length);i++){var t=rows[i].filter(function(c){var s=impStr(c);return s&&isNaN(impAmt(s))&&!impDate(c);}).length;if(t>=3){hi=i;break;}}
  var head=rows[hi].map(function(c,j){return impStr(c)||('Spalte '+(j+1));});
  return {name:file.name,head:head,rows:rows.slice(hi+1)};
}
function impGuess(head){
  var map={},used={};
  GUESS.forEach(function(g){
    for(var j=0;j<head.length;j++){if(used[j])continue;var h=head[j];if(g[1].test(h)&&!(g[2]&&g[2].test(h))){map[g[0]]=j;used[j]=1;break;}}
  });
  return map;
}
function impStart(){fileMode='import';var i=$('#fileIn');i.value='';i.accept='.csv,.txt,.xlsx,.xls,.ods,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,*/*';i.click();}
$('#fileIn').addEventListener('change',async function(e){
  if(fileMode!=='import')return;
  var f=e.target.files&&e.target.files[0];if(!f)return;
  openSheet('<h3>Datei wird gelesen …</h3><div class="srow"><span class="spin"></span></div>');
  try{
    var r=await impRead(f);
    IMP={file:r.name,head:r.head,rows:r.rows,map:impGuess(r.head),ku:!!D.set.ku,paid:true};
    impMapSheet();
  }catch(x){openSheet('<h3>Import nicht möglich</h3><div class="srow"><small style="color:var(--fg)">'+esc(errText(x))+'</small><small>Tipp: In Excel „Speichern unter › CSV (Trennzeichen-getrennt)“ wählen oder die .xlsx-Datei direkt nehmen.</small></div><button class="btn wide" data-act="close">OK</button>');}
});
function impSample(j){for(var i=0;i<IMP.rows.length&&i<20;i++){var v=impStr(IMP.rows[i][j]);if(v)return v;}return '';}
function impMapSheet(){
  var opts=function(sel){return '<option value="">– nicht vorhanden –</option>'+IMP.head.map(function(h,j){var smp=impSample(j);return '<option value="'+j+'"'+(sel===j?' selected':'')+'>'+esc(h)+(smp?' (z. B. '+esc(smp.slice(0,22))+')':'')+'</option>';}).join('');};
  var h='<h3>Spalten zuordnen</h3><p class="hint">'+esc(IMP.file)+' · '+IMP.rows.length+' Zeilen. Ich habe die Spalten erraten – prüf kurz, ob es passt.</p><div class="srow">';
  IMPF.forEach(function(f){h+='<label class="fl"><span>'+f[1]+(f[2]?' *':'')+'</span><select data-imp="'+f[0]+'">'+opts(IMP.map[f[0]])+'</select></label>';});
  h+='</div><div class="srow line"><div><b>Ohne Umsatzsteuer</b><br><small>Damals Kleinunternehmer (§ 19 UStG)</small></div><input type="checkbox" class="sw" id="impKu"'+(IMP.ku?' checked':'')+'></div>'+
    '<div class="srow line"><div><b>Ohne Zahlungsdatum als bezahlt</b><br><small>Alte Rechnungen ohne „Bezahlt am“ gelten als bezahlt (außer der Status sagt „offen“)</small></div><input type="checkbox" class="sw" id="impPaid"'+(IMP.paid?' checked':'')+'></div>'+
    '<button class="btn pri wide" data-act="imp-check">Weiter</button><button class="btn wide" data-act="close">Abbrechen</button>';
  openSheet(h);
}
function impReadMap(){
  IMP.map={};
  $$('[data-imp]',$('#sheet')).forEach(function(s){if(s.value!=='')IMP.map[s.dataset.imp]=+s.value;});
  IMP.ku=$('#impKu').checked;IMP.paid=$('#impPaid').checked;
}
function impBuild(){
  var m=IMP.map,out=[],skip=[],dup=0,seen={};
  var exist={};D.docs.forEach(function(d){if(d.nr&&d.status!=='entwurf')exist[d.nr]=1;});
  var g=function(r,k){return m[k]==null?'':r[m[k]];};
  IMP.rows.forEach(function(r,i){
    var nr=impStr(g(r,'nr')),dt=impDate(g(r,'datum')),kn=impStr(g(r,'kunde')),br=impAmt(g(r,'brutto'));
    if(!nr&&!dt&&!kn)return;
    if(!nr||!dt||isNaN(br)){skip.push(i+1);return;}
    if(exist[nr]||seen[nr]){dup++;return;}
    seen[nr]=1;
    var ne=impAmt(g(r,'netto')),ust=impAmt(g(r,'ust'));
    if(isNaN(ne)&&!isNaN(ust))ne=br-ust;
    var st=impStr(g(r,'status')).toLowerCase(),pd=impDate(g(r,'bezahlt'));
    var storno=/storn/.test(st);
    var paid=!!pd||/bezahlt|beglichen|paid|erledigt|ausgeglichen/.test(st)||(IMP.paid&&!/offen|unbezahlt|fällig|überfällig|open|mahn/.test(st));
    out.push({nr:nr,datum:dt,kunde:kn||'Unbekannter Kunde',brutto:br,netto:isNaN(ne)?null:ne,paid:paid,pd:pd||(paid?dt:''),storno:storno,
      text:impStr(g(r,'text')),knr:impStr(g(r,'knr')),str:impStr(g(r,'str')),plz:impStr(g(r,'plz')),ort:impStr(g(r,'ort')),email:impStr(g(r,'email'))});
  });
  return {list:out,skip:skip,dup:dup};
}
function impCheck(){
  impReadMap();
  var miss=IMPF.filter(function(f){return f[2]&&IMP.map[f[0]]==null;}).map(function(f){return f[1];});
  if(miss.length){toast('Bitte zuordnen: '+miss.join(', '),5000);return;}
  var b=impBuild();IMP.built=b;
  var sum=0,years={},newK={};
  b.list.forEach(function(x){sum+=cents(x.brutto);years[x.datum.slice(0,4)]=(years[x.datum.slice(0,4)]||0)+1;if(!impFindK(x))newK[x.kunde.toLowerCase()]=1;});
  var h='<h3>Vorschau</h3><div class="srow"><b>'+b.list.length+' Rechnungen · '+eur(sum)+'</b><small>'+Object.keys(years).sort().map(function(y){return y+': '+years[y];}).join(' · ')+'</small>'+
    '<small>'+Object.keys(newK).length+' neue Kunden werden angelegt</small>'+
    (b.dup?'<small>'+b.dup+' übersprungen, weil die Nummer schon da ist</small>':'')+
    (b.skip.length?'<small style="color:var(--bad)">'+b.skip.length+' Zeilen ohne Nummer, Datum oder Betrag übersprungen (Zeile '+b.skip.slice(0,8).join(', ')+(b.skip.length>8?' …':'')+')</small>':'')+'</div>';
  b.list.slice(0,4).forEach(function(x){h+='<div class="srow line"><div><b>'+esc(x.nr)+'</b><br><small>'+dDE(x.datum)+' · '+esc(x.kunde)+''+'</small></div><div style="text-align:right"><b>'+eur(cents(x.brutto))+'</b><br><small>'+(x.storno||x.brutto<0?'Storno':x.paid?'bezahlt':'offen')+'</small></div></div>';});
  if(!b.list.length)h+='<p class="hint">Nichts zu importieren. Prüf die Zuordnung der Spalten.</p><button class="btn wide" data-act="imp-map">Zurück</button>';
  else h+='<button class="btn pri wide" data-act="imp-go">'+ic('check')+b.list.length+' Rechnungen importieren</button><button class="btn wide" data-act="imp-map">Zuordnung ändern</button>';
  openSheet(h);
}
function impFindK(x){
  var n=x.kunde.toLowerCase();
  for(var i=0;i<D.kunden.length;i++){var k=D.kunden[i];if((x.knr&&k.nr===x.knr)||kName(k).toLowerCase()===n||(k.name||'').toLowerCase()===n)return k;}
  return null;
}
function impGo(){
  if(!IMP||!IMP.built)return;
  var batch='imp-'+Date.now(),n=0,nk=0;
  IMP.built.list.forEach(function(x){
    var k=impFindK(x);
    if(!k){k={id:uid(),firma:'',name:x.kunde,str:x.str,plz:x.plz,ort:x.ort,email:x.email,imp:batch};
      if(x.knr)k.nr=x.knr;else{D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;}
      if(/gmbh|ag\b|kg\b|e\.?\s?k\.?|ug\b|gbr|ohg|verein|e\.v\.|firma|praxis|bäckerei|autohaus/i.test(x.kunde)){k.firma=x.kunde;k.name='';}
      D.kunden.push(k);nk++;}
    var ku=IMP.ku||x.netto==null||Math.abs(x.netto-x.brutto)<0.005;
    var pos;
    if(ku)pos=[{t:x.text||'Leistung laut Rechnung '+x.nr,d:'',m:1,e:'Pauschal',p:x.brutto,u:0}];
    else{var rate=x.netto?Math.round((x.brutto/x.netto-1)*100):19;if([19,7,0,16,5].indexOf(rate)<0)rate=19;pos=[{t:x.text||'Leistung laut Rechnung '+x.nr,d:'',m:1,e:'Pauschal',p:x.netto,u:rate}];}
    var d={id:uid(),typ:x.storno||x.brutto<0?'ST':'RE',alt:true,imp:batch,nr:x.nr,kundeId:k.id,k:Object.assign({},k),f:firmSnap(),ku:ku,datum:x.datum,leistung:x.datum,leistungBis:'',ziel:0,gueltig:0,
      betreff:'',intro:'',outro:'',pos:pos,created:Date.now(),fin:Date.now()};
    if(d.typ==='ST'){d.status='storno';d.pos.forEach(function(p){if(p.p>0)p.p=-p.p;});}
    else{d.status=x.paid?'bezahlt':'offen';if(x.paid)d.bezahltAm=x.pd||x.datum;}
    if(ku&&!IMP.ku){d.ku=false;}
    D.docs.push(d);n++;
  });
  D.lastImp={id:batch,n:n,k:nk,file:IMP.file,t:Date.now()};
  if(!store()){impUndo(batch,true);return;}
  IMP=null;closeSheet();docFilter='alle';go('docs');
  openSheet('<h3>Import fertig</h3><div class="srow"><b>'+n+' Rechnungen importiert</b><small>'+nk+' neue Kunden angelegt. Sie zählen jetzt im Umsatz und in der Liste für den Steuerberater.</small></div>'+
    '<button class="btn pri wide" data-act="close">Super</button><button class="lnk" data-act="imp-undo">Import rückgängig machen</button>');
}
function impUndo(batch,silent){
  batch=batch||(D.lastImp&&D.lastImp.id);if(!batch)return;
  var before=D.docs.length;
  D.docs=D.docs.filter(function(d){return d.imp!==batch;});
  var used={};D.docs.forEach(function(d){if(d.kundeId)used[d.kundeId]=1;});
  D.kunden=D.kunden.filter(function(k){return k.imp!==batch||used[k.id];});
  var n=before-D.docs.length;
  if(D.lastImp&&D.lastImp.id===batch)delete D.lastImp;
  store();closeSheet();render();
  if(!silent)toast(n+' importierte Rechnungen entfernt.');else toast('Speicher voll – Import abgebrochen.',6000);
}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'imp-start':impStart();break;
    case 'imp-check':impCheck();break;
    case 'imp-map':impMapSheet();break;
    case 'imp-go':impGo();break;
    case 'imp-undo':impUndo();break;
  }
});
