'use strict';
/* ================= Fox PDF: Rechnungen dort bearbeiten oder unterschreiben =================
   Vorschau › Stift-Knopf öffnet die PDF in Fox PDF. Dort „Speichern › Zurück an Fox Rechnung“
   schickt die bearbeitete Fassung hierher – sie liegt dann bei der Rechnung. */
var FOXPDF_DL='https://github.com/Djlover007/Fox-PDF/releases/latest';
async function toFoxPdf(){
  if(!pv||!R||!R.toFoxPdf)return;
  try{
    var r=await R.toFoxPdf({data:pv.b64,name:pv.name,ret:pv.d?pv.d.id+'|'+(pv.mode||''):''});
    if(r&&r.ok)toast('In Fox PDF geöffnet. Fertig? Dort „Speichern › Zurück an Fox Rechnung“ tippen.',6500);
    else openSheet('<h3>Fox PDF ist nicht installiert</h3><p class="hint">Mit Fox PDF kannst du die Rechnung unterschreiben, Stempel oder Notizen einfügen und sie danach mit „Zurück an Fox Rechnung“ hierher schicken.</p>'+
      '<button class="btn pri wide" data-act="fp-dl">'+ic('down')+'Fox PDF herunterladen</button><button class="btn wide" data-act="close">Schließen</button>');
  }catch(e){toast(errText(e).slice(0,160),6000);}
}
async function signedB64(d){
  var s=d&&d.signed;if(!s)throw new Error('Keine bearbeitete Fassung');
  if(R&&s.uri){var r=await R.readUri({uri:s.uri});return r.data;}
  if(s.web)return s.web;
  throw new Error('Datei nicht gefunden – vielleicht gelöscht oder verschoben');
}
// Bearbeitete PDF kommt aus Fox PDF zurück
window.foxPdfBack=async function(f){
  var id=String(f.ret||'').split('|')[0],d=(D.docs||[]).filter(function(x){return x.id===id;})[0];
  if(!d){toast('Bearbeitete PDF aus Fox PDF empfangen – die Rechnung dazu gibt es hier nicht mehr.',6000);return;}
  var nm=safe((d.nr||docName(d))+' bearbeitet')+'.pdf';
  try{
    if(R&&R.saveFile){var s=await R.saveFile({data:f.data,name:nm,mime:'application/pdf',folder:yearOf(d)||'Alt'});d.signed={uri:s.uri,path:s.path,name:nm,t:today()};}
    else d.signed={name:nm,web:f.data.length<400000?f.data:'',t:today()};
    store();
  }catch(e){toast('Speichern fehlgeschlagen: '+errText(e).slice(0,140),6000);return;}
  if(view==='show'&&cur===d.id)renderShow();
  openSheet('<h3>Bearbeitete Fassung gespeichert</h3><p class="hint">'+esc(docName(d)+' '+(d.nr||''))+' – liegt jetzt bei der Rechnung und unter '+esc(d.signed.path||'Download › Fox Rechnung')+'.</p>'+
    '<button class="btn pri wide" data-act="fp-mail" data-id="'+d.id+'">'+ic('mail')+'Per E-Mail an den Kunden</button>'+
    '<button class="btn wide" data-act="fp-share" data-id="'+d.id+'">'+ic('share')+'Teilen</button>'+
    '<button class="btn wide" data-act="fp-view" data-id="'+d.id+'">'+ic('eye')+'Ansehen</button>');
};
(function(){var _sh=window.extraShow;window.extraShow=function(d){var h=_sh?_sh(d):'';
  if(d.signed)h+='<div class="box"><p class="lbl" style="margin:0">Bearbeitet in Fox PDF</p><div class="kbox"><div class="tx"><b>'+esc(d.signed.name)+'</b><small>'+(d.signed.t?dDE(d.signed.t)+' · ':'')+esc(d.signed.path||'Download › Fox Rechnung')+'</small></div></div>'+
    '<div class="acts"><button class="btn" data-act="fp-view" data-id="'+d.id+'">'+ic('eye')+'Ansehen</button><button class="btn" data-act="fp-mail" data-id="'+d.id+'">'+ic('mail')+'Per E-Mail</button><button class="btn" data-act="fp-share" data-id="'+d.id+'">'+ic('share')+'Teilen</button><button class="btn" data-act="fp-del" data-id="'+d.id+'">'+ic('trash')+'Entfernen</button></div></div>';
  return h;};})();
document.addEventListener('click',async function(e){
  var b=e.target.closest('[data-act]');if(!b)return;var a=b.dataset.act;
  if(a==='pvfox'){toFoxPdf();return;}
  if(a==='fp-dl'){closeSheet();if(window.FoxDesk)FoxDesk.openExternal(FOXPDF_DL);else window.open(FOXPDF_DL,'_blank');return;}
  if(a.indexOf('fp-')!==0)return;
  var d=(D.docs||[]).filter(function(x){return x.id===b.dataset.id;})[0];if(!d||!d.signed)return;
  try{
    if(a==='fp-view'){closeSheet();var v=await signedB64(d);openB64(v,d.signed.name,(d.nr||docName(d))+' (bearbeitet)',{orig:true});}
    else if(a==='fp-share'||a==='fp-mail'){var b64=await signedB64(d),F=d.f||D.firm,k=kOf(d)||{},mail=a==='fp-mail';closeSheet();
      if(R)await R.share({data:b64,name:d.signed.name,mime:'application/pdf',subject:docName(d)+' '+(d.nr||'')+(F&&F.name?' – '+F.name:''),text:mail?mailText(d):'',email:mail?(k.email||''):'',title:mail?'E-Mail-App wählen':'Senden mit'});
      else webDownload(b64,d.signed.name,'application/pdf');}
    else if(a==='fp-del'){delete d.signed;store();renderShow();toast('Bearbeitete Fassung entfernt (die Datei unter Download bleibt).');}
  }catch(x){toast(errText(x).slice(0,180),6000);}
});
