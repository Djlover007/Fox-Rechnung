'use strict';
/* ================= Rechnung per Sprache (oder Schnell-Eingabe als Text) =================
   Beispiel: „Rechnung an Hans Maier, 3 Stunden Gartenarbeit zu 35 Euro und Anfahrt pauschal 20 Euro“ */
var ZW={ein:1,eins:1,eine:1,einen:1,einem:1,einer:1,zwei:2,drei:3,vier:4,'fünf':5,fuenf:5,sechs:6,sieben:7,acht:8,neun:9,zehn:10,elf:11,'zwölf':12,zwoelf:12,
  dreizehn:13,vierzehn:14,'fünfzehn':15,sechzehn:16,siebzehn:17,achtzehn:18,neunzehn:19,zwanzig:20,'dreißig':30,dreissig:30,vierzig:40,'fünfzig':50,sechzig:60,siebzig:70,achtzig:80,neunzig:90,hundert:100,
  halbe:0.5,halben:0.5,anderthalb:1.5,eineinhalb:1.5,zweieinhalb:2.5,dreieinhalb:3.5};
var VUNIT=[[/^(stunden?|std\.?|h)$/i,'Std.'],[/^(stück|stueck|stk\.?|teile?)$/i,'Stück'],[/^(km|kilometer)$/i,'km'],[/^(quadratmeter|qm|m²)$/i,'m²'],[/^(meter|m)$/i,'m'],[/^(tage?|tagen)$/i,'Tag'],
  [/^(pauschal|pauschale)$/i,'Pauschal'],[/^(säcke?|saecke?|sack)$/i,'Sack'],[/^(liter|l)$/i,'l'],[/^(kg|kilo|kilogramm)$/i,'kg'],[/^(monate?|monat)$/i,'Monat']];
