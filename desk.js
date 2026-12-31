'use strict';
/* ================= Windows-Version (Electron) =================
   Nur aktiv, wenn die App in Fox Rechnung für Windows läuft (window.FoxDesk aus preload.js).
   Stellt dieselben Funktionen bereit wie das Android-Plugin „Rechnung“: speichern, teilen, öffnen,
   Dateien lesen und PDFs einlesen (bei PDFs mit Text über pdf.js; Fotos nur in der Handy-App). */
(function(){
  if(!window.FoxDesk)return;
  document.documentElement.classList.add('desk');
  function loadPdfJs(){return new Promise(function(res,rej){if(window.pdfjsLib)return res();var s=document.createElement('script');s.src='pdfjs.js';s.onload=function(){window.pdfjsLib.GlobalWorkerOptions.workerSrc='pdfjs.worker.js';res();};s.onerror=function(){rej(new Error('PDF-Leser fehlt'));};document.head.appendChild(s);});}
  function b2u(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}
  async function ocr(o){
    if(!/pdf/i.test(o.mime||''))throw new Error('Fotos kann nur die Handy-App lesen. Am PC bitte PDFs nehmen.');
    await loadPdfJs();
    var pdf=await pdfjsLib.getDocument({data:b2u(o.data)}).promise,pages=[];
    for(var n=1;n<=Math.min(pdf.numPages,4);n++){
      var pg=await pdf.getPage(n),vp=pg.getViewport({scale:1}),tc=await pg.getTextContent(),items=[];
      tc.items.forEach(function(it){
        var s=String(it.str||'');if(!s.trim())return;
        var h=Math.abs(it.transform[3])||Math.abs(it.height)||10,x=it.transform[4],yb=it.transform[5];
        items.push({t:s,x:x,y:vp.height-yb-h*0.85,w:it.width||s.length*h*0.5,h:h});
      });
      /* Textstücke einer Zeile zusammenfügen, wenn sie dicht beieinander stehen (wie bei der Texterkennung) */
      items.sort(function(a,b){return Math.round(a.y)-Math.round(b.y)||a.x-b.x;});
      var lines=[];
      items.forEach(function(it){
        var l=lines[lines.length-1];
        if(l&&Math.abs(l.y-it.y)<Math.max(l.h,it.h)*0.4&&it.x-(l.x+l.w)<Math.max(l.h,it.h)*0.9&&it.x>=l.x){
          l.t+=(it.x-(l.x+l.w)>it.h*0.15&&!/\s$/.test(l.t)?' ':'')+it.t;l.w=it.x+it.w-l.x;l.h=Math.max(l.h,it.h);
        }else lines.push({t:it.t,x:it.x,y:it.y,w:it.w,h:it.h});
      });
      pages.push({w:vp.width,h:vp.height,lines:lines});
    }
    if(!pages.some(function(p){return p.lines.length;}))throw new Error('Im PDF steht kein Text (eingescannt?). Eingescannte Rechnungen bitte mit der Handy-App einlesen.');
    return {pages:pages};
  }
  var F=window.FoxDesk;
  window.DeskPlugins={Rechnung:{
    saveFile:function(o){return F.saveFile(o);},
    share:function(o){return F.share(o);},
    open:function(o){return F.open(o);},
    readUri:function(o){return F.readUri(o);},
    ocr:ocr,
    sendMail:function(o){return F.sendMail(o);},
    mailSetPass:function(o){return F.mailSetPass(o);},
    mailHasPass:function(){return F.mailHasPass();},
    ppSetSecret:function(o){return F.ppSetSecret(o);},
    ppHas:function(){return F.ppHas();},
    ppApi:function(o){return F.ppApi(o);},
    mailFetch:function(o){return F.mailFetch(o);},
    bakPwGet:F.bakPwGet&&function(){return F.bakPwGet();},
    bakPwSet:F.bakPwSet&&function(o){return F.bakPwSet(o);},
    oldBackups:F.oldBackups&&function(o){return F.oldBackups(o);},
    deviceId:F.deviceId&&function(){return F.deviceId();},
    addListener:function(){}
  }};
  /* Update für Windows: neue Version auf GitHub suchen und Download öffnen */
  window.deskUpdate=async function(manual){
    if(typeof REPO==='undefined'||REPO.indexOf('__')===0)return;
    try{
      var r=await fetch('https://api.github.com/repos/'+REPO+'/releases/latest',{headers:{Accept:'application/vnd.github+json'}});
      if(!r.ok)throw new Error('GitHub '+r.status);
      var j=await r.json(),m=String(j.tag_name||'').match(/(\d+)\s*$/),ver=m?+m[1]:0;
      var a=(j.assets||[]).filter(function(x){return /\.exe$/i.test(x.name);})[0];
      if(a&&ver>(+F.build||0)){
        openSheet('<h3>Neue Windows-Version</h3><div class="srow"><b>Version '+ver+'</b><small>Installiert: '+(F.build||'?')+'</small></div><button class="btn pri wide" data-act="desk-dl" data-url="'+esc(a.browser_download_url)+'">Herunterladen</button><button class="btn wide" data-act="close">Später</button><p class="hint">Nach dem Download die neue Datei starten. Deine Daten bleiben erhalten.</p>');
      }else if(manual)toast('Du hast die neueste Version ('+(F.build||'?')+').');
    }catch(e){if(manual)toast('Update-Prüfung fehlgeschlagen: '+String(e.message||e).slice(0,80));}
  };
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-act]');if(!b)return;
    if(b.dataset.act==='desk-dl'){F.openExternal(b.dataset.url);closeSheet();}
    if(b.dataset.act==='desk-upd'){closeSheet();window.deskUpdate(true);}
    if(b.dataset.act==='desk-folder')F.openFolder();
  });
  function onReady(f){if(document.readyState==='complete')setTimeout(f,0);else window.addEventListener('load',f);}
  onReady(function(){
    var _es=window.extraSettings;
    window.extraSettings=function(){return sRow('desk-upd','Windows-Update','Version '+(F.build||'?')+' · Tippen zum Prüfen')+sRow('desk-folder','Ordner „Fox Rechnung“ öffnen','Dokumente › Fox Rechnung: PDFs, Belege, Sicherungen')+(_es?_es():'');};
    setTimeout(function(){window.deskUpdate(false);},4000);
  });
})();
