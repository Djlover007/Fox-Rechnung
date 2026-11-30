'use strict';
/* ================= Rechnungsdesign, englische Texte, Unterschrift ================= */
D.set.design=Object.assign({farbe:'neutral',schrift:'helvetica',logo:'rechts'},D.set.design||{});
var EN_DEF={introRE:'Thank you for your order. We hereby invoice the following services:',outroRE:'Thank you for your business.',
  introAN:'Thank you for your enquiry. We are pleased to offer the following:',outroAN:'We look forward to your order.',
  introAB:'Thank you for your order. We hereby confirm the following services:',outroAB:'We look forward to working with you.',
  introLS:'We hereby deliver the following goods and services:',outroLS:'Please check the delivery. The invoice will follow separately.',
  introGS:'We hereby credit you with the following amounts:',outroGS:'The amount will be transferred to your account.'};
var FN={helvetica:'Klar (Helvetica)',times:'Klassisch (Times)',courier:'Schreibmaschine (Courier)'};
var FC={neutral:'Neutral',orange:'Fox-Orange',blau:'Blau',gruen:'Grün',rot:'Rot',lila:'Lila',petrol:'Petrol',schwarz:'Schwarz'};
function designSheet(){
  var ds=D.set.design;
  openSheet('<h3>Rechnungsdesign</h3><div class="srow"><b>Farbe</b><div class="chips">'+Object.keys(FC).map(function(c){var rgb=DCOL[c];return '<button class="chip" data-act="ds" data-k="farbe" data-v="'+c+'" aria-pressed="'+(ds.farbe===c)+'"><span style="display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:-1px;background:rgb('+rgb.join(',')+')"></span>'+FC[c]+'</button>';}).join('')+'</div></div>'+
    '<div class="srow"><b>Schrift</b><div class="chips">'+Object.keys(FN).map(function(f){return '<button class="chip" data-act="ds" data-k="schrift" data-v="'+f+'" aria-pressed="'+(ds.schrift===f)+'">'+FN[f]+'</button>';}).join('')+'</div></div>'+
    '<div class="srow"><b>Logo / Firmenname</b><div class="chips"><button class="chip" data-act="ds" data-k="logo" data-v="rechts" aria-pressed="'+(ds.logo!=='links')+'">Rechts</button><button class="chip" data-act="ds" data-k="logo" data-v="links" aria-pressed="'+(ds.logo==='links')+'">Links</button></div></div>'+
    '<button class="btn pri wide" data-act="ds-preview">'+ic('eye')+'Vorschau</button><p class="hint">Englische Rechnungen stellst du pro Kunde ein (Kunde › Sprache der Belege).</p>');
}
function sampleDoc(){
  var k=D.kunden[0]||{id:'_m',name:'Max Mustermann',str:'Musterweg 1',plz:'12345',ort:'Musterstadt',nr:'K-1001'};
  return {id:'_prev',typ:'RE',status:'offen',nr:'RE-'+today().slice(0,4)+'-001',kundeId:k.id,k:k,f:D.firm,ku:!!D.set.ku,datum:today(),leistung:today(),ziel:+D.set.ziel||14,betreff:'Beispiel',intro:D.set.introRE,outro:D.set.outroRE,
    pos:[{t:'Arbeitszeit',d:'Beispiel-Position',m:3,e:'Std.',p:+D.set.satz||35,u:+D.set.ust},{t:'Anfahrt',m:1,e:'Pauschal',p:20,u:+D.set.ust}]};
}
/* Englische Standardtexte, sobald ein englischsprachiger Kunde gewählt wird */
function applyLang(d){
  var k=getK(d.kundeId);if(!k||d.status!=='entwurf')return false;var typ=d.typ,ch=false;
  if(k.sprache==='en'){if(!d.intro||d.intro===D.set['intro'+typ]){d.intro=EN_DEF['intro'+typ]||d.intro;ch=true;}if(!d.outro||d.outro===D.set['outro'+typ]){d.outro=EN_DEF['outro'+typ]||d.outro;ch=true;}}
  else{if(d.intro===EN_DEF['intro'+typ]){d.intro=D.set['intro'+typ];ch=true;}if(d.outro===EN_DEF['outro'+typ]){d.outro=D.set['outro'+typ];ch=true;}}
  return ch;
}
/* ---------- Unterschrift ---------- */
var sigCtx=null,sigHas=false;
function sigSheet(d){
  openSheet('<h3>'+(d.typ==='LS'?'Empfang bestätigen lassen':'Auftrag unterschreiben lassen')+'</h3><p class="hint">'+esc(docName(d)+' '+d.nr)+' · '+eur(calc(d).gross)+'</p>'+
    '<div class="sigwrap"><canvas id="sigC"></canvas><span>Hier unterschreiben</span></div>'+
    '<label class="fl"><span>Name in Druckbuchstaben</span><input type="text" id="sigN" value="'+esc((kOf(d)||{}).name||kName(kOf(d))||'')+'"></label>'+
    '<div class="g2"><button class="btn" data-act="sig-clear">Löschen</button><button class="btn pri" data-act="sig-save">'+ic('check')+'Speichern</button></div>');
  var c=$('#sigC'),r=c.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  c.width=Math.round(r.width*dpr);c.height=Math.round(r.height*dpr);
  sigCtx=c.getContext('2d');sigCtx.scale(dpr,dpr);sigCtx.lineWidth=2.4;sigCtx.lineCap='round';sigCtx.lineJoin='round';sigCtx.strokeStyle='#14213d';sigHas=false;
  var drawing=false,last=null;
  function pt(e){var b=c.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};}
  c.addEventListener('pointerdown',function(e){drawing=true;last=pt(e);c.setPointerCapture(e.pointerId);e.preventDefault();$('.sigwrap span').style.display='none';});
  c.addEventListener('pointermove',function(e){if(!drawing)return;var p=pt(e);sigCtx.beginPath();sigCtx.moveTo(last.x,last.y);sigCtx.lineTo(p.x,p.y);sigCtx.stroke();last=p;sigHas=true;e.preventDefault();});
  ['pointerup','pointercancel','pointerleave'].forEach(function(ev){c.addEventListener(ev,function(){drawing=false;});});
}
function sigImage(){
  var c=$('#sigC'),o=document.createElement('canvas'),w=600,h=Math.round(600*c.height/c.width);o.width=w;o.height=h;
  var x=o.getContext('2d');x.drawImage(c,0,0,w,h);return o.toDataURL('image/png');
}
(function(){var _es=window.extraSettings;window.extraSettings=function(){var ds=D.set.design;return sRow('set-design','Rechnungsdesign',(FC[ds.farbe]||'Neutral')+' · '+(FN[ds.schrift]||'')+' · Logo '+(ds.logo==='links'?'links':'rechts'))+(_es?_es():'');};})();
(function(){var _ea=window.extraActs;window.extraActs=function(d){var h=_ea?_ea(d):'';if((d.typ==='AN'||d.typ==='AB'||d.typ==='LS')&&d.status!=='entwurf')h='<button class="btn" data-act="sig">'+ic('check')+(d.sig?'Neu unterschreiben':'Unterschrift')+'</button>'+h;return h;};})();
(function(){var _sh=window.extraShow;window.extraShow=function(d){var h=_sh?_sh(d):'';if(d.sig)h='<div class="box"><p class="lbl" style="margin:0">'+(d.typ==='LS'?'Empfang bestätigt':'Unterschrieben')+'</p><img src="'+d.sig.img+'" alt="Unterschrift" style="max-width:220px;background:#fff;border-radius:8px"><small class="hint">'+esc(d.sig.name||'')+' · '+dDE(d.sig.datum)+'</small></div>'+h;return h;};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var d=cur?getDoc(cur):null;
  switch(b.dataset.act){
    case 'set-design':designSheet();break;
    case 'ds':D.set.design[b.dataset.k]=b.dataset.v;store();designSheet();break;
    case 'ds-preview':closeSheet();openB64(pdfB64(makePdf(sampleDoc())),'Vorschau.pdf','Design-Vorschau',{d:null});break;
    case 'setk':setTimeout(function(){var dd=cur?getDoc(cur):null;if(dd&&applyLang(dd)){store();if(view==='edit')renderEdit();}},0);break;
    case 'sig':if(d)sigSheet(d);break;
    case 'sig-clear':if(sigCtx){var c=$('#sigC');sigCtx.clearRect(0,0,c.width,c.height);sigHas=false;$('.sigwrap span').style.display='';}break;
    case 'sig-save':if(d){if(!sigHas){toast('Bitte zuerst unterschreiben.');return;}d.sig={img:sigImage(),name:$('#sigN').value.trim(),datum:today()};if(d.typ==='AN'&&d.status==='offen')d.status='angenommen';store();closeSheet();render();toast('Unterschrift gespeichert – sie steht jetzt auch im PDF.');}break;
  }
});
