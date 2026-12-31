'use strict';
/* ================= Einführung, Hilfe („?“) und Testliste zum Abhaken ================= */
D.meta.test=D.meta.test||{};
var HILFE={
  home:['Start','Hier siehst du offene und überfällige Beträge, Umsatz und Gewinn. Über „Neue Rechnung“ oder 🎤 legst du los. Die Kacheln Zeiten, Fahrten und Statistik öffnen weitere Bereiche.'],
  docs:['Belege','Alle Rechnungen, Angebote, Aufträge, Lieferscheine und Gutschriften. Oben filtern, antippen zum Öffnen. Mit „Auswählen“ mehrere Rechnungen auf einmal als bezahlt markieren. Alte Rechnungen: „PDF einlesen“, „Nachtragen“ oder „Importieren“. Zahlungen prüfen: „Kontoauszug abgleichen“.'],
  ausgaben:['Ausgaben','Kassenbon fotografieren – Betrag, Datum und Laden werden erkannt. „Gewinn (EÜR)“ zeigt Einnahmen minus Ausgaben und erstellt das PDF für den Steuerberater. Feste Kosten wie Handyvertrag trägst du unter „Feste Kosten“ einmal ein.'],
  kunden:['Kunden','Kunden anlegen oder aus dem Telefonbuch übernehmen. Pro Kunde: eigener Stundensatz, Entfernung fürs Fahrtenbuch, Sprache der Belege und E-Rechnung.'],
  artikel:['Artikel','Leistungen, die du oft brauchst (z. B. Arbeitsstunde), mit Preis speichern. In der Rechnung per „Aus Artikeln“ einfügen.'],
  edit:['Beleg bearbeiten','Kunde wählen, Positionen eintragen, Rabatt/Skonto unten. „Vorschau“ zeigt das PDF. „Fertigstellen“ vergibt die Nummer. Danach ändert man eine Rechnung nicht mehr – Fehler korrigierst du mit „Stornieren“.'],
  show:['Fertiger Beleg','PDF ansehen, per E-Mail oder WhatsApp senden, als bezahlt markieren, mahnen, stornieren, kopieren oder als Serie wiederholen. Ganz unten: löschen (nur für Fehl- oder Testrechnungen).'],
  zeiten:['Zeiterfassung','Stoppuhr starten, wenn du beim Kunden anfängst, und stoppen, wenn du fertig bist. Mit „Abrechnen“ wird aus allen offenen Zeiten eine Rechnung.'],
  fahrten:['Fahrtenbuch','Jede geschäftliche Fahrt mit Kilometern eintragen. Die Pauschale zählt automatisch als Ausgabe. Mit „Dem Kunden berechnen“ kommt die Anfahrt auf die Rechnung.'],
  statistik:['Statistik','Umsatz im Vergleich zum Vorjahr, beste Kunden und wie schnell deine Kunden zahlen.'],
  kalender:['Termine','Aufträge planen. Die App erinnert dich vorher. „In Handy-Kalender“ trägt den Termin zusätzlich in deinen normalen Kalender ein.']
};
var TESTS=[
  ['Grundlagen',[['firm','Firmendaten, Bankverbindung und Logo eingetragen'],['re','Rechnung erstellt, Vorschau angesehen, fertiggestellt'],['mail','Rechnung per E-Mail an dich selbst geschickt – PDF kommt vollständig an'],['smtp','E-Mail-Versand eingerichtet und Testmail erhalten'],['paid','Rechnung als bezahlt markiert']]],
  ['Handy-Funktionen',[['voice','🎤 Rechnung per Sprache angelegt'],['ocr','Alte Rechnung per „PDF einlesen“ übernommen'],['gmail','PDF-Anhang aus Gmail über „Teilen › Fox Rechnung“ geöffnet'],['bon','Kassenbon fotografiert (Ausgaben)'],['lock','App-Sperre mit Fingerabdruck eingeschaltet und getestet'],['push','Benachrichtigungen erlaubt (Einstellungen › Mahnungen)'],['widget','Widget auf den Startbildschirm gelegt'],['sig','Angebot vom Kunden unterschreiben lassen'],['contact','Kunde aus dem Telefonbuch übernommen'],['foto','Foto an einen Auftrag gehängt']]],
  ['Geld und Steuer',[['bank','Kontoauszug (CSV) abgeglichen'],['mahn','Zahlungserinnerung als PDF angesehen'],['euer','EÜR als PDF angesehen'],['zip','Paket für den Steuerberater erstellt'],['erech','E-Rechnung erzeugt (nur wenn ein Kunde sie will)']]],
  ['PC und Abgleich',[['win','Windows-App gestartet'],['drop','PDF ins Windows-Fenster gezogen'],['gdrive','Google-Drive-Abgleich eingerichtet und geprüft'],['bak','Sicherung erstellt (Einstellungen › Daten)']]]
];
function helpSheet(){
  var h=HILFE[view]||HILFE.home;
  openSheet('<h3>'+esc(h[0])+'</h3><div class="srow"><small style="color:var(--fg);line-height:1.5">'+esc(h[1])+'</small></div>'+
    '<button class="btn wide" data-act="intro">'+ic('eye')+'Einführung ansehen</button><button class="btn wide" data-act="testlist">'+ic('check')+'Testliste</button>'+
    '<p class="hint" style="text-align:center">Fragen oder Fehler? Mach ein Bildschirmfoto und schick es an Claude.</p>');
}
var INTRO=[['🦊','Willkommen bei Fox Rechnung','Rechnungen, Angebote, Ausgaben und deine Buchhaltung – alles auf dem Handy, deine Daten bleiben bei dir.'],
  ['🏢','1. Firmendaten','Trag zuerst Name, Adresse, Steuernummer und Bankverbindung ein. Das steht auf jeder Rechnung.'],
  ['🧾','2. Erste Rechnung','„Neue Rechnung“ oder 🎤 – Kunde wählen, Positionen eintragen, fertigstellen, per E-Mail senden.'],
  ['💶','3. Geld im Blick','Bezahlt markieren oder Kontoauszug abgleichen. Überfällige meldet die App von selbst.'],
  ['📸','4. Ausgaben','Kassenbons fotografieren. Unter Ausgaben › Gewinn siehst du deine EÜR.'],
  ['🔒','5. Sicher ist sicher','Die App macht jede Woche eine Sicherung. Mit Google Drive bleiben Handy und PC automatisch gleich.']];
