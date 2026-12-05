'use strict';
/* ================= Zahlungsabgleich mit dem Kontoauszug (CSV / Excel der Bank) =================
   Eingänge werden offenen Rechnungen zugeordnet (Rechnungsnummer im Verwendungszweck, Betrag, Name).
   Abbuchungen können als Ausgaben übernommen werden. */
var BK=null;
var BKF=[['datum','Buchungsdatum',1],['betrag','Betrag',0],['haben','Haben (Eingang)',0],['soll','Soll (Ausgang)',0],['zweck','Verwendungszweck',0],['name','Name (Auftraggeber/Empfänger)',0]];
var BKG=[['datum',/^buchungs(tag|datum)|^datum|^date|wertstellung|valuta/i,/zahlungs/i],['haben',/^haben|eingang|gutschrift/i,null],['soll',/^soll|ausgang|lastschrift/i,null],
  ['betrag',/betrag|umsatz|amount|wert\b/i,/saldo|währung|waehrung|soll|haben/i],['zweck',/verwendungszweck|^zweck|reference|details|beschreibung/i,/art$/i],
  ['name',/auftraggeber|empfänger|empfaenger|zahlungspflichtig|begünstigt|beguenstigt|name|gegenseite|partner/i,/iban|konto|bank|bic/i]];
function bkGuess(head){var m={},used={};BKG.forEach(function(g){for(var j=0;j<head.length;j++){if(used[j])continue;if(g[1].test(head[j])&&!(g[2]&&g[2].test(head[j]))){m[g[0]]=j;used[j]=1;break;}}});
  if(m.zweck==null){for(var j=0;j<head.length;j++)if(!used[j]&&/buchungstext|text|vorgang|info/i.test(head[j])){m.zweck=j;break;}}return m;}