function vWordsToNum(t){
  return t.replace(/\b([a-zäöüß]+)und(zwanzig|dreißig|dreissig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig)\b/gi,function(m,a,b){var x=ZW[a.toLowerCase()],y=ZW[b.toLowerCase()];return (x&&y)?String(x+y):m;})
    .replace(/\b([a-zäöüß]+)\b/gi,function(m){var v=ZW[m.toLowerCase()];return v!=null&&!/^(ein|eine|einen|einem|einer)$/i.test(m)?String(v).replace('.',','):m;})
    .replace(/\b(ein|eine|einen)\s+(halbe|halben)\b/gi,'0,5').replace(/\b(ein|eine|einen)\s+(stunde|stück|sack|tag|pauschale|meter|liter)\b/gi,'1 $2')
    .replace(/(\d+)\s*euro\s*(\d{1,2})\b(?!\s*(stunden?|stück|km|m|sack|tag))/gi,function(m,a,b){return a+','+pad(+b,2)+' euro';});
}
function vUnit(w){for(var i=0;i<VUNIT.length;i++)if(VUNIT[i][0].test(w))return VUNIT[i][1];return '';}
function vFindK(name){
  var toks=String(name).toLowerCase().split(/[^a-zäöüß0-9]+/).filter(function(t){return t.length>=3&&!/^(herr|herrn|frau|firma|gmbh|und)$/.test(t);});
  if(!toks.length)return null;var best=null,bs=0;
  D.kunden.forEach(function(k){var kt=(kName(k)+' '+(k.name||'')).toLowerCase().split(/[^a-zäöüß0-9]+/).filter(function(x){return x.length>=3;}),sc=0;
    toks.forEach(function(t){kt.forEach(function(x){if(x===t)sc+=3;else if(x.slice(0,4)===t.slice(0,4))sc+=1;});});
    if(sc>bs){bs=sc;best=k;}});
  return bs>=2?best:null;
}
function voiceParse(text){
  var raw=String(text||'').trim(),t=vWordsToNum(raw);
  var r={typ:'RE',kunde:null,kName:'',pos:[],text:raw};
  if(/angebot/i.test(t))r.typ='AN';else if(/auftragsbest/i.test(t))r.typ='AB';else if(/lieferschein/i.test(t))r.typ='LS';else if(/gutschrift/i.test(t))r.typ='GS';
  t=t.replace(/^\s*(neue|eine|neues|ein)?\s*(rechnung|angebot|auftragsbestätigung|lieferschein|gutschrift)\b\s*/i,'');
  var km=t.match(/^\s*(?:an|für|fuer)\s+(?:herrn?\s+|frau\s+|firma\s+|die\s+|den\s+)?([^,\d]+?)(?=\s*,|\s+\d|\s+(?:über|ueber|mit|wegen)\b|$)/i);
  if(km){r.kName=km[1].trim().replace(/\s+(für|fuer)$/i,'');t=t.slice(km[0].length);}
  r.kunde=r.kName?vFindK(r.kName):null;
  t.replace(/^\s*(,|über|ueber|mit|wegen)\s*/i,'').split(/\s*(?:,(?!\d)|;|\bund\b|\bplus\b|\bsowie\b|\bdazu\b)\s*/i).forEach(function(seg){
    seg=seg.trim();if(!seg)return;
    var m=1,e='',p=null,total=false,s2=seg;
    var pm=s2.match(/(?:\b(zu|à|a|je|pro|für|fuer|von|mit|insgesamt|gesamt|zusammen|pauschal)\s+)?(\d+(?:[.,]\d{1,2})?)\s*(?:euro|eur|€)/i);
    if(pm){p=num(pm[2]);total=/^(für|fuer|insgesamt|gesamt|zusammen)$/i.test(pm[1]||'');if(/pauschal/i.test(pm[1]||'')){e='Pauschal';}s2=s2.replace(pm[0],' ');}
    var qm=s2.match(/(\d+(?:[.,]\d+)?)\s*([A-Za-zäöüß²\.]+)?/);
    if(qm){var u=vUnit(qm[2]||'');if(u||!pm||qm.index===0){m=num(qm[1]);if(u){e=u;s2=s2.replace(qm[0],' ');}else s2=s2.replace(qm[1],' ');}}
    if(/\bpauschal/i.test(s2)){e='Pauschal';s2=s2.replace(/\bpauschal[e]?\b/i,' ');}
    s2=(' '+s2+' ').replace(/\s(à|á|a|@)\s/gi,' ');
    var title=s2.replace(/\b(zu|à|je|pro|für|fuer|von|mit|insgesamt|gesamt|zusammen|euro|stunden?|stück|à|á)\b/gi,' ').replace(/\s+/g,' ').trim();
    if(!title&&p==null)return;
    if(p!=null&&total&&m)p=Math.round(p/m*100)/100;
    title=title.charAt(0).toUpperCase()+title.slice(1);
    r.pos.push({t:title||'Leistung',d:'',m:m||1,e:e||(m===1?'Pauschal':'Stück'),p:p||0,u:+D.set.ust});
  });
  return r;
}
var VP=null;
function voiceSheet(text){
  var nat=R&&R.listen;
  openSheet('<h3>'+(nat?'Rechnung per Sprache':'Schnell-Eingabe')+'</h3>'+
    (nat?'<button class="btn pri wide" data-act="v-listen" style="min-height:64px;font-size:18px">🎤 Jetzt sprechen</button>':'')+
    '<label class="fl"><span>'+(nat?'Erkannt (kannst du ändern)':'Schreib einfach, was auf die Rechnung soll')+'</span><textarea id="vT" style="min-height:90px" placeholder="Rechnung an Hans Maier, 3 Stunden Gartenarbeit zu 35 Euro und Anfahrt pauschal 20 Euro">'+esc(text||'')+'</textarea></label>'+
    '<div id="vRes"></div><button class="btn wide" data-act="v-parse">'+ic('check')+'Erkennen</button>'+
    '<p class="hint">Beispiele: „Angebot für Bäckerei Müller, 10 Säcke Rindenmulch je 4,50 Euro“ · „Rechnung an Eva, zweieinhalb Stunden Fensterputzen zu 25 Euro“</p>');
  if(text)voiceShow();
}
function voiceShow(){
  var r=voiceParse($('#vT').value);VP=r;
  if(!r.pos.length&&!r.kName){$('#vRes').innerHTML='<div class="note bad">Ich habe nichts erkannt. Sag z. B.: „Rechnung an Hans Maier, 3 Stunden Gartenarbeit zu 35 Euro“.</div>';return;}
  var tot=0;r.pos.forEach(function(p){tot+=lineC(p);});
  $('#vRes').innerHTML='<div class="srow"><b>'+TYP[r.typ]+' an '+esc(r.kunde?kName(r.kunde):(r.kName||'?'))+'</b>'+(r.kunde?'':r.kName?'<small style="color:var(--accent)">Neuer Kunde wird angelegt</small>':'<small style="color:var(--bad)">Kein Kunde erkannt – wählst du im Entwurf</small>')+
    r.pos.map(function(p){return '<div class="kpi"><span>'+esc(p.t)+'<br><small class="hint">'+nf(p.m)+' '+esc(p.e)+' × '+eur(cents(p.p))+'</small></span><b>'+eur(lineC(p))+'</b></div>';}).join('')+
    '<div class="kpi" style="border-top:1px solid var(--line);padding-top:6px"><b>Summe'+(D.set.ku?'':' netto')+'</b><b>'+eur(tot)+'</b></div></div><button class="btn pri wide" data-act="v-make">'+ic('plus')+'Entwurf anlegen</button>';
}
function voiceMake(){
  var r=VP;if(!r)return;var k=r.kunde;
  if(!k&&r.kName){k={id:uid(),firma:'',name:r.kName.replace(/\b\w/g,function(c){return c.toUpperCase();})};D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;D.kunden.push(k);}
  var typ=r.typ,d={id:uid(),typ:typ,status:'entwurf',kundeId:k?k.id:'',datum:today(),leistung:today(),leistungBis:'',ziel:+D.set.ziel,gueltig:+D.set.gueltig,betreff:'',intro:D.set['intro'+typ]||'',outro:D.set['outro'+typ]||'',
    pos:r.pos.length?r.pos:[{t:'',d:'',m:1,e:'Stück',p:0,u:+D.set.ust}],created:Date.now()};
  if(typeof applyLang==='function')applyLang(d);
  D.docs.unshift(d);store();closeSheet();go('edit',d.id);toast('Entwurf angelegt – kurz prüfen.');
}
async function voiceListen(){
  try{var r=await R.listen({prompt:'Zum Beispiel: Rechnung an Hans Maier, 3 Stunden Gartenarbeit zu 35 Euro'});
    var t=(r&&r.text)||'';if(!t){toast('Nichts verstanden – nochmal versuchen.');return;}
    $('#vT').value=t;voiceShow();
  }catch(e){toast(errText(e).slice(0,160),6000);}
}
(function(){var _eh=window.extraHome;window.extraHome=function(y){return '<button class="btn wide" data-act="voice" style="min-height:52px">'+((R&&R.listen)?'🎤 Rechnung per Sprache':'⚡ Schnell-Eingabe')+'</button>'+(_eh?_eh(y):'');};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'voice':voiceSheet('');if(R&&R.listen)voiceListen();break;
    case 'v-listen':voiceListen();break;
    case 'v-parse':voiceShow();break;
    case 'v-make':voiceMake();break;
  }
});
