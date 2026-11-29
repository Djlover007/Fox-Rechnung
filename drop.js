'use strict';
/* ================= Drag & Drop (vor allem Windows-Version) =================
   PDFs/Fotos ins Fenster ziehen → als Rechnung einlesen (im Tab „Ausgaben“ als Ausgabe).
   CSV/Excel → Import oder Kontoauszug, JSON → Abgleich/Sicherung. */
(function(){
  var ov=document.createElement('div');ov.id='dropOv';ov.hidden=true;
  ov.innerHTML='<div><svg viewBox="0 0 112 108"><use href="#fox"/></svg><b>Hier loslassen</b><small id="dropTx"></small></div>';
  document.body.appendChild(ov);
  var depth=0;
  function isFiles(e){var t=e.dataTransfer&&e.dataTransfer.types;return !!t&&Array.prototype.indexOf.call(t,'Files')>=0;}
  function isLink(e){var t=e.dataTransfer&&e.dataTransfer.types;return !!t&&(Array.prototype.indexOf.call(t,'DownloadURL')>=0||Array.prototype.indexOf.call(t,'text/uri-list')>=0);}
  document.addEventListener('dragenter',function(e){
    if(!isFiles(e)&&!isLink(e))return;e.preventDefault();depth++;
    $('#dropTx').textContent=view==='ausgaben'?'PDF oder Foto wird als Ausgabe erfasst':'PDF wird als Rechnung eingelesen · CSV/Excel importiert · Abgleich-Datei wird zusammengeführt';
    ov.hidden=false;
  });
  document.addEventListener('dragover',function(e){if(isFiles(e)||isLink(e)){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
  document.addEventListener('dragleave',function(e){if(--depth<=0){depth=0;ov.hidden=true;}});
  document.addEventListener('drop',function(e){
    depth=0;ov.hidden=true;
    if(!isFiles(e)&&!isLink(e))return;
    e.preventDefault();
    var files=Array.prototype.slice.call(e.dataTransfer.files||[]);
    if(!files.length){
      openSheet('<h3>Fast geschafft</h3><div class="srow"><small style="color:var(--fg)">Direkt aus Gmail kann ich den Anhang nicht übernehmen, weil Gmail ihn erst herunterladen muss.</small>'+
        '<small><b>So geht’s:</b> Anhang in Gmail auf den Desktop (oder in einen Ordner) ziehen – dann die Datei von dort hierher ins Fenster ziehen.</small></div><button class="btn pri wide" data-act="close">OK</button>');
      return;
    }
    route(files);
  });
  function kind(f){var n=(f.name||'').toLowerCase(),t=f.type||'';
    if(/pdf/.test(t)||/\.pdf$/.test(n))return 'pdf';if(/^image\//.test(t)||/\.(jpe?g|png|webp|heic)$/.test(n))return 'img';
    if(/\.json$/.test(n)||/json/.test(t))return 'json';if(/\.(csv|txt|xlsx|xls|ods)$/.test(n))return 'table';return '';}
  function route(files){
    var docs=files.filter(function(f){var k=kind(f);return k==='pdf'||k==='img';});
    var json=files.filter(function(f){return kind(f)==='json';})[0];
    var tab=files.filter(function(f){return kind(f)==='table';})[0];
    if(docs.length){
      if(!R||!R.ocr){toast('Einlesen geht nur in der App (Handy oder Windows).');return;}
      var list=docs.map(function(f){return {name:f.name,type:f.type||(/\.pdf$/i.test(f.name)?'application/pdf':'image/jpeg'),file:f};});
      if(view==='ausgaben')ausFromFiles(list);else ocrMany(list);
      return;
    }
    if(json){var rd=new FileReader();rd.onload=function(){
      try{var j=JSON.parse(rd.result);if(!j||!Array.isArray(j.docs))throw new Error('Das ist keine Fox-Rechnung-Datei.');
        window._dropJson=j;
        openSheet('<h3>'+esc(json.name)+'</h3><div class="srow"><b>'+j.docs.length+' Belege · '+(j.kunden||[]).length+' Kunden</b></div>'+
          '<button class="btn pri wide" data-act="drop-merge">'+ic('check')+'Zusammenführen (Abgleich)</button><button class="btn wide" data-act="drop-replace">Alles ersetzen (Sicherung laden)</button><button class="btn wide" data-act="close">Abbrechen</button>');
      }catch(x){toast(errText(x),5000);}
    };rd.readAsText(json);return;}
    if(tab){window._dropTab=tab;
      openSheet('<h3>'+esc(tab.name)+'</h3><p class="hint">Was ist das für eine Liste?</p><button class="btn pri wide" data-act="drop-imp">'+ic('down')+'Alte Rechnungen importieren</button><button class="btn wide" data-act="drop-bank">'+ic('check')+'Kontoauszug abgleichen</button><button class="btn wide" data-act="close">Abbrechen</button>');
      return;}
    toast('Diese Datei kenne ich nicht. Zieh PDFs, Fotos, CSV/Excel oder eine Abgleich-Datei hierher.',5000);
  }
  document.addEventListener('click',async function(e){
    var b=e.target.closest('[data-act]');if(!b)return;
    switch(b.dataset.act){
      case 'drop-merge':if(window._dropJson){var st=mergeData(window._dropJson);D.meta.lastSync=Date.now();store();render();closeSheet();toast('Abgleich: '+st.neu+' neu, '+st.akt+' aktualisiert, '+st.weg+' gelöscht.',5000);window._dropJson=null;}break;
      case 'drop-replace':if(window._dropJson){window._imp=window._dropJson;window._dropJson=null;openSheet('<h3>Wirklich alles ersetzen?</h3><div class="srow"><small>Alles, was jetzt in der App ist, wird durch die Datei ersetzt.</small></div><button class="btn pri wide" data-act="imp-go">Ja, ersetzen</button><button class="btn wide" data-act="close">Abbrechen</button>');}break;
      case 'drop-imp':case 'drop-bank':{
        var f=window._dropTab;if(!f)break;window._dropTab=null;
        openSheet('<h3>Datei wird gelesen …</h3><div class="srow"><span class="spin"></span></div>');
        try{var r=await impRead(f);
          if(b.dataset.act==='drop-imp'){IMP={file:r.name,head:r.head,rows:r.rows,map:impGuess(r.head),ku:!!D.set.ku,paid:true};impMapSheet();}
          else{BK={file:r.name,head:r.head,rows:r.rows,map:bkGuess(r.head)};if(BK.map.datum==null||(BK.map.betrag==null&&BK.map.haben==null))bkMapSheet();else bkMatch();}
        }catch(x){openSheet('<h3>Lesen nicht möglich</h3><div class="srow"><small style="color:var(--fg)">'+esc(errText(x))+'</small></div><button class="btn wide" data-act="close">OK</button>');}
        break;}
    }
  });
})();
