'use strict';
/* ================= E-Mails direkt aus der App senden (SMTP) =================
   Einstellungen in D.set.smtp (ohne Passwort). Das App-Passwort liegt verschlüsselt nur auf dem Gerät. */
var MAILP={
  gmail:{n:'Gmail',host:'smtp.gmail.com',port:465,secure:'ssl',hint:'Google-Konto › Sicherheit › Bestätigung in zwei Schritten einschalten › dann „App-Passwörter“ › Name „Fox Rechnung“ › das 16-stellige Passwort hier eintragen.',url:'https://myaccount.google.com/apppasswords'},
  gmx:{n:'GMX',host:'mail.gmx.net',port:465,secure:'ssl',hint:'Im GMX-Postfach › Einstellungen › POP3/IMAP Abruf › „Senden und Empfang per externem Programm“ erlauben. Mit Zwei-Faktor-Schutz ein Anwendungspasswort anlegen, sonst dein normales Passwort.',url:'https://www.gmx.net'},
  webde:{n:'WEB.DE',host:'smtp.web.de',port:587,secure:'starttls',hint:'Im WEB.DE-Postfach › Einstellungen › POP3/IMAP › „Senden und Empfang per externem Programm“ erlauben. Mit Zwei-Faktor-Schutz ein Anwendungspasswort anlegen.',url:'https://web.de'},
  tonline:{n:'T-Online',host:'securesmtp.t-online.de',port:465,secure:'ssl',hint:'Im E-Mail Center › Einstellungen › Passwörter › „E-Mail-Passwort“ für externe Programme anlegen.',url:'https://email.t-online.de'},
  icloud:{n:'iCloud',host:'smtp.mail.me.com',port:587,secure:'starttls',hint:'account.apple.com › Anmeldung und Sicherheit › App-spezifische Passwörter › neues Passwort „Fox Rechnung“.',url:'https://account.apple.com'},
  ionos:{n:'IONOS / 1&1',host:'smtp.ionos.de',port:465,secure:'ssl',hint:'E-Mail-Adresse und das Passwort des Postfachs eintragen.'},
  strato:{n:'STRATO',host:'smtp.strato.de',port:465,secure:'ssl',hint:'E-Mail-Adresse und das Passwort des Postfachs eintragen.'},
  outlook:{n:'Outlook / Hotmail',host:'smtp-mail.outlook.com',port:587,secure:'starttls',hint:'Microsoft erlaubt bei privaten Outlook-Konten das Senden aus fremden Apps oft nicht mehr. Wenn es nicht klappt, nimm „Per E-Mail“ über die Mail-App.'},
  andere:{n:'Anderer',host:'',port:465,secure:'ssl',hint:'Server-Daten findest du in der Hilfe deines Anbieters (Stichwort „SMTP“).'}
};
var mailHas=false;
function smtp(){return D.set.smtp||null;}
function mailReady(){var s=smtp();return !!(R&&R.sendMail&&s&&s.user&&s.host&&mailHas);}
async function mailCheck(){try{if(R&&R.mailHasPass){var r=await R.mailHasPass();mailHas=!!(r&&r.has);}}catch(e){}}
function mailSheet(){
  if(!R||!R.sendMail){toast('Direkt senden geht in der Android- und der Windows-App.');return;}
  var s=Object.assign({prov:'gmail',user:D.firm.email||'',fromName:D.firm.name||'',kopie:true,nachFertig:true,autoRem:false,autoRemTage:7},smtp()||{});
  var P=MAILP[s.prov]||MAILP.andere;
  var h='<h3>E-Mail-Versand</h3><div class="srow"><b>Dein Anbieter</b><div class="chips">'+Object.keys(MAILP).map(function(k){return '<button class="chip" data-act="mp" data-p="'+k+'" aria-pressed="'+(s.prov===k)+'">'+MAILP[k].n+'</button>';}).join('')+'</div></div>'+
    '<div class="srow"><label class="fl"><span>Deine E-Mail-Adresse</span><input type="email" id="mU" value="'+esc(s.user)+'" autocapitalize="off"></label>'+
    '<label class="fl"><span>Absendername</span><input type="text" id="mN" value="'+esc(s.fromName)+'"></label>'+
    '<label class="fl"><span>App-Passwort'+(mailHas?' (gespeichert – nur ändern, wenn nötig)':'')+'</span><input type="password" id="mP" autocomplete="off" placeholder="'+(mailHas?'••••••••':'')+'"></label>'+
    '<small>'+esc(P.hint)+'</small>'+(P.url?'<button class="btn sm" data-act="m-url" data-u="'+P.url+'" style="align-self:flex-start">Seite öffnen</button>':'')+'</div>';
  if(s.prov==='andere')h+='<div class="srow"><div class="g3"><label class="fl" style="grid-column:span 2"><span>SMTP-Server</span><input type="text" id="mH" value="'+esc(s.host||'')+'" autocapitalize="off"></label><label class="fl"><span>Port</span><input type="number" id="mPo" value="'+(s.port||465)+'"></label></div>'+
    '<label class="fl"><span>Verschlüsselung</span><select id="mS"><option value="ssl"'+(s.secure!=='starttls'?' selected':'')+'>SSL/TLS (meist Port 465)</option><option value="starttls"'+(s.secure==='starttls'?' selected':'')+'>STARTTLS (meist Port 587)</option></select></label></div>';
  h+='<label class="srow line" style="gap:10px"><div style="flex:1"><b>Kopie an mich</b><br><small>Jede Mail auch an deine Adresse (als BCC)</small></div><input type="checkbox" class="sw" id="mK"'+(s.kopie?' checked':'')+'></label>'+
    '<label class="srow line" style="gap:10px"><div style="flex:1"><b>Nach dem Fertigstellen fragen</b><br><small>„Jetzt an den Kunden senden?“</small></div><input type="checkbox" class="sw" id="mF"'+(s.nachFertig?' checked':'')+'></label>'+
    '<label class="srow line" style="gap:10px"><div style="flex:1"><b>Zahlungserinnerung automatisch</b><br><small>Freundliche Erinnerung, wenn eine Rechnung so viele Tage überfällig ist (einmal pro Rechnung, nur wenn die App geöffnet wird). Mahnungen schickst du immer selbst.</small></div><input type="checkbox" class="sw" id="mA"'+(s.autoRem?' checked':'')+'></label>'+
    '<label class="fl"><span>Tage nach Fälligkeit</span><input type="number" inputmode="numeric" min="1" id="mT" value="'+(s.autoRemTage||7)+'"></label>'+
    '<div class="g2"><button class="btn pri" data-act="m-save">'+ic('check')+'Speichern</button><button class="btn" data-act="m-test">'+ic('mail')+'Testmail</button></div>'+
    (smtp()?'<button class="lnk" data-act="m-off">Direkt-Versand ausschalten</button>':'');
  openSheet(h);window._mp=s.prov;
}
async function mailSave(test){
  var prov=window._mp||'gmail',P=MAILP[prov],s={prov:prov,user:$('#mU').value.trim(),fromName:$('#mN').value.trim(),kopie:$('#mK').checked,nachFertig:$('#mF').checked,autoRem:$('#mA').checked,autoRemTage:Math.max(1,parseInt($('#mT').value,10)||7)};
  if(prov==='andere'){s.host=$('#mH').value.trim();s.port=+$('#mPo').value||465;s.secure=$('#mS').value;}else{s.host=P.host;s.port=P.port;s.secure=P.secure;}
  if(!/@/.test(s.user)){toast('Bitte deine E-Mail-Adresse eintragen.');return false;}
  if(!s.host){toast('Bitte den SMTP-Server eintragen.');return false;}
  var pw=$('#mP').value;
  try{if(pw)await R.mailSetPass({pass:pw});}catch(e){toast(errText(e));return false;}
  D.set.smtp=s;store();await mailCheck();
  if(!mailHas){toast('Bitte noch das App-Passwort eintragen.');return false;}
  if(!test){closeSheet();toast('Gespeichert. „Per E-Mail“ sendet jetzt direkt.');}
  return true;
}
async function mailTest(){
  if(!(await mailSave(true)))return;
  var s=smtp();toast('Testmail wird gesendet …',8000);
  try{await R.sendMail(Object.assign({},mailCfg(),{to:s.user,bcc:'',subject:'Testmail von Fox Rechnung',text:'Hallo,\n\ndas Senden aus Fox Rechnung funktioniert. 🦊\n\nViele Grüße',attachments:[]}));
    toast('Testmail an '+s.user+' gesendet – schau in dein Postfach.',6000);}
  catch(e){toast('Senden fehlgeschlagen: '+errText(e).slice(0,180),9000);}
}
function mailCfg(){var s=smtp();return {host:s.host,port:s.port,secure:s.secure,user:s.user,from:s.user,fromName:s.fromName||D.firm.name||'',bcc:s.kopie?s.user:''};}

