'use strict';
/* ================= Rechnung aus PDF / Foto einlesen =================
   Android: PDF-Seiten werden gezeichnet und mit der Texterkennung (ML Kit, offline) gelesen.
   ocrParse() erkennt aus den Textzeilen (mit Position auf der Seite) Nummer, Datum, Kunde,
   Positionen und Beträge. Ergebnis: Entwurf „Alte Rechnung nachtragen“ zum Prüfen. */

var MONEY=/-?\d{1,3}(?:[.'  ]\d{3})+,\d{2}(?!\d)|-?\d+,\d{2}(?!\d)|-?\d{1,3}(?:,\d{3})+\.\d{2}(?!\d)|-?\d+\.\d{2}(?!\d)/g;
var MONATE={januar:1,jan:1,februar:2,feb:2,'märz':3,maerz:3,mrz:3,april:4,apr:4,mai:5,juni:6,jun:6,juli:7,jul:7,august:8,aug:8,september:9,sep:9,sept:9,oktober:10,okt:10,november:11,nov:11,dezember:12,dez:12};
function ocMoneyList(s){
  var out=[],m;s=String(s).replace(/(\d)\s+(,\d{2})/g,'$1$2').replace(/-\s+(\d)/g,'-$1');
  MONEY.lastIndex=0;
  while((m=MONEY.exec(s))){
    var t=m[0].replace(/[\s' ]/g,'');
    if(/,\d{2}$/.test(t))t=t.replace(/\./g,'').replace(',','.');else t=t.replace(/,/g,'');
    var v=parseFloat(t);if(isFinite(v))out.push(v);
  }
  return out;
}
function ocDate(s){
  s=String(s);var m;
  if((m=s.match(/(\d{1,2})\s?\.\s?(\d{1,2})\s?\.\s?(\d{4}|\d{2})(?!\d)/))){var y=+m[3];if(y<100)y+=2000;if(+m[2]>=1&&+m[2]<=12&&+m[1]>=1&&+m[1]<=31)return y+'-'+pad(+m[2],2)+'-'+pad(+m[1],2);}
  if((m=s.match(/(\d{4})-(\d{2})-(\d{2})/)))return m[1]+'-'+m[2]+'-'+m[3];
  if((m=s.match(/(\d{1,2})\.?\s+([A-Za-zÄÖÜäöü]{3,9})\.?\s+(\d{4})/))){var mo=MONATE[m[2].toLowerCase()];if(mo)return m[3]+'-'+pad(mo,2)+'-'+pad(+m[1],2);}
  return '';
}
function ocParse(pages){
  var L=[];
  pages.forEach(function(pg,pi){(pg.lines||[]).forEach(function(l){
    var t=String(l.t||'').replace(/\s+/g,' ').trim();if(!t)return;
    L.push({t:t,x:l.x/pg.w,y:l.y/pg.h,w:l.w/pg.w,h:l.h/pg.h,p:pi,cy:(l.y+l.h/2)/pg.h,r:(l.x+l.w)/pg.w});
  });});
  L.sort(function(a,b){return a.p-b.p||a.cy-b.cy||a.x-b.x;});
  var all=L.map(function(l){return l.t;}).join('\n');
  var res={nr:'',datum:'',leistung:'',ku:/§\s*19\s*(abs\.?\s*1\s*)?ustg|kleinunternehm/i.test(all),gross:null,net:null,tax:null,rate:null,k:{},knr:'',pos:[],posOk:false,miss:[]};
  function sameRow(a,b){return a.p===b.p&&Math.abs(a.cy-b.cy)<Math.max(a.h,b.h)*0.55;}
  function rowOf(l){return L.filter(function(o){return sameRow(o,l);}).sort(function(a,b){return a.x-b.x;});}
  function rightOf(l){return rowOf(l).filter(function(o){return o!==l&&o.x>l.x;});}
  function below(l){return L.filter(function(o){return o.p===l.p&&o.y>l.y+l.h*0.4&&o.y<l.y+l.h*3.2&&Math.abs(o.x-l.x)<0.12;}).sort(function(a,b){return a.y-b.y;})[0];}
  function val(labelRe,notRe,valFn){
    for(var i=0;i<L.length;i++){
      var l=L[i],m=l.t.match(labelRe);if(!m||(notRe&&notRe.test(l.t)))continue;
      var after=l.t.slice(m.index+m[0].length),v=valFn(after);if(v)return v;
      var rr=rightOf(l);for(var j=0;j<rr.length;j++){v=valFn(rr[j].t);if(v)return v;}
      var b=below(l);if(b){v=valFn(b.t);if(v)return v;}
    }
    return '';
  }
  function nrFn(s){var m=String(s).replace(/^[\s:.#-]+/,'').match(/^([A-Za-z]{0,6}[-\/_. ]?\d[\w\-\/.]*)/);return m&&m[1].length<=24?m[1].replace(/[.]$/,''):'';}
  /* Nummer */
  res.nr=val(/(rechnungs?\s*-?\s*(nr|nummer|no)\.?|re\.?\s*-?\s*nr\.?|beleg\s*-?\s*(nr|nummer)\.?|invoice\s*(no|number|#)\.?)\s*[:#]?/i,/kunden|auftrag|bestell|steuer|ust/i,nrFn);
  if(!res.nr){for(var i=0;i<L.length;i++){var mm=L[i].t.match(/^(?:rechnung|invoice)\s*(?:nr\.?|nummer|no\.?)?\s*[:#]?\s*([A-Za-z]{0,6}[-\/_]?\d[\w\-\/.]*)\s*$/i);if(mm){res.nr=mm[1];break;}}}
  /* Datum */
  res.datum=val(/(rechnungs|beleg|ausstellungs)?datum|^date\b|vom\b/i,/leistung|liefer|fällig|zahl|geburt|gültig|bis/i,ocDate);
  if(!res.datum){var top=L.filter(function(l){return l.p===0&&l.y<0.5;});for(var j=0;j<top.length;j++){var d0=ocDate(top[j].t);if(d0){res.datum=d0;break;}}}
  res.leistung=val(/(leistungs|liefer)\s*(datum|zeitraum)|leistung\s*(vom|am)/i,null,ocDate);
  res.knr=val(/kunden\s*-?\s*(nr|nummer)\.?|kd\.?\s*-?\s*nr\.?/i,null,function(s){var m=String(s).replace(/^[\s:.#-]+/,'').match(/^([\w\-\/]*\d[\w\-\/]*)/);return m?m[1]:'';});
  /* Summen (von unten nach oben suchen) */
  function amtLabel(re,notRe){
    for(var i=L.length-1;i>=0;i--){
      var l=L[i];if(!re.test(l.t)||(notRe&&notRe.test(l.t)))continue;
      var row=rowOf(l),ms=[];row.forEach(function(o){if(o.x>=l.x)ms=ms.concat(ocMoneyList(o===l?l.t.replace(re,''):o.t));});
      if(!ms.length){var b=below(l);if(b)ms=ocMoneyList(b.t);}
      if(ms.length)return ms[ms.length-1];
    }
    return null;
  }
  var GL=[/gesamtbetrag|rechnungsbetrag|endbetrag|zahlbetrag|zu zahlen|gesamtsumme|bruttobetrag|summe\s*brutto|brutto\s*gesamt|gutschrift gesamt/i,/^(gesamt|summe|total|betrag)\b/i];
  for(var g=0;g<GL.length&&res.gross==null;g++)res.gross=amtLabel(GL[g],/netto|zwischen|ust|mwst|steuer|übertrag/i);
  res.net=amtLabel(/netto|zwischensumme/i,/brutto/i);
  res.tax=amtLabel(/(ust|mwst|umsatzsteuer|mehrwertsteuer)\b/i,/ust-?id|steuer\s*-?\s*nr|steuernummer|§\s*19|keine|befreit/i);
  var rm=all.match(/(\d{1,2})(?:[.,]0+)?\s*%\s*(ust|mwst|umsatzsteuer|mehrwertsteuer)|(ust|mwst|umsatzsteuer|mehrwertsteuer)\.?\s*(\d{1,2})(?:[.,]0+)?\s*%/i);
  if(rm)res.rate=+(rm[1]||rm[4]);
  if(res.gross==null&&res.net!=null&&res.tax!=null)res.gross=Math.round((res.net+res.tax)*100)/100;
  if(res.gross==null){var mx=null;L.forEach(function(l){ocMoneyList(l.t).forEach(function(v){if(v<1e6&&(mx==null||v>mx))mx=v;});});res.gross=mx;}
  if(res.ku){res.tax=0;res.net=res.gross;}
  if(res.net==null&&res.tax!=null&&res.gross!=null)res.net=Math.round((res.gross-res.tax)*100)/100;
  if(!res.ku&&res.rate==null&&res.net&&res.tax!=null){var rr2=Math.round(res.tax/res.net*100);if([19,7,16,5,0].indexOf(rr2)>=0)res.rate=rr2;}
  if(!res.ku&&res.tax==null&&res.net==null)res.ku=true;
  /* Kunde (Anschriftfeld oben links auf Seite 1) */
  var F=D.firm||{},own=[F.name,F.str,F.inhaber].filter(Boolean).map(function(s){return s.toLowerCase();});
  var area=L.filter(function(l){return l.p===0&&l.y>0.08&&l.y<0.45&&l.x<0.5;}).filter(function(l){
    var t=l.t.toLowerCase();
    if(own.some(function(o){return o.length>3&&t.indexOf(o)>=0;}))return false;
    if(/[·|•]/.test(l.t)&&/\d{5}/.test(l.t))return false;
    if(/:|rechnung|datum|kunden|seite|tel\b|telefon|fax|e-?mail|www\.|http|steuer|ust|iban|bic|angebot|lieferschein/i.test(l.t))return false;
    return true;
  });
  var pi2=-1;for(var a=0;a<area.length;a++){if(/^(d-\s?)?\d{5}\s+[A-Za-zÄÖÜäöü]/i.test(area[a].t)){pi2=a;break;}}
  if(pi2>=0){
    var blk=[area[pi2]];
    for(var b2=pi2-1;b2>=0&&blk.length<5;b2--){var prev=blk[0],c=area[b2];if(prev.y-c.y>Math.max(prev.h,c.h)*2.8)break;blk.unshift(c);}
    var plz=blk.pop().t.replace(/^d-\s?/i,'').match(/^(\d{5})\s+(.+)$/);
    res.k.plz=plz[1];res.k.ort=plz[2];
    if(blk.length&&/\d|postfach/i.test(blk[blk.length-1].t))res.k.str=blk.pop().t;
    blk=blk.map(function(l){return l.t.replace(/^(herrn?|frau|firma|an)\s+/i,'').trim();}).filter(function(t){return t&&!/^(herrn?|frau|firma|an)$/i.test(t);});
    if(blk.length>=2){res.k.firma=blk[0];res.k.name=blk.slice(1).join(' ');}
    else if(blk.length===1){if(/gmbh|\bag\b|\bkg\b|e\.\s?k\.|\bug\b|gbr|ohg|e\.\s?v\.|verein|praxis|bäckerei|autohaus|hotel|restaurant|service|bau\b|verwaltung/i.test(blk[0]))res.k.firma=blk[0];else res.k.name=blk[0];}
  }
  /* Positionen */
  var pos=[],open=false;
  for(var p=0;p<pages.length;p++){
    var PL=L.filter(function(l){return l.p===p;});
    var head=null,ys=0,ye=0.88,cols={};
    for(var h=0;h<PL.length;h++){
      var l=PL[h];if(!/(beschreibung|bezeichnung|leistung|artikel|position|^text|tätigkeit|produkt)/i.test(l.t))continue;
      var rowT=rowOf(l).map(function(o){return o.t;}).join(' ');
      if(/(menge|anzahl|stk|preis|betrag|gesamt|summe)/i.test(rowT)){head=l;break;}
    }
    if(head){ys=head.y+head.h*0.8;rowOf(head).forEach(function(o){
      if(/menge|anzahl|stk|std/i.test(o.t))cols.m=o.x+o.w/2;
      if(/einzel|preis|e-?preis|satz/i.test(o.t)&&!/gesamt/i.test(o.t))cols.p=o.x+o.w/2;
      if(/gesamt|betrag|summe/i.test(o.t))cols.g=o.x+o.w/2;
      if(/einheit/i.test(o.t))cols.e=o.x+o.w/2;
    });open=true;}
    else if(open)ys=0.06;else continue;
    var end=PL.filter(function(l){return l.y>ys&&/(zwischensumme|nettobetrag|netto|gesamtbetrag|rechnungsbetrag|^summe|^gesamt|übertrag|zzgl|umsatzsteuer|mwst|endbetrag|gutschrift gesamt)/i.test(l.t);})[0];
    if(end){ye=end.y-0.002;open=false;}
    var rows=[],seen=[];
    PL.filter(function(l){return l.y>=ys&&l.y<ye;}).forEach(function(l){
      if(seen.indexOf(l)>=0)return;var r=rowOf(l).filter(function(o){return o.y>=ys&&o.y<ye;});r.forEach(function(o){seen.push(o);});rows.push(r);
    });
    rows.forEach(function(r){
      var money=[],desc=[],qty=null,unit='';
      r.forEach(function(o){
        var ms=ocMoneyList(o.t),cx=o.x+o.w/2;
        var qm=o.t.match(/^(-?\d+(?:[.,]\d+)?)\s*([A-Za-zÄÖÜäöüß²³\.]{0,10})$/);
        if(qm&&!/,\d{2}$/.test(o.t)&&(cols.m!=null?Math.abs(cx-cols.m)<0.09:o.x>0.4)){qty=num(qm[1]);unit=qm[2]||unit;return;}
        if(cols.e!=null&&Math.abs(cx-cols.e)<0.06&&!ms.length){unit=o.t;return;}
        if(ms.length&&o.x>0.35){money=money.concat(ms);return;}
        if(/^\d{1,3}\.?$/.test(o.t)&&o.x<0.2)return;
        if(o.x<0.6)desc.push(o.t.replace(/^\d{1,3}\.?\s+(?=\D)/,''));
      });
      if(money.length){
        var tot=money[money.length-1],m=qty!=null&&qty!==0?qty:1,pr=money.length>=2?money[money.length-2]:tot/m;
        if(Math.abs(m*pr-tot)>0.02&&money.length>=2&&Math.abs(pr-tot)<0.005)m=1;
        if(Math.abs(m*pr-tot)>0.02)pr=Math.round(tot/m*10000)/10000;
        pos.push({t:desc.join(' ').trim(),d:'',m:m,e:unit.replace(/\.$/,'.'),p:pr,u:0,tot:tot});
      }else if(desc.length&&pos.length){var lp=pos[pos.length-1];if(!lp.t)lp.t=desc.join(' ');else lp.d=(lp.d?lp.d+' ':'')+desc.join(' ');}
    });
  }
  pos=pos.filter(function(x){return x.t||x.tot;});
  var sum=0;pos.forEach(function(x){sum+=x.tot;});
  var target=res.ku?res.gross:(res.net!=null?res.net:res.gross);
  if(pos.length&&target!=null&&Math.abs(sum-target)<0.03)res.posOk=true;
  else if(pos.length&&target!=null){
    /* Rabatt auf der Rechnung: Positionen minus Rabatt = Netto */
    var disc=amtLabel(/rabatt|nachlass|discount/i,null);
    if(disc!=null&&Math.abs(sum-Math.abs(disc)-target)<0.03){res.posOk=true;res.rabatt=Math.round(Math.abs(disc)/sum*10000)/100;}
  }
  else if(pos.length&&!res.ku&&res.gross!=null&&Math.abs(sum-res.gross)<0.03){res.posOk=true;res.posBrutto=true;}
  var rate=res.ku?0:(res.rate!=null?res.rate:19);
  if(res.posOk){res.pos=pos.map(function(x){return {t:x.t||'Leistung',d:x.d,m:x.m,e:x.e||'',p:res.posBrutto&&rate?Math.round(x.p/(1+rate/100)*100)/100:x.p,u:rate};});}
  else{var first=pos.length&&pos[0].t?pos.map(function(x){return x.t;}).filter(Boolean).join(', ').slice(0,120):'';
    res.pos=[{t:first||'Leistung laut Rechnung'+(res.nr?' '+res.nr:''),d:'',m:1,e:'Pauschal',p:res.ku?(res.gross||0):(res.net!=null?res.net:(res.gross||0)),u:rate}];}
  if(!res.nr)res.miss.push('Rechnungsnummer');
  if(!res.datum)res.miss.push('Datum');
  if(!res.k.name&&!res.k.firma)res.miss.push('Kunde');
  if(res.gross==null)res.miss.push('Betrag');
  if(!res.posOk)res.miss.push('einzelne Positionen (als eine Summe übernommen)');
  return res;
}

/* ===== Ablauf in der App ===== */
function ocrStart(){
  if(!R||!R.ocr){toast('PDF einlesen geht nur in der Android-App.');return;}
  fileMode='ocr';var i=$('#fileIn');i.value='';i.multiple=true;i.accept='application/pdf,image/*';i.click();
}
function ocFindK(k){
  var n=(k.firma||k.name||'').toLowerCase().trim();if(!n)return null;
  for(var i=0;i<D.kunden.length;i++){var c=D.kunden[i];if(kName(c).toLowerCase()===n||(c.name||'').toLowerCase()===n||(c.firma||'').toLowerCase()===n)return c;}
  return null;
}
function readB64(file){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result).split(',')[1]||'');};r.onerror=function(){rej(new Error('Datei nicht lesbar'));};r.readAsDataURL(file);});}
/* f = {name, type, b64} */
async function ocrFile(f,idx,total){
  var isPdf=/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||'');
  var st=$('#ocrS');if(st)st.textContent='Lese '+(total>1?(idx+1)+' von '+total+': ':'')+(f.name||'Datei')+' …';
  var b64=f.b64;
  var r=await R.ocr({data:b64,mime:isPdf?'application/pdf':(f.type||'image/jpeg')});
  var pages=r.pages||[];
  if(!pages.some(function(p){return p.lines&&p.lines.length;}))throw new Error('Kein Text erkannt');
  var res=ocParse(pages);
  var k=ocFindK(res.k);
  if(!k&&(res.k.name||res.k.firma)){k={id:uid(),firma:res.k.firma||'',name:res.k.name||'',str:res.k.str||'',plz:res.k.plz||'',ort:res.k.ort||'',ocr:1};
    if(res.knr)k.nr=res.knr;else{D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;}D.kunden.push(k);}
  var nrDup=res.nr&&D.docs.some(function(x){return x.nr===res.nr&&x.status!=='entwurf';});
  var d={id:uid(),typ:'RE',alt:true,status:'entwurf',nr:res.nr,kundeId:k?k.id:'',datum:res.datum,leistung:res.leistung||res.datum,leistungBis:'',ziel:0,gueltig:0,
    betreff:'',intro:'',outro:'',bezahltAm:'',kuAlt:res.ku,rabatt:res.rabatt||0,pos:res.pos,created:Date.now(),ocr:{miss:res.miss,gross:res.gross,dup:nrDup}};
  try{var nm=safe((res.nr?res.nr+' ':'')+'Original '+(f.name||'').replace(/\.[a-z]+$/i,'')).slice(0,90)+(isPdf?'.pdf':(/png/i.test(f.type)?'.png':'.jpg'));
    var s=await R.saveFile({data:b64,name:nm,mime:isPdf?'application/pdf':(f.type||'image/jpeg'),folder:(res.datum||'').slice(0,4)||'Alt'});
    d.orig={uri:s.uri,path:s.path,name:nm,img:!isPdf};}catch(e){}
  D.docs.unshift(d);store();
  return d;
}
async function ocrMany(list){
  if(!list.length)return;
  if(!R||!R.ocr){toast('PDF einlesen geht nur in der Android-App.');return;}
  openSheet('<h3>Rechnung wird gelesen</h3><div class="srow"><b id="ocrS"><span class="spin"></span></b><small>Die Texterkennung läuft auf dem Handy, nichts wird hochgeladen.</small></div>');
  var made=[],fail=[];
  for(var i=0;i<list.length;i++){
    try{var f=list[i];if(!f.b64&&f.file)f.b64=await readB64(f.file);made.push(await ocrFile(f,i,list.length));}
    catch(x){fail.push((list[i].name||'Datei')+': '+errText(x).slice(0,80));}
  }
  closeSheet();
  if(made.length===1&&!fail.length){go('edit',made[0].id);return;}
  docFilter='entwurf';go('docs');
  openSheet('<h3>'+made.length+' Rechnung'+(made.length===1?'':'en')+' eingelesen</h3>'+
    (made.length?'<div class="srow"><small style="color:var(--fg)">Sie liegen als Entwürfe unter „Entwürfe“. Öffne jede kurz, prüf die Angaben und tippe auf Speichern.</small></div>':'')+
    (fail.length?'<div class="srow"><b>Nicht geklappt</b>'+fail.map(function(x){return '<small>'+esc(x)+'</small>';}).join('')+'</div>':'')+
    '<button class="btn pri wide" data-act="close">OK</button>');
}
$('#fileIn').addEventListener('change',function(e){
  if(fileMode!=='ocr')return;
  var files=Array.prototype.slice.call(e.target.files||[]);e.target.multiple=false;
  ocrMany(files.map(function(f){return {name:f.name,type:f.type,file:f};}));
});
/* Geteilt aus Gmail, WhatsApp, Dateien … */
async function takeShared(){
  if(!R||!R.getShared)return;
  try{var r=await R.getShared(),fs=(r&&r.files)||[];
    if(r&&r.dealz&&window.dealzImport)dealzImport(r.dealz);
    var back=fs.filter(function(f){return f.ret;});fs=fs.filter(function(f){return !f.ret;});
    if(back.length&&window.foxPdfBack)back.forEach(function(f){foxPdfBack(f);});
    if(fs.length)ocrMany(fs.map(function(f){return {name:f.name,type:f.type,b64:f.data};}));}catch(e){}
}
if(R&&R.addListener){try{R.addListener('shared',function(){takeShared();});}catch(e){}}
setTimeout(takeShared,1000);
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  if(b.dataset.act==='ocr-start')ocrStart();
});

/* Verkauf aus Fox Dealz → Rechnungsentwurf */
window.dealzImport=function(raw){
  try{
    var x=JSON.parse(raw)||{};
    var name=String((x.kunde&&x.kunde.name)||'').trim(),kid='';
    if(name){
      var low=name.toLowerCase();
      var k=D.kunden.filter(function(k){return String(k.name||'').toLowerCase()===low||String(k.firma||'').toLowerCase()===low;})[0];
      if(!k){k={id:uid(),name:name,firma:''};D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;D.kunden.push(k);}
      kid=k.id;
    }
    newDoc('RE',kid);
    var d=D.docs[0];
    var ust=+D.set.ust||0,ku=!!D.set.ku;
    d.pos=(x.pos||[]).map(function(p){var br=+p.p||0;return {t:String(p.t||''),d:String(p.d||''),m:+p.m||1,e:'Stück',p:ku?br:Math.round(br/(1+ust/100)*100)/100,u:ust};});
    if(!d.pos.length)d.pos=[{t:'',d:'',m:1,e:'Stück',p:0,u:ust}];
    if(x.betreff)d.betreff=String(x.betreff);
    if(x.datum){d.leistung=String(x.datum);}
    store();render();
    toast('🦊 Rechnungsentwurf aus Fox Dealz angelegt'+(name?'':' – bitte Kunde wählen'));
  }catch(e){toast('Fox Dealz: Daten konnten nicht gelesen werden');}
};
