'use strict';
/* ================= Mehrere Rechnungen auswählen: gemeinsam als bezahlt markieren oder wieder öffnen ================= */
var MS={on:false,sel:{},list:[]};
function msCan(d){return d.typ==='RE'&&(d.status==='offen'||d.status==='bezahlt');}
function msSel(st){return MS.list.filter(function(d){return MS.sel[d.id]&&(!st||d.status===st);});}
function msSum(l){return l.reduce(function(s,d){return s+calc(d).pay;},0);}
function msN(n){return n+' Rechnung'+(n===1?'':'en');}
function msOff(){MS.on=false;MS.sel={};}
function msRow(d){
  var k=kOf(d),can=msCan(d),on=!!MS.sel[d.id],s=stat(d);
  return '<button class="drow" data-act="ms-t" data-id="'+d.id+'" role="checkbox" aria-checked="'+on+'"'+(can?'':' disabled')+' style="'+(can?'':'opacity:.45;')+(on?'box-shadow:0 0 0 2px var(--accent)':'')+'">'+
    '<span style="flex:none;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;border:2px solid '+(on?'var(--accent)':'var(--muted)')+';background:'+(on?'var(--accent)':'transparent')+';color:var(--accent-ink)">'+(on?ic('check'):'')+'</span>'+
    '<div class="tx"><b>'+esc(kName(k)||'Kein Kunde')+'</b><small>'+esc((d.nr||'Entwurf')+' · '+docName(d))+'</small><small>'+dDE(d.datum)+(d.typ==='RE'&&d.status==='offen'?' · fällig '+dDE(due(d)):'')+'</small></div>'+
    '<div class="am"><b'+(s==='ueber'?' style="color:var(--bad)"':'')+'>'+eur(calc(d).pay)+'</b>'+pill(d)+'</div></button>';
}
function msBar(){
  var o=msSel('offen'),p=msSel('bezahlt'),n=o.length+p.length;
  return '<div id="msBar" style="position:sticky;bottom:0;z-index:3;margin-top:10px;padding:12px;border-radius:16px;background:var(--surface);box-shadow:0 -4px 18px rgba(0,0,0,.18)">'+
    '<p style="margin:0 0 8px;font-weight:600">'+(n?msN(n)+' · '+eur(msSum(o.concat(p))):'Tippe die Rechnungen an')+'</p>'+
    (o.length?'<button class="btn grn wide" data-act="ms-paid">'+ic('check')+(p.length?o.length+' offene als bezahlt':'Als bezahlt markieren')+'</button>':'')+
    (p.length?'<button class="btn wide" data-act="ms-open"'+(o.length?' style="margin-top:8px"':'')+'>'+ic('undo')+(o.length?p.length+' bezahlte wieder öffnen':'Wieder auf offen setzen')+'</button>':'')+'</div>';
}
(function(){
  var orig=docListHtml;
  window.docListHtml=docListHtml=function(list,sum){
    MS.list=list;
    var can=list.filter(msCan);
    if(!MS.on)return (can.length?'<button class="btn sm" data-act="ms-on" style="float:right;margin-top:-6px">'+ic('check')+'Auswählen</button>':'')+orig(list,sum).replace('class="list"','class="list" style="clear:both"');
    /* Was durch Filter oder Suche nicht mehr zu sehen ist, ist auch nicht mehr ausgewählt */
    var keep={};can.forEach(function(d){if(MS.sel[d.id])keep[d.id]=1;});MS.sel=keep;
    var all=can.length&&can.every(function(d){return keep[d.id];});
    return '<div class="g2" style="margin-bottom:10px"><button class="btn sm" data-act="ms-all"'+(can.length?'':' disabled')+'>'+(all?'Keine auswählen':'Alle auswählen ('+can.length+')')+'</button><button class="btn sm" data-act="ms-off">Abbrechen</button></div>'+
      (list.length?'<div class="list">'+list.map(msRow).join('')+'</div>':orig(list,sum))+msBar();
  };
  var g=go;window.go=go=function(){msOff();return g.apply(this,arguments);};
  var fb=window.foxBack;window.foxBack=function(){
    if(MS.on&&view==='docs'&&!$('#sheet').classList.contains('open')){msOff();msDraw();return true;}
    return fb.apply(this,arguments);};
})();
function msDraw(){var el=$('#docList');if(!el)return;var s=0;MS.list.forEach(function(d){if(!isOff(d.typ)||docFilter===d.typ)s+=calc(d).pay;});el.innerHTML=docListHtml(MS.list,s);}
function msPaidSheet(){
  var l=msSel('offen');if(!l.length)return;
  openSheet('<h3>'+msN(l.length)+' als bezahlt markieren</h3><div class="srow"><b>Zusammen '+eur(msSum(l))+'</b><small>'+l.slice(0,8).map(function(d){return esc(d.nr+' · '+kName(kOf(d)))+' · '+eur(calc(d).pay);}).join('<br>')+(l.length>8?'<br>und '+(l.length-8)+' weitere':'')+'</small>'+
    '<label class="fl"><span>Zahlung eingegangen am</span><input type="date" id="msAt" value="'+today()+'"></label><small>Das Datum gilt für alle ausgewählten und entscheidet, in welchem Jahr die Einnahme zählt. Es wird jeweils der volle Betrag eingetragen.</small></div>'+
    '<button class="btn grn wide" data-act="ms-paid-go">'+ic('check')+'Bezahlt</button><button class="btn wide" data-act="close">Abbrechen</button>');
}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var l;
  switch(b.dataset.act){
    case 'ms-on':MS.on=true;MS.sel={};msDraw();break;
    case 'ms-off':msOff();msDraw();break;
    case 'ms-t':if(MS.sel[b.dataset.id])delete MS.sel[b.dataset.id];else MS.sel[b.dataset.id]=1;msDraw();break;
    case 'ms-all':{var c=MS.list.filter(msCan),all=c.every(function(d){return MS.sel[d.id];});MS.sel={};if(!all)c.forEach(function(d){MS.sel[d.id]=1;});msDraw();break;}
    case 'ms-paid':msPaidSheet();break;
    case 'ms-paid-go':l=msSel('offen');if(!l.length)break;var at=$('#msAt').value||today();
      l.forEach(function(d){d.status='bezahlt';d.bezahltAm=at;delete d.bezahltBetrag;});
      msOff();store();closeSheet();renderDocs();toast(msN(l.length)+' als bezahlt markiert.');break;
    case 'ms-open':l=msSel('bezahlt');if(!l.length)break;
      openSheet('<h3>'+msN(l.length)+' wieder auf offen setzen?</h3><div class="srow"><small>Das Zahlungsdatum wird dabei entfernt.</small></div><button class="btn pri wide" data-act="ms-open-go">'+ic('undo')+'Ja, wieder öffnen</button><button class="btn wide" data-act="close">Abbrechen</button>');break;
    case 'ms-open-go':l=msSel('bezahlt');if(!l.length)break;
      l.forEach(function(d){d.status=d.gs?'gutschrift':'offen';delete d.bezahltAm;delete d.bezahltBetrag;});
      msOff();store();closeSheet();renderDocs();toast(msN(l.length)+' wieder offen.');break;
  }
});
