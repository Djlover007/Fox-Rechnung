// Lizenzabfrage für die Fox-Apps mit Web-Oberfläche. einbau.py setzt sie samt foxkey.js in die index.html ein.
// __PUB__ ist der öffentliche Code aus „Fox Lizenz“ (nicht geheim). Lässt sich nichts speichern,
// bleibt die App offen: lieber keine Sperre als ein Aussperren.
window.FoxLizenz=(function(){
var PUB='__PUB__',APP='__APP__',NAME='__NAME__',dev='',box=null,merk=null;
function db(){return new Promise(function(ok,no){var r=indexedDB.open('fox-lizenz',1);r.onupgradeneeded=function(){r.result.createObjectStore('w')};r.onsuccess=function(){ok(r.result)};r.onerror=r.onblocked=function(){no(r.error)}})}
async function get(k){var d=await db();return new Promise(function(ok,no){var q=d.transaction('w').objectStore('w').get(k);q.onsuccess=function(){d.close();ok(q.result||'')};q.onerror=function(){d.close();no(q.error)}})}
async function put(k,v){var d=await db();return new Promise(function(ok,no){var t=d.transaction('w','readwrite');t.objectStore('w').put(v,k);t.oncomplete=function(){d.close();ok()};t.onerror=t.onabort=function(){d.close();no(t.error)}})}
function zufall(){var a=new Uint8Array(16);crypto.getRandomValues(a);return Array.from(a,function(x){return x.toString(16).padStart(2,'0')}).join('')}
async function gate(test){
  if(navigator.webdriver&&!test)return true; // automatische Tests der App
  try{
    var id=await get('geraet');if(!id){id=zufall();await put('geraet',id);if(await get('geraet')!==id)return true}
    dev=FoxKey.device(id);var key=await get('schluessel');if(FoxKey.verify(PUB,APP,dev,key)){merk=[id,key];return true}merk=[id,''];
  }catch(e){return true}
  if(!box)zeigen();return false;
}
function zeigen(){
  box=document.createElement('div');box.id='fox-lizenz';box.style.cssText='position:fixed;inset:0;z-index:2147483600;display:block';
  var s=box.attachShadow({mode:'open'});
  s.innerHTML='<style>:host{all:initial}*{box-sizing:border-box}main{position:absolute;inset:0;overflow:auto;background:#141416;color:#f5f1ec;font:16px/1.45 system-ui,Roboto,"Segoe UI",sans-serif;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;padding:calc(34px + env(safe-area-inset-top,0px)) 20px 30px;-webkit-app-region:no-drag}'+
    'svg{width:92px;height:92px;flex:none}h1{font-size:23px;margin:0}p{margin:0;color:#b9b0a6;max-width:400px}#m{color:#ffb27a;min-height:3em}code{font:700 24px ui-monospace,Consolas,monospace;letter-spacing:.05em;user-select:all;-webkit-user-select:all}'+
    'textarea{width:100%;max-width:400px;font:16px system-ui,sans-serif;border:1px solid #4a433c;border-radius:14px;padding:13px;background:#232226;color:#f5f1ec;resize:none;user-select:text;-webkit-user-select:text}textarea::placeholder{color:#a39a90}'+
    'button{font:600 16px system-ui,sans-serif;min-height:48px;padding:0 20px;border:0;border-radius:14px;background:#38343a;color:#fff;cursor:pointer}button.p{background:#c9560d;width:100%;max-width:400px}button:disabled{opacity:.6}:focus-visible{outline:3px solid #ffb27a;outline-offset:2px}</style>'+
    '<main role="dialog" aria-label="App freischalten"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 10 38 30h24l26-20 5 40-43 43L7 50z" fill="#f57c1f"/><path d="M7 50l31 10 12 33zM93 50 62 60 50 93z" fill="#fff1dc"/><path d="M30 47l12 5-11 2zM70 47l-12 5 11 2zM43 81h14l-7 12z" fill="#2a1608"/></svg>'+
    '<h1>'+NAME+' freischalten</h1><p>Deine Gerätenummer</p><code>'+dev+'</code><button id="c">Nummer kopieren</button><textarea id="k" rows="3" placeholder="Lizenzschlüssel (FOXL…) oder dein Fox-Passwort" aria-label="Lizenzschlüssel oder Fox-Passwort" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea><button class="p" id="g">Freischalten</button><p id="m" role="status"></p><p>Deine Daten in der App bleiben erhalten. Bitte nicht deinstallieren.</p></main>';
  var q=function(i){return s.getElementById(i)},say=function(t){q('m').textContent=t};
  ['keydown','keyup','keypress','paste','copy','cut','drop','dragover','contextmenu'].forEach(function(n){box.addEventListener(n,function(e){e.stopPropagation()})});
  q('c').onclick=function(){
    Promise.resolve().then(function(){return navigator.clipboard.writeText(dev)}).catch(function(){var t=q('k'),v=t.value;t.value=dev;t.select();var ok=document.execCommand('copy');t.value=v;if(!ok)throw 0}).then(function(){say('Nummer kopiert.')},function(){say('Kopieren ging nicht. Bitte lange auf die Nummer tippen.')});
  };
  q('g').onclick=async function(){
    var b=q('g'),v=q('k').value.trim();if(!v){say('Bitte Schlüssel oder Passwort eingeben.');return}
    b.disabled=true;b.textContent='Prüfe …';say('');
    try{
      var key=v.replace(/\s+/g,'');
      if(!/^FOXL/.test(key)){var k=await FoxKey.derive(v);key=k.pub===PUB?FoxKey.sign(k.priv,APP,dev):''}
      if(key&&FoxKey.verify(PUB,APP,dev,key)){await put('schluessel',key);merk[1]=key;box.remove();box=null;return}
      say('Das passt nicht. Ist in Fox Lizenz „'+NAME+'“ ausgewählt und stimmt die Gerätenummer?');
    }catch(e){say('Das hat nicht geklappt: '+(e&&e.message||e))}
    b.disabled=false;b.textContent='Freischalten';
  };
  (document.body||document.documentElement).appendChild(box);
}
// Leert die App ihren Speicher (z. B. „Browserdaten löschen“), wird die Lizenz gleich wieder eingetragen
async function halten(){try{if(merk&&merk[1]&&await get('schluessel')!==merk[1]){await put('geraet',merk[0]);await put('schluessel',merk[1])}}catch(e){}}
setInterval(halten,20000);document.addEventListener('visibilitychange',halten);
return {halten:halten,gate:gate,test:function(p){PUB=p}};
})();
FoxLizenz.gate();