/* ---------- Senden-Fenster ---------- */
var MC=null;
function composeSheet(o){
  MC=o;o.attachments=o.attachments||[];o.bilder=o.bilder||[];
  var fs=(o.doc&&o.doc.fotos)||[];if(o.fotosMit==null)o.fotosMit=fs.length>0;
  openSheet('<h3>'+esc(o.title||'E-Mail senden')+'</h3><div class="srow">'+
    '<label class="fl"><span>An</span><input type="email" id="mcTo" value="'+esc(o.to||'')+'" autocapitalize="off" placeholder="kunde@beispiel.de"></label>'+
    '<label class="fl"><span>Betreff</span><input type="text" id="mcSu" value="'+esc(o.subject||'')+'"></label>'+
    '<label class="fl"><span>Nachricht</span><textarea id="mcTx" style="min-height:140px">'+esc(o.text||'')+'</textarea></label>'+
    '<div id="mcAtt"></div></div>'+
    '<button class="btn pri wide" data-act="mc-send">'+ic('mail')+'Jetzt senden</button><button class="lnk" style="color:var(--muted)" data-act="mc-app">Doch lieber mit der Mail-App</button>');
  mcAtt();
}
function mcAtt(){
  var o=MC,el=$('#mcAtt');if(!o||!el)return;
  var fs=(o.doc&&o.doc.fotos)||[],h='';
  o.attachments.forEach(function(a){h+='<small>📎 '+esc(a.name)+' ('+mb(Math.round(a.data.length*0.75))+')</small>';});
  if(fs.length)h+='<label class="srow line" style="gap:10px;padding:6px 0;border:0"><span style="flex:1">📷 '+fs.length+' Foto'+(fs.length===1?'':'s')+' vom Beleg anhängen</span><input type="checkbox" class="sw" id="mcFo"'+(o.fotosMit?' checked':'')+'></label>';
  o.bilder.forEach(function(a,i){h+='<div class="row" style="gap:8px;align-items:center;margin-top:6px"><img src="data:'+a.mime+';base64,'+a.data+'" style="width:44px;height:44px;object-fit:cover;border-radius:8px" alt=""><small style="flex:1">'+esc(a.name)+' ('+mb(Math.round(a.data.length*0.75))+')</small><button class="btn sm" data-act="mc-bdel" data-i="'+i+'">'+ic('x')+'</button></div>';});
  h+='<div class="g2" style="margin-top:8px"><button class="btn sm" data-act="mc-bild" data-cam="1">'+ic('plus')+'Foto machen</button><button class="btn sm" data-act="mc-bild">Bild anhängen</button></div>';
  el.innerHTML=h;
}
async function mcFotos(){
  /* Fotos vom Beleg: Original aus dem Speicher, sonst die Vorschau */
  var o=MC,fs=(o.doc&&o.doc.fotos)||[],out=[];
  for(var i=0;i<fs.length;i++){
    var f=fs[i],b='';
    try{if(R&&R.readUri&&f.uri)b=(await R.readUri({uri:f.uri})).data||'';}catch(e){}
    if(b&&b.length>8e6)b='';
    if(!b)b=String(f.img||'').replace(/^data:[^,]*,/,'');
    if(b)out.push({name:safe((o.doc.nr||'Beleg')+' Foto '+(i+1)+(f.text?' '+f.text:'')).slice(0,70)+'.jpg',mime:'image/jpeg',data:b});
  }
  return out;
}
function mcPick(cam){fileMode='mcbild';var i=$('#fileIn');i.value='';i.multiple=!cam;i.accept='image/*';if(cam)i.setAttribute('capture','environment');else i.removeAttribute('capture');i.click();}
$('#fileIn').addEventListener('change',async function(e){
  if(fileMode!=='mcbild'||!MC)return;
  var files=Array.prototype.slice.call(e.target.files||[]);e.target.removeAttribute('capture');e.target.multiple=false;
  for(var i=0;i<files.length;i++){
    try{var u=await shrink(files[i],1800,0.82);MC.bilder.push({name:safe(String(files[i].name||'Bild').replace(/\.[^.]+$/,'')||'Bild').slice(0,60)+'.jpg',mime:'image/jpeg',data:u.replace(/^data:[^,]*,/,'')});}
    catch(x){toast(errText(x));}
  }
  mcAtt();
});
async function composeSend(){
  var o=MC;if(!o)return;
  var to=$('#mcTo').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to.split(/[,;]/)[0].trim())){toast('Bitte eine gültige E-Mail-Adresse eintragen.');return;}
  var btn=$('[data-act=mc-send]');btn.disabled=true;btn.innerHTML='<span class="spin"></span> Wird gesendet …';
  try{
    var att=o.attachments.slice();
    if(o.fotosMit&&$('#mcFo'))att=att.concat(await mcFotos());
    att=att.concat(o.bilder);
    var size=att.reduce(function(s,a){return s+a.data.length*0.75;},0);
    if(size>24e6)throw new Error('Die Anhänge sind zusammen '+mb(Math.round(size))+' groß – mehr als die meisten Postfächer annehmen (ca. 25 MB). Bitte weniger Bilder anhängen.');
    await R.sendMail(Object.assign({},mailCfg(),{to:to,subject:$('#mcSu').value,text:$('#mcTx').value,attachments:att}));
    closeSheet();toast('✓ E-Mail an '+to+' gesendet'+(att.length>1?' ('+att.length+' Anhänge)':'')+'.',5000);
    if(o.onSent)o.onSent(to);
  }catch(e){btn.disabled=false;btn.innerHTML=ic('mail')+'Nochmal versuchen';toast('Senden fehlgeschlagen: '+errText(e).slice(0,220),9000);}
}
document.addEventListener('change',function(e){if(e.target.id==='mcFo'&&MC)MC.fotosMit=e.target.checked;});
function logMail(d,to,art){d.mails=d.mails||[];d.mails.push({datum:today(),zeit:new Date().toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}),an:to,art:art});store();if(view==='show')render();}