var introI=0;
function introSheet(){
  var s=INTRO[introI];
  openSheet('<div style="text-align:center;font-size:54px;line-height:1">'+s[0]+'</div><h3 style="text-align:center">'+esc(s[1])+'</h3><p class="hint" style="text-align:center;font-size:15.5px;line-height:1.5">'+esc(s[2])+'</p>'+
    '<div class="row" style="justify-content:center;gap:6px">'+INTRO.map(function(x,i){return '<i style="width:8px;height:8px;border-radius:50%;background:'+(i===introI?'var(--accent)':'var(--line)')+'"></i>';}).join('')+'</div>'+
    (introI<INTRO.length-1?'<button class="btn pri wide" data-act="intro-next">Weiter</button><button class="lnk" style="color:var(--muted)" data-act="intro-end">Überspringen</button>':
      '<button class="btn pri wide" data-act="intro-firm">Firmendaten eintragen</button><button class="btn wide" data-act="intro-end">Später</button>'));
}
function testSheet(){
  var done=0,all=0;TESTS.forEach(function(g){g[1].forEach(function(t){all++;if(D.meta.test[t[0]])done++;});});
  var h='<h3>Testliste</h3><p class="hint">'+done+' von '+all+' erledigt. Hakt etwas? Bildschirmfoto an Claude schicken.</p><div class="prog"><i style="width:'+Math.round(done/all*100)+'%"></i></div>';
  TESTS.forEach(function(g){h+='<p class="lbl" style="margin:10px 0 2px">'+esc(g[0])+'</p>'+g[1].map(function(t){return '<label class="srow line" style="gap:10px"><div style="flex:1"><small style="color:var(--fg);font-size:14.5px">'+esc(t[1])+'</small></div><input type="checkbox" class="sw" data-test="'+t[0]+'"'+(D.meta.test[t[0]]?' checked':'')+'></label>';}).join('');});
  openSheet(h);
}
document.addEventListener('change',function(e){var k=e.target.dataset&&e.target.dataset.test;if(k){D.meta.test[k]=e.target.checked;store();}});
(function(){var hd=$('.head');if(hd&&!$('[data-act=help]')){var b=document.createElement('button');b.className='ib';b.setAttribute('data-act','help');b.setAttribute('aria-label','Hilfe');b.innerHTML='<b style="font:800 20px/1 var(--font-display)">?</b>';hd.insertBefore(b,$('[data-act=settings]',hd));}})();
(function(){var _es=window.extraSettings;window.extraSettings=function(){var done=0,all=0;TESTS.forEach(function(g){g[1].forEach(function(t){all++;if(D.meta.test[t[0]])done++;});});return sRow('testlist','Testliste',done+' von '+all+' Funktionen ausprobiert')+(_es?_es():'');};})();
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  switch(b.dataset.act){
    case 'help':helpSheet();break;
    case 'intro':introI=0;introSheet();break;
    case 'intro-next':introI++;introSheet();break;
    case 'intro-end':D.meta.introDone=true;store();closeSheet();break;
    case 'intro-firm':D.meta.introDone=true;store();closeSheet();setTimeout(function(){var x=document.createElement('button');x.dataset.act='set-firm';document.body.appendChild(x);x.click();x.remove();},250);break;
    case 'testlist':testSheet();break;
  }
});
if(!D.meta.introDone&&!D.docs.length)setTimeout(function(){if(!D.meta.introDone&&!D.docs.length&&!$('#sheet').classList.contains('open')){introI=0;introSheet();}},1300);
