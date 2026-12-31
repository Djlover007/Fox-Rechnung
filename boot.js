'use strict';
/* ================= Fox Rechnung: Start =================
   1. Daten aus IndexedDB laden (kein 5-MB-Limit wie beim alten Speicher).
      Beim ersten Start mit dieser Version ziehen die Daten aus dem alten Speicher (localStorage) automatisch um.
   2. Danach die App laden: als ein Paket (fox.bundle.js, im Build erzeugt) oder einzeln (Entwicklung). */
(function(){
  var SCRIPTS=['desk.js','app.js','import.js','ocr.js','extra.js','ausgaben.js','bank.js','erechnung.js','sync.js','mehr.js','design.js','voice.js','datev.js','gdrive.js','hilfe.js','plus.js','plus2.js','mail.js','paypal.js','viagogo.js','drop.js','foxpdf.js','mehrfach.js','foxkey.js','schutz.js'];
  var DBN='fox-rechnung',ST='daten',KEY='fr-data';
  var dbP=null;
  function db(){
    if(dbP)return dbP;
    dbP=new Promise(function(res,rej){
      if(!window.indexedDB)return rej(new Error('IndexedDB fehlt'));
      var r=indexedDB.open(DBN,1);
      r.onupgradeneeded=function(){r.result.createObjectStore(ST);};
      r.onsuccess=function(){res(r.result);};
      r.onerror=function(){rej(r.error||new Error('IndexedDB-Fehler'));};
      r.onblocked=function(){rej(new Error('IndexedDB blockiert'));};
    });
    return dbP;
  }
  function idbGet(k){return db().then(function(d){return new Promise(function(res,rej){var q=d.transaction(ST,'readonly').objectStore(ST).get(k);q.onsuccess=function(){res(q.result);};q.onerror=function(){rej(q.error);};});});}
  function idbPut(k,v){return db().then(function(d){return new Promise(function(res,rej){var tx=d.transaction(ST,'readwrite');tx.objectStore(ST).put(v,k);tx.oncomplete=function(){res();};tx.onerror=function(){rej(tx.error);};tx.onabort=function(){rej(tx.error||new Error('abgebrochen'));};});});}
  /* Schreiben: immer nur der neueste Stand, nacheinander (kein Durcheinander bei vielen Änderungen) */
  var pending=null,writing=false,waiters=[];
  function flush(){
    if(writing||pending==null)return;
    var j=pending;pending=null;writing=true;
    idbPut(KEY,j).then(function(){
      writing=false;FS.lastOk=Date.now();FS.err=null;
      if(pending!=null)flush();else{var w=waiters;waiters=[];w.forEach(function(f){f();});}
    }).catch(function(e){
      writing=false;FS.err=e;
      /* Notfall: in den alten Speicher schreiben, beim nächsten Start zieht es wieder um */
      try{localStorage.setItem(KEY,j);}catch(x){}
      if(window.toast)toast('Speichern fehlgeschlagen: '+String(e&&e.message||e).slice(0,100),7000);
      var w2=waiters;waiters=[];w2.forEach(function(f){f();});
    });
  }
  var FS=window.FoxStore={
    mode:'local',
    /* json speichern; gibt false zurück, wenn es sicher nicht geklappt hat */
    save:function(json){
      if(FS.mode==='idb'){pending=json;flush();return true;}
      localStorage.setItem(KEY,json);return true;
    },
    /* wartet, bis alles geschrieben ist (z. B. vor dem Beenden oder in Tests) */
    flushed:function(){return new Promise(function(res){if(!writing&&pending==null)return res();waiters.push(res);});},
    size:function(){return FS.lastSize||0;}
  };
  function loadScripts(list,i,done){
    if(i>=list.length)return done();
    var s=document.createElement('script');s.src=list[i];
    s.onload=function(){loadScripts(list,i+1,done);};
    s.onerror=function(){console.error('Fehlt: '+list[i]);loadScripts(list,i+1,done);};
    document.body.appendChild(s);
  }
  function start(){
    var b=document.createElement('script');b.src='fox.bundle.js';
    b.onload=function(){window.__FR_BOOTED=true;};
    b.onerror=function(){b.remove();loadScripts(SCRIPTS,0,function(){window.__FR_BOOTED=true;});};
    document.body.appendChild(b);
  }
  (function boot(){
    var ls=null;try{ls=localStorage.getItem(KEY);}catch(e){}
    var t=setTimeout(function(){fallback(new Error('IndexedDB antwortet nicht'));},4000),doneB=false;
    function fallback(e){if(doneB)return;doneB=true;clearTimeout(t);console.warn('Alter Speicher wird benutzt:',e);window.__FR_DATA=ls;FS.mode='local';start();}
    idbGet(KEY).then(function(v){
      if(doneB)return;
      /* Liegt noch etwas im alten Speicher, ist es der neueste Stand (erster Start oder Notfall) → umziehen */
      if(ls){
        return idbPut(KEY,ls).then(function(){try{localStorage.removeItem(KEY);}catch(e){}return ls;});
      }
      return v;
    }).then(function(v){
      if(doneB)return;doneB=true;clearTimeout(t);
      window.__FR_DATA=v==null?null:v;FS.mode='idb';
      try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();}catch(e){}
      start();
    }).catch(fallback);
  })();
})();