/* „Per E-Mail“ → direkt senden */
(function(){
  var orig=window.sharePdf;
  window.sharePdf=sharePdf=async function(d,email,mode){
    if(!email||!mailReady())return orig(d,email,mode);
    var k=kOf(d)||{},F=d.f||D.firm;
    if(!mode&&k.erech&&(d.typ==='RE'||d.typ==='ST')&&d.status!=='entwurf'&&typeof erChecks==='function'&&!erChecks(d).length)return erSend(d,'mail');
    var P=makePdf(d,mode),name=fileName(d,MF[mode]||'');
    composeSheet({title:(MT[mode]||docName(d))+' senden',to:k.email||'',subject:(MT[mode]?MT[mode]+' zur Rechnung ':docName(d)+' ')+(d.nr||'')+(F.name?' – '+F.name:''),text:mailText(d,mode),
      attachments:[{name:name,mime:'application/pdf',data:pdfB64(P)}],doc:mode?null:d,onSent:function(to){logMail(d,to,MT[mode]||docName(d));},fallback:function(){orig(d,email,mode);}});
  };
})();
(function(){
  if(typeof erSend!=='function')return;var orig=erSend;
  window.erSend=erSend=async function(d,how){
    if(how!=='mail'||!mailReady())return orig(d,how);
    try{toast('E-Rechnung wird erstellt …',2000);var b=await hybridPdfB64(d),k=kOf(d)||{},F=d.f||D.firm;
      composeSheet({title:'E-Rechnung senden',to:k.email||'',subject:docName(d)+' '+d.nr+(F.name?' – '+F.name:''),text:mailText(d),attachments:[{name:fileName(d,''),mime:'application/pdf',data:b}],doc:d,
        onSent:function(to){logMail(d,to,'E-Rechnung');},fallback:function(){orig(d,how);}});
    }catch(e){toast(errText(e));}
  };
})();
/* Nach dem Fertigstellen anbieten */
(function(){
  var orig=window.finishDoc;
  window.finishDoc=finishDoc=async function(){
    var id=cur;await orig();var d=getDoc(id);
    if(!d||d.status==='entwurf'||d.alt||!mailReady()||!(smtp().nachFertig))return;
    var k=kOf(d)||{};
    setTimeout(function(){if($('#sheet').classList.contains('open'))return;
      openSheet('<h3>'+esc(docName(d)+' '+d.nr)+' jetzt senden?</h3><div class="srow"><b>An '+esc(k.email||'(keine Adresse gespeichert)')+'</b><small>'+esc(kName(k))+' · '+eur(calc(d).pay)+'</small></div>'+
        '<button class="btn pri wide" data-act="mail-now">'+ic('mail')+'Ja, senden</button><button class="btn wide" data-act="close">Später</button>');},700);
  };
})();
/* Automatische Zahlungserinnerung (einmal pro Rechnung, nur freundliche Erinnerung) */
var remBusy=false;
async function autoRemind(){
  var s=smtp();if(remBusy||!s||!s.autoRem||!mailReady())return;remBusy=true;try{await autoRemind2(s);}finally{remBusy=false;}
}
async function autoRemind2(s){
  var t=today(),list=D.docs.filter(function(d){var k=kOf(d)||{};return d.typ==='RE'&&d.status==='offen'&&!d.alt&&k.email&&addDays(due(d),s.autoRemTage||7)<=t&&!(d.mahn||[]).length&&!d.autoRemFail;});
  var n=0;
  for(var i=0;i<list.length&&i<10;i++){
    var d=list[i],k=kOf(d),F=d.f||D.firm;
    try{await R.sendMail(Object.assign({},mailCfg(),{to:k.email,subject:'Zahlungserinnerung zur Rechnung '+d.nr+(F.name?' – '+F.name:''),text:mailText(d,'erinnerung'),
        attachments:[{name:fileName(d,'Erinnerung'),mime:'application/pdf',data:pdfB64(makePdf(d,'erinnerung'))}]}));
      markMahn(d,'erinnerung');logMail(d,k.email,'Zahlungserinnerung (automatisch)');n++;}
    catch(e){d.autoRemFail=today();store();}
  }
  if(n)toast(n+' Zahlungserinnerung'+(n===1?'':'en')+' automatisch verschickt.',6000);
}
/* Steuerberater: Paket per Mail */
(function(){var orig=window.zipSheet;if(!orig)return;window.zipSheet=zipSheet=function(){orig();if(!mailReady())return;var b=$('[data-act=zip-save]');if(b)b.parentNode.insertAdjacentHTML('afterend','<label class="fl" style="margin-top:8px"><span>E-Mail deines Steuerberaters</span><input type="email" id="stbM" value="'+esc(D.set.stbMail||'')+'" autocapitalize="off"></label><button class="btn wide" data-act="zip-mail">'+ic('mail')+'Direkt an Steuerberater senden</button>');};})();
async function zipMail(){
  var to=$('#stbM').value.trim();if(!/@/.test(to)){toast('Bitte die E-Mail-Adresse eintragen.');return;}
  D.set.stbMail=to;D.set.datevB=$('#dvB').value.trim();D.set.datevM=$('#dvM').value.trim();store();
  var y=$('#zY').value,st=$('#zSt');st.innerHTML='<span class="spin"></span>';
  try{var r=await buildZip(y,st);if(r.b64.length*0.75>20*1048576){st.textContent='';toast('Das Paket ist zu groß für eine E-Mail ('+mb(Math.round(r.b64.length*0.75))+'). Bitte „Speichern“ und per Google Drive teilen.',9000);return;}
    st.textContent='';var nm='Fox Rechnung '+y+' Steuerberater.zip';
    composeSheet({title:'Paket an Steuerberater',to:to,subject:'Unterlagen '+y+(D.firm.name?' – '+D.firm.name:''),text:'Hallo,\n\nanbei meine Unterlagen für '+y+' (Rechnungen, Belege, EÜR und DATEV-Datei).\n\nViele Grüße\n'+(D.firm.inhaber||D.firm.name||''),attachments:[{name:nm,mime:'application/zip',data:r.b64}]});
  }catch(e){st.textContent='';toast(errText(e));}
}
(function(){var _sh=window.extraShow;window.extraShow=function(d){var h=_sh?_sh(d):'';if(d.mails&&d.mails.length)h='<div class="box"><p class="lbl" style="margin:0">Gesendete E-Mails</p>'+d.mails.slice().reverse().map(function(m){return '<div class="kpi"><span>'+esc(m.art)+'<br><small class="hint">an '+esc(m.an)+'</small></span><small class="hint">'+dDE(m.datum)+' '+esc(m.zeit||'')+'</small></div>';}).join('')+'</div>'+h;return h;};})();
(function(){var _es=window.extraSettings;window.extraSettings=function(){var s=smtp();return sRow('mail-set','E-Mail-Versand',s&&mailHas?'Direkt über '+(MAILP[s.prov]||{}).n+' ('+s.user+')':'Aus – „Per E-Mail“ öffnet die Mail-App')+(_es?_es():'');};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var d=cur?getDoc(cur):null;
  switch(b.dataset.act){
    case 'mail-set':mailSheet();break;
    case 'mp':{var keep={u:$('#mU').value,n:$('#mN').value};D.set.smtp=Object.assign({},smtp()||{},{prov:b.dataset.p});window._mp=b.dataset.p;mailSheet();$('#mU').value=keep.u;$('#mN').value=keep.n;break;}
    case 'm-url':if(window.FoxDesk)FoxDesk.openExternal(b.dataset.u);else window.open(b.dataset.u,'_blank');break;
    case 'm-save':mailSave(false);break;
    case 'm-test':mailTest();break;
    case 'm-off':delete D.set.smtp;store();closeSheet();toast('Direkt-Versand ist aus.');break;
    case 'mc-send':composeSend();break;
    case 'mc-bild':mcPick(!!b.dataset.cam);break;
    case 'mc-bdel':if(MC){MC.bilder.splice(+b.dataset.i,1);mcAtt();}break;
    case 'mc-app':if(MC&&MC.fallback){closeSheet();MC.fallback();}else if(MC&&R&&R.share&&MC.attachments&&MC.attachments[0]){var a=MC.attachments[0];closeSheet();R.share({data:a.data,name:a.name,mime:a.mime,subject:$('#mcSu')?$('#mcSu').value:'',text:'',email:'',title:'Senden mit'});}break;
    case 'mail-now':if(d){closeSheet();sharePdf(d,true);}break;
    case 'zip-mail':zipMail();break;
  }
});
mailCheck().then(function(){setTimeout(autoRemind,5000);});
(function(){var _r=window.foxResume;window.foxResume=function(){if(_r)_r();setTimeout(autoRemind,3000);};})();