function bkStart(){fileMode='bank';var i=$('#fileIn');i.value='';i.multiple=false;i.removeAttribute('capture');i.accept='.csv,.txt,.xlsx,.xls,text/csv,*/*';i.click();}
$('#fileIn').addEventListener('change',async function(e){
  if(fileMode!=='bank')return;
  var f=e.target.files&&e.target.files[0];if(!f)return;
  openSheet('<h3>Kontoauszug wird gelesen …</h3><div class="srow"><span class="spin"></span></div>');
  try{var r=await impRead(f);BK={file:r.name,head:r.head,rows:r.rows,map:bkGuess(r.head)};
    if(BK.map.datum==null||(BK.map.betrag==null&&BK.map.haben==null))bkMapSheet();else bkMatch();}
  catch(x){openSheet('<h3>Lesen nicht möglich</h3><div class="srow"><small style="color:var(--fg)">'+esc(errText(x))+'</small><small>Im Online-Banking findest du meist „Umsätze exportieren“ › CSV.</small></div><button class="btn wide" data-act="close">OK</button>');}
});
function bkMapSheet(){
  var opts=function(sel){return '<option value="">– nicht vorhanden –</option>'+BK.head.map(function(h,j){var smp='';for(var i=0;i<BK.rows.length&&i<15&&!smp;i++)smp=impStr(BK.rows[i][j]);return '<option value="'+j+'"'+(sel===j?' selected':'')+'>'+esc(h)+(smp?' (z. B. '+esc(smp.slice(0,20))+')':'')+'</option>';}).join('');};
  openSheet('<h3>Spalten zuordnen</h3><p class="hint">'+esc(BK.file)+' · '+BK.rows.length+' Buchungen</p><div class="srow">'+BKF.map(function(f){return '<label class="fl"><span>'+f[1]+(f[2]?' *':'')+'</span><select data-bk="'+f[0]+'">'+opts(BK.map[f[0]])+'</select></label>';}).join('')+
    '<small>Betrag ODER Haben/Soll reicht.</small></div><button class="btn pri wide" data-act="bk-go">Weiter</button>');
}
function nrm(s){return String(s||'').toLowerCase().replace(/[^a-z0-9äöüß]/g,'');}
function bkRows(){
  var m=BK.map,out=[];
  BK.rows.forEach(function(r){
    var g=function(k){return m[k]==null?'':r[m[k]];};
    var dt=impDate(g('datum'));if(!dt)return;
    var a=impAmt(g('betrag'));
    if(isNaN(a)){var hb=impAmt(g('haben')),sl=impAmt(g('soll'));a=!isNaN(hb)&&hb?Math.abs(hb):(!isNaN(sl)&&sl?-Math.abs(sl):NaN);}
    if(isNaN(a)||!a)return;
    out.push({datum:dt,c:cents(a),zweck:impStr(g('zweck')),name:impStr(g('name')),all:r.map(impStr).join(' ')});
  });
  return out;
}
function bkBest(r,open,taken){
  var z=nrm(r.all),best=null,bs=0;
    open.forEach(function(d){
      if(taken[d.id])return;
      var c=calc(d),sk=skontoInfo(d),sc=0,why=[];
      var n=nrm(d.nr),digits=String(d.nr||'').replace(/\D/g,'');
      if(n&&z.indexOf(n)>=0){sc+=6;why.push('Nummer '+d.nr+' im Zweck');}
      else if(digits.length>=3&&String(r.all).replace(/\D+/g,' ').split(' ').indexOf(digits)>=0){sc+=3;why.push('Nummer ähnlich');}
      if(r.c===c.pay){sc+=4;why.push('Betrag passt');}else if(sk&&r.c===sk.zahl){sc+=4;why.push('Betrag mit Skonto');}
      var k=kOf(d)||{},nm=nrm(k.firma||'')+' '+nrm(k.name||'');
      var toks=String((k.firma||'')+' '+(k.name||'')).toLowerCase().split(/[^a-zäöüß]+/).filter(function(t){return t.length>=4&&!/gmbh|firma|herr|frau/.test(t);});
      if(toks.some(function(t){return nrm(r.name+' '+r.zweck).indexOf(t)>=0;})){sc+=2;why.push('Name passt');}
      if(r.email&&k.email&&String(r.email).toLowerCase()===String(k.email).toLowerCase()){sc+=3;why.push('E-Mail passt');}
      if(r.datum<d.datum)sc-=3;
      if(sc>bs){bs=sc;best={d:d,why:why};}
    });
  return best?{best:best,sc:bs}:null;
}
function bkMatch(){
  var rows=bkRows();
  if(!rows.length){bkMapSheet();toast('Keine Buchungen erkannt – bitte Spalten prüfen.',5000);return;}
  var open=D.docs.filter(function(d){return d.typ==='RE'&&d.status==='offen';}),taken={},hits=[],rest=[],outs=[];
  rows.forEach(function(r){
    if(r.c<0){outs.push(r);return;}
    var b=bkBest(r,open,taken),best=b&&b.best,bs=b?b.sc:0;
    if(best&&bs>=5){taken[best.d.id]=1;hits.push({r:r,d:best.d,why:best.why,on:true});}else rest.push(r);
  });
  var have={};D.ausgaben.forEach(function(a){have[a.datum+'|'+a.c]=1;});
  outs=outs.filter(function(r){return !have[r.datum+'|'+(-r.c)];}).map(function(r){return {r:r,on:false,kat:katGuess(r.name+' '+r.zweck)};});
  BK.hits=hits;BK.rest=rest;BK.outs=outs;
  bkSheet();
}
function bkSheet(){
  var h='<h3>Zahlungsabgleich</h3><p class="hint">'+esc(BK.file)+'</p>';
  h+='<div class="srow"><b>'+BK.hits.length+' Zahlung'+(BK.hits.length===1?'':'en')+' zu offenen Rechnungen gefunden</b>'+(BK.rest.length?'<small>'+BK.rest.length+' weitere Eingänge passen zu keiner offenen Rechnung.</small>':'')+'</div>';
  BK.hits.forEach(function(x,i){h+='<label class="srow line" style="gap:10px"><div style="flex:1;min-width:0"><b>'+esc(x.d.nr)+' · '+esc(kName(kOf(x.d)))+'</b><br><small>'+dDE(x.r.datum)+' · '+eur(x.r.c)+' · '+esc(x.why.join(', '))+'</small></div><input type="checkbox" class="sw" data-bkh="'+i+'"'+(x.on?' checked':'')+'></label>';});
  if(BK.outs.length){
    h+='<div class="srow"><b>'+BK.outs.length+' Abbuchungen</b><small>Geschäftliche Ausgaben anhaken – sie werden als Ausgaben übernommen.</small></div>';
    BK.outs.slice(0,80).forEach(function(x,i){h+='<label class="srow line" style="gap:10px"><div style="flex:1;min-width:0"><b>'+esc(x.r.name||x.r.zweck.slice(0,40)||'Abbuchung')+'</b><br><small>'+dDE(x.r.datum)+' · '+eur(-x.r.c)+' · '+esc(x.kat)+'</small></div><input type="checkbox" class="sw" data-bko="'+i+'"'+(x.on?' checked':'')+'></label>';});
  }
  h+='<button class="btn pri wide" data-act="bk-apply">'+ic('check')+'Übernehmen</button><button class="btn wide" data-act="bk-map">Spalten ändern</button>';
  openSheet(h);
}
function bkApply(){
  var n=0,m=0;
  BK.hits.forEach(function(x){if(!x.on)return;var d=x.d;d.status='bezahlt';d.bezahltAm=x.r.datum;if(x.r.c!==calc(d).pay)d.bezahltBetrag=x.r.c;else delete d.bezahltBetrag;n++;});
  BK.outs.forEach(function(x){if(!x.on)return;D.ausgaben.push({id:uid(),datum:x.r.datum,c:-x.r.c,lieferant:(x.r.name||x.r.zweck).slice(0,60),kat:x.kat,zart:'ueberweisung',notiz:x.r.zweck.slice(0,120),bank:1});m++;});
  store();closeSheet();render();
  toast((n?n+' Rechnung'+(n===1?'':'en')+' als bezahlt markiert':'Keine Rechnung markiert')+(m?', '+m+' Ausgaben übernommen':'')+'.',5000);
  BK=null;
}
document.addEventListener('change',function(e){
  var t=e.target;if(!BK)return;
  if(t.dataset.bkh!=null)BK.hits[+t.dataset.bkh].on=t.checked;
  if(t.dataset.bko!=null)BK.outs[+t.dataset.bko].on=t.checked;
});
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'bk-start':bkStart();break;
    case 'bk-map':bkMapSheet();break;
    case 'bk-go':BK.map={};$$('[data-bk]',$('#sheet')).forEach(function(s){if(s.value!=='')BK.map[s.dataset.bk]=+s.value;});if(BK.map.datum==null||(BK.map.betrag==null&&BK.map.haben==null)){toast('Bitte Datum und Betrag zuordnen.');return;}bkMatch();break;
    case 'bk-apply':if(BK)bkApply();break;
  }
});
