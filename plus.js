'use strict';
/* ================= Kontakte übernehmen, Fotos zum Auftrag, Textbausteine ================= */
D.bausteine=D.bausteine||[
  {id:'b1',titel:'Zahlung bar erhalten',text:'Betrag dankend in bar erhalten.'},
  {id:'b2',titel:'Material gestellt',text:'Das Material wurde vom Auftraggeber gestellt.'},
  {id:'b3',titel:'Gewährleistung',text:'Die Gewährleistung richtet sich nach den gesetzlichen Bestimmungen.'},
  {id:'b4',titel:'Anfahrt inklusive',text:'Die Anfahrt ist im Preis enthalten.'},
  {id:'b5',titel:'Angebot freibleibend',text:'Das Angebot ist freibleibend. Mehraufwand wird nach Absprache gesondert berechnet.'}];
if(window.SYNC_COLS&&SYNC_COLS.indexOf('bausteine')<0)SYNC_COLS.push('bausteine');

/* ---------- Kontakte ---------- */
function contactToK(c){
  var k={id:uid(),firma:c.firma||'',name:c.name||'',str:c.str||'',plz:c.plz||'',ort:c.ort||'',land:c.land&&!/^(deutschland|germany|de)$/i.test(c.land)?c.land:'',email:c.email||'',tel:c.tel||''};
  if(!k.name&&!k.firma)return null;
  D.seq.K=(D.seq.K||1000)+1;k.nr='K-'+D.seq.K;return k;
}
function sameK(k){var n=kName(k).toLowerCase();return D.kunden.some(function(x){return kName(x).toLowerCase()===n||(k.email&&x.email===k.email);});}
async function pickContact(){
  if(!R||!R.pickContact){vcfPick();return;}
  try{var c=await R.pickContact();if(!c||(!c.name&&!c.firma))return;
    var k=contactToK(c);if(!k)return;
    if(sameK(k)){toast(kName(k)+' gibt es schon.');return;}
    D.kunden.push(k);store();closeSheet();render();kundeSheet(k.id,kAfter);toast('Aus dem Telefonbuch übernommen – kurz prüfen.');
  }catch(e){toast(errText(e).slice(0,160),6000);}
}
function vcfPick(){fileMode='vcf';var i=$('#fileIn');i.value='';i.multiple=false;i.removeAttribute('capture');i.accept='.vcf,text/vcard,text/x-vcard,*/*';i.click();}
function parseVcf(txt){
  var out=[];txt=String(txt).replace(/\r\n[ \t]/g,'').replace(/\n[ \t]/g,'');
  txt.split(/BEGIN:VCARD/i).slice(1).forEach(function(card){
    var c={};
    card.split(/\r?\n/).forEach(function(line){
      var i=line.indexOf(':');if(i<0)return;var key=line.slice(0,i).toUpperCase(),val=line.slice(i+1).trim();
      if(/QUOTED-PRINTABLE/.test(key)){try{val=decodeURIComponent(val.replace(/=([0-9A-F]{2})/gi,'%$1'));}catch(e){}}
      var base=key.split(';')[0].replace(/^ITEM\d+\./,'');
      if(base==='FN'&&!c.name)c.name=val;
      else if(base==='N'&&!c.name){var p=val.split(';');c.name=[p[1],p[0]].filter(Boolean).join(' ');}
      else if(base==='ORG')c.firma=val.split(';')[0];
      else if(base==='EMAIL'&&!c.email)c.email=val;
      else if(base==='TEL'&&!c.tel)c.tel=val;
      else if(base==='ADR'&&!c.str){var a=val.split(';');c.str=a[2]||'';c.ort=a[3]||'';c.plz=a[5]||'';c.land=a[6]||'';}
    });
    if(c.firma&&c.name===c.firma)c.name='';
    out.push(c);
  });
  return out;
}
$('#fileIn').addEventListener('change',function(e){
  if(fileMode!=='vcf')return;var f=e.target.files&&e.target.files[0];if(!f)return;
  var rd=new FileReader();rd.onload=function(){
    var list=parseVcf(rd.result),n=0,dup=0;
    list.forEach(function(c){var k=contactToK(c);if(!k)return;if(sameK(k)){dup++;return;}D.kunden.push(k);n++;});
    store();closeSheet();render();toast(n+' Kunde'+(n===1?'':'n')+' übernommen'+(dup?', '+dup+' gab es schon':'')+'.',5000);
  };rd.readAsText(f);
});

/* ---------- Fotos zum Auftrag ---------- */
function shrink(file,max,q){return new Promise(function(res,rej){var rd=new FileReader();rd.onload=function(){var im=new Image();im.onload=function(){var s=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',q));};im.onerror=function(){rej(new Error('Bild nicht lesbar'));};im.src=rd.result;};rd.readAsDataURL(file);});}
function fotoPick(cam){fileMode='foto';var i=$('#fileIn');i.value='';i.multiple=!cam;i.accept='image/*';if(cam)i.setAttribute('capture','environment');else i.removeAttribute('capture');i.click();}
$('#fileIn').addEventListener('change',async function(e){
  if(fileMode!=='foto')return;var d=cur?getDoc(cur):null;var files=Array.prototype.slice.call(e.target.files||[]);e.target.removeAttribute('capture');e.target.multiple=false;
  if(!d||!files.length)return;d.fotos=d.fotos||[];
  for(var i=0;i<files.length;i++){
    if(d.fotos.length>=8){toast('Höchstens 8 Fotos pro Beleg.');break;}
    try{
      var small=await shrink(files[i],700,0.72);
      var f={id:uid(),img:small,datum:today(),text:''};
      if(R){var full=await readB64(files[i]);var s=await R.saveFile({data:full,name:safe((d.nr||'Entwurf')+' Foto '+(d.fotos.length+1))+'.jpg',mime:files[i].type||'image/jpeg',folder:'Fotos '+(yearOf(d)||today().slice(0,4))});f.uri=s.uri;f.path=s.path;}
      d.fotos.push(f);
    }catch(x){toast(errText(x));}
  }
  if(!store()){d.fotos.pop();store();}
  render();toast('Foto gespeichert.');
});
function fotoBox(d){
  var fs=d.fotos||[];
  var h='<div class="box"><div class="kpi"><p class="lbl" style="margin:0">Fotos'+(fs.length?' ('+fs.length+')':'')+'</p>'+(fs.length?'<label class="row" style="gap:6px"><small class="hint">im PDF</small><input type="checkbox" class="sw" data-act="foto-pdf"'+(d.fotosPdf?' checked':'')+'></label>':'')+'</div>';
  if(fs.length)h+='<div class="fotos">'+fs.map(function(f){return '<button data-act="foto-view" data-id="'+f.id+'"><img src="'+f.img+'" alt="Foto"></button>';}).join('')+'</div>';
  h+='<div class="g2"><button class="btn sm" data-act="foto-cam">'+ic('plus')+'Foto machen</button><button class="btn sm" data-act="foto-gal">Aus Galerie</button></div></div>';
  return h;
}
function fotoView(d,id){
  var f=(d.fotos||[]).filter(function(x){return x.id===id;})[0];if(!f)return;
  openSheet('<img src="'+f.img+'" style="width:100%;border-radius:14px" alt="Foto"><label class="fl"><span>Beschreibung (steht im PDF darunter)</span><input type="text" id="foT" value="'+esc(f.text||'')+'" placeholder="z. B. vorher / nachher"></label>'+
    '<button class="btn pri wide" data-act="foto-save" data-id="'+id+'">'+ic('check')+'Speichern</button><button class="lnk" data-act="foto-del" data-id="'+id+'">Foto entfernen</button>');
}
/* Fotoseite im PDF: wird nach dem Erstellen angehängt */
(function(){
  var orig=window.makePdf;
  window.makePdf=makePdf=function(d,mode){
    var P=orig(d,mode);
    if(mode||!d.fotosPdf||!(d.fotos||[]).length)return P;
    var EN=(kOf(d)||{}).sprache==='en',fs=d.fotos,L=25,y=0;
    fs.forEach(function(f,i){
      if(i%2===0){P.addPage();y=25;P.setFont('helvetica','bold');P.setFontSize(14);P.setTextColor(23,19,15);P.text((EN?'Photo documentation ':'Fotodokumentation ')+(d.nr||''),L,y);y+=8;}
      try{var ip=P.getImageProperties(f.img),w=160,h=ip.height*w/ip.width;if(h>105){h=105;w=ip.width*h/ip.height;}P.addImage(f.img,'JPEG',L,y,w,h);y+=h+5;
        P.setFont('helvetica','normal');P.setFontSize(9.5);P.setTextColor(110,104,96);P.text((f.text?f.text+' · ':'')+dDE(f.datum),L,y);y+=10;}catch(e){}
    });
    return P;
  };
})();

/* ---------- Textbausteine ---------- */
var bsTarget=null;
function bsPick(target){
  bsTarget=target;
  openSheet('<h3>Textbaustein einfügen</h3><div class="list">'+D.bausteine.map(function(b){return '<button class="drow" data-act="bs-ins" data-id="'+b.id+'"><div class="tx"><b>'+esc(b.titel)+'</b><small>'+esc(b.text)+'</small></div></button>';}).join('')+'</div><button class="btn wide" data-act="bs-manage">Bausteine verwalten</button>');
}
function bsManage(){
  openSheet('<h3>Textbausteine</h3><div class="list">'+D.bausteine.map(function(b){return '<button class="drow" data-act="bs-edit" data-id="'+b.id+'"><div class="tx"><b>'+esc(b.titel)+'</b><small>'+esc(b.text)+'</small></div></button>';}).join('')+'</div><button class="btn pri wide" data-act="bs-edit" data-id="">'+ic('plus')+'Neuer Baustein</button>');
}
function bsEdit(id){
  var b=id?D.bausteine.filter(function(x){return x.id===id;})[0]:{titel:'',text:''};if(!b)return;
  openSheet('<h3>'+(id?'Baustein bearbeiten':'Neuer Baustein')+'</h3><div class="srow"><label class="fl"><span>Kurzer Name</span><input type="text" id="bsT" value="'+esc(b.titel)+'"></label><label class="fl"><span>Text</span><textarea id="bsX">'+esc(b.text)+'</textarea></label></div>'+
    '<button class="btn pri wide" data-act="bs-save" data-id="'+(id||'')+'">'+ic('check')+'Speichern</button>'+(id?'<button class="lnk" data-act="bs-del" data-id="'+id+'">Löschen</button>':''));
}
function bsInsert(id){
  var b=D.bausteine.filter(function(x){return x.id===id;})[0],d=cur?getDoc(cur):null;if(!b||!d||!bsTarget)return;
  if(bsTarget==='intro'||bsTarget==='outro')d[bsTarget]=(d[bsTarget]?d[bsTarget].replace(/\s+$/,'')+'\n':'')+b.text;
  else{var p=d.pos[+bsTarget];if(p)p.d=(p.d?p.d.replace(/\s+$/,'')+' ':'')+b.text;}
  store();closeSheet();renderEdit();toast('Eingefügt.');
}
/* Knöpfe im Editor ergänzen, nachdem er gezeichnet wurde */
(function(){
  var orig=window.renderEdit;
  window.renderEdit=renderEdit=function(){
    orig();var d=cur?getDoc(cur):null;if(!d||d.status!=='entwurf'||d.alt)return;
    ['intro','outro'].forEach(function(f){var ta=$('textarea[data-f='+f+']');if(ta){var b=document.createElement('button');b.className='btn sm';b.dataset.act='bs-pick';b.dataset.t=f;b.innerHTML='Textbaustein';b.style.alignSelf='flex-start';ta.parentNode.parentNode.insertBefore(b,ta.parentNode.nextSibling);}});
    var sum=$('#sum');if(sum)sum.parentNode.insertAdjacentHTML('beforebegin',fotoBox(d));
  };
})();
(function(){var _sh=window.extraShow;window.extraShow=function(d){return (_sh?_sh(d):'')+fotoBox(d);};})();
(function(){var _es=window.extraSettings;window.extraSettings=function(){return sRow('bs-manage','Textbausteine',D.bausteine.length+' Bausteine für Rechnungen und Angebote')+(_es?_es():'');};})();
/* Kunden-Ansicht: Knopf „Aus Telefonbuch“ */
(function(){var orig=window.renderKunden;window.renderKunden=renderKunden=function(){orig();var b=$('[data-act=kunde-new]');if(b)b.insertAdjacentHTML('afterend','<div class="g2"><button class="btn sm" data-act="k-contact">'+ic('users')+'Aus Telefonbuch</button><button class="btn sm" data-act="k-vcf">'+ic('down')+'vCard-Datei</button></div>');};})();
(function(){var orig=window.pickKunde;window.pickKunde=pickKunde=function(){orig();var b=$('[data-act=kunde-new-for]');if(b&&R&&R.pickContact)b.insertAdjacentHTML('afterend','<button class="btn wide" data-act="k-contact-for">'+ic('users')+'Aus Telefonbuch</button>');};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var d=cur?getDoc(cur):null,id=b.dataset.id;
  switch(b.dataset.act){
    case 'k-contact':kAfter=null;pickContact();break;
    case 'k-contact-for':kAfter=cur;(async function(){var n=D.kunden.length;await pickContact();if(D.kunden.length>n&&d){d.kundeId=D.kunden[D.kunden.length-1].id;store();}})();break;
    case 'k-vcf':vcfPick();break;
    case 'foto-cam':fotoPick(true);break;case 'foto-gal':fotoPick(false);break;
    case 'foto-pdf':if(d){d.fotosPdf=b.checked;store();}break;
    case 'foto-view':if(d)fotoView(d,id);break;
    case 'foto-save':if(d){var f=(d.fotos||[]).filter(function(x){return x.id===id;})[0];if(f){f.text=$('#foT').value.trim();store();}closeSheet();render();}break;
    case 'foto-del':if(d){d.fotos=(d.fotos||[]).filter(function(x){return x.id!==id;});store();closeSheet();render();}break;
    case 'bs-pick':bsPick(b.dataset.t);break;
    case 'bs-ins':bsInsert(id);break;
    case 'bs-manage':bsManage();break;
    case 'bs-edit':bsEdit(id);break;
    case 'bs-save':{var x=id?D.bausteine.filter(function(q){return q.id===id;})[0]:{id:uid()};x.titel=$('#bsT').value.trim()||'Baustein';x.text=$('#bsX').value.trim();if(!id)D.bausteine.push(x);store();bsManage();break;}
    case 'bs-del':D.bausteine=D.bausteine.filter(function(q){return q.id!==id;});store();bsManage();break;
  }
});
