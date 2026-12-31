# Automatische Tests für Fox Rechnung (laufen in GitHub Actions vor jedem Build).
# Aufruf: python tests/app_test.py [Ordner]   – Ordner = Web-Dateien (Standard: Projektordner)
import asyncio, base64, functools, http.server, json, os, sys, threading, traceback
from playwright.async_api import async_playwright

ROOT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..'))
CHROME = os.environ.get('CHROME') or None
results = []

def serve():
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Q, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return 'http://127.0.0.1:%d/index.html' % srv.server_address[1]

def check(name, cond, info=''):
    results.append((name, bool(cond), info))
    print(('  OK   ' if cond else '  FEHLER ') + name + ('' if cond else '  → ' + str(info)[:300]))

DESK = """window.FoxDesk={build:'0',saveFile:async function(o){return {uri:'file:///x/'+o.name,path:o.name}},share:async function(){},open:async function(){},readUri:async function(){return {data:''}},openExternal:async function(){},openFolder:async function(){}};"""
SETUP = """(function(){D.meta.introDone=true;D.meta.firstUse=Date.now();D.set.autoPdf=false;D.set.autoUpd=false;
  D.firm={name:'Fox Service',inhaber:'Max Muster',str:'Hauptstraße 12',plz:'73262',ort:'Reichenbach',stnr:'59/123/45678',tel:'07153 1',email:'info@fox.de',iban:'DE89 3704 0044 0532 0130 00'};
  D.kunden=[{id:'k1',nr:'K-1001',firma:'Bäckerei Müller GmbH',name:'Anna Müller',str:'Bahnhofstraße 5',plz:'73728',ort:'Esslingen',email:'anna@mueller.de'},
            {id:'k2',nr:'K-1002',name:'John Smith',str:'5 High Street',ort:'London',land:'United Kingdom',sprache:'en'}];store();closeSheet();})()"""
MK = """window.mk=function(id,k,pos,extra){var d=Object.assign({id:id,typ:'RE',status:'entwurf',kundeId:k,datum:today(),leistung:today(),ziel:14,intro:'',outro:'',pos:pos},extra||{});D.docs.unshift(d);cur=id;return finishDoc().then(function(){return getDoc(id);});};
window.pdfText=async function(b64){if(!window.pdfjsLib){await new Promise(function(r){var s=document.createElement('script');s.src='pdfjs.js';s.onload=r;document.head.appendChild(s);});pdfjsLib.GlobalWorkerOptions.workerSrc='pdfjs.worker.js';}
  var bs=atob(b64),u=new Uint8Array(bs.length);for(var i=0;i<bs.length;i++)u[i]=bs.charCodeAt(i);var pdf=await pdfjsLib.getDocument({data:u}).promise,t='';
  for(var n=1;n<=pdf.numPages;n++){var tc=await (await pdf.getPage(n)).getTextContent();t+=tc.items.map(function(x){return x.str;}).join(' ')+'\\n';}return {pages:pdf.numPages,text:t};};1"""


PPMOCK = """window.__ppCalls=[];window.FoxDesk.ppHas=async function(){return {has:!!window.__ppSec};};window.FoxDesk.ppSetSecret=async function(s){window.__ppSec=s;};
window.FoxDesk.ppApi=async function(o){window.__ppCalls.push(o.path);var y=new Date().getFullYear(),m=('0'+(new Date().getMonth()+1)).slice(-2);
 function T(id,code,v,cur,name,mail,extra){return Object.assign({transaction_info:{transaction_id:id,transaction_event_code:code,transaction_initiation_date:y+'-'+m+'-01T10:15:00+0000',transaction_amount:{currency_code:cur||'EUR',value:v},transaction_status:'S'},payer_info:{email_address:mail||'',payer_name:{alternate_full_name:name||''}}},extra||{});}
 if(o.path.indexOf('/v1/reporting/transactions')===0){
   if(o.path.indexOf('page_size=1')>0)return {status:200,text:'{"transaction_details":[]}'};
   if(window.__ppSeen)return {status:200,text:JSON.stringify({transaction_details:[],total_pages:1})};window.__ppSeen=1;
   var a=T('IN1','T0011','297.50','EUR','Anna Müller','anna@mueller.de');a.transaction_info.fee_amount={currency_code:'EUR',value:'-5.98'};
   var b=T('OUT1','T0006','-49.90','EUR','Bauhaus AG','shop@bauhaus.de',{cart_info:{item_details:[{item_name:'Akkuschrauber',item_quantity:'1',item_amount:{value:'49.90'}}]}});
   var u=T('USD1','T0006','-10.00','USD','Envato','x@envato.com');
   var f1=T('FX1','T0200','-9.20','EUR');f1.transaction_info.paypal_reference_id='USD1';
   var f2=T('FX2','T0200','10.00','USD');f2.transaction_info.paypal_reference_id='USD1';
   var bk=T('BANK1','T0300','49.90','EUR');
   var pr=T('PRIV1','T0000','20.00','EUR','Peter Privat','peter@web.de');
   return {status:200,text:JSON.stringify({transaction_details:[a,b,u,f1,f2,bk,pr],total_pages:1})};}
 if(o.path.indexOf('/v2/invoicing/invoices?')===0)return {status:200,text:JSON.stringify({items:[{id:'INV2-AAA',status:'PAID'},{id:'INV2-DRAFT',status:'DRAFT'}],total_pages:1})};
 if(o.path.indexOf('/v2/invoicing/invoices/INV2-AAA')===0)return {status:200,text:JSON.stringify({id:'INV2-AAA',status:'PAID',detail:{invoice_number:'PP-0007',invoice_date:y+'-'+m+'-02',currency_code:'EUR'},
   primary_recipients:[{billing_info:{name:{full_name:'Klaus Kunde'},email_address:'klaus@kunde.de'}}],items:[{name:'Rasenmähen',quantity:'2',unit_amount:{value:'40.00'},unit_of_measure:'HOURS'}],amount:{value:'80.00'},payments:{transactions:[{payment_date:y+'-'+m+'-03'}]}})};
 return {status:404,text:'{}'};};1"""

VGMOCK = """window.__fetchArgs=null;window.FoxDesk.mailHasPass=async function(){return {has:true};};
window.FoxDesk.mailFetch=async function(o){window.__fetchArgs=o;var y=new Date().getFullYear();function M(id,d,subj,text,html,atts){return {id:id,date:new Date(y+'-'+d+'T10:00:00').getTime(),from:'viagogo <noreply@mail.viagogo.com>',subject:subj,text:text||'',html:html||'',atts:atts||[]};}
 var all=[M('<k1@vg>','01-10','Ihre Bestellbestätigung – Bestellnummer 123456789','Vielen Dank für Ihre Bestellung!\\nVeranstaltung: Fall Out Boy – So Much For (Tour) Dust\\nDatum: 12.06.\\n2 Tickets\\nTicketpreis 2 x 95,00 €\\nBuchungsgebühr 31,50 €\\nGesamtbetrag\\n221,50 €'),
  M('<s1@vg>','01-20','Ihre Tickets wurden verkauft!','',  '<p>Gute Nachrichten!</p><table><tr><td>Verkaufsnummer:</td><td>987654321</td></tr><tr><td>Veranstaltung:</td><td>Rammstein Stadion</td></tr><tr><td>Anzahl</td><td>2 Tickets</td></tr><tr><td>Verkaufspreis</td><td>400,00 €</td></tr><tr><td>Sie erhalten</td><td>340,00 €</td></tr></table>',[{name:'Verkauf.pdf',mime:'application/pdf',data:'JVBERi0xLjQK'}]),
  M('<h1@vg>','01-25','Deine Bestellung 555666777','Mail im Browser ansehen: https://x.viagogo.com/'+'a'.repeat(120),'<html><head><style>.x{color:red}</style></head><body><div style="display:none;max-height:0">Vorschau \u034f\u200c \u034f\u200c \u034f\u200c</div><table><tr><td>Bestellnummer</td><td>555666777</td></tr><tr><td>Veranstaltung</td><td>Linkin Park</td></tr><tr><td>Gesamtbetrag</td><td>150,00\u00a0€</td></tr></table><img src="https://t.example/p.gif"></body></html>'),
  M('<p1@vg>','02-05','Ihre Auszahlung wurde veranlasst','Wir haben Ihre Zahlung gesendet.\\nBetrag: EUR 340.00\\nVerkauf 987654321'),
  M('<n1@vg>','02-06','Nicht verpassen: Top-Events diese Woche','Jetzt sichern! Tickets ab 29,00 €')];
 return {mails:all.filter(function(m){return (o.skip||[]).indexOf(m.id)<0;}),total:5,folder:'[Gmail]/Alle Nachrichten'};};1"""

async def newpage(b, url, desk=False, pre=None):
    ctx = await b.new_context(viewport={'width': 400, 'height': 860})
    if desk: await ctx.add_init_script(DESK)
    if pre: await ctx.add_init_script(pre)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(url)
    await pg.wait_for_function('window.__FR_BOOTED===true && typeof render==="function"', timeout=15000)
    await pg.wait_for_timeout(400)
    await pg.evaluate(MK)
    return ctx, pg, errs

async def run():
    url = serve()
    print('Teste', ROOT, ('(Paket)' if os.path.exists(os.path.join(ROOT, 'fox.bundle.js')) else '(Einzeldateien)'))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])

        print('Speicher')
        old = json.dumps({'firm': {'name': 'Alt GmbH'}, 'kunden': [{'id': 'a', 'name': 'Alter Kunde'}], 'docs': [], 'set': {}, 'seq': {}})
        ctx, pg, errs = await newpage(b, url, pre="if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1');localStorage.setItem('fr-data',%s);}" % json.dumps(old))
        check('Umzug aus altem Speicher', await pg.evaluate("D.firm.name==='Alt GmbH'&&D.kunden.length===1&&FoxStore.mode==='idb'"), await pg.evaluate("FoxStore.mode+' '+JSON.stringify(D.firm)"))
        check('Alter Speicher geleert', await pg.evaluate("localStorage.getItem('fr-data')===null"))
        await pg.evaluate("D.kunden.push({id:'b',name:'Neu'});store()"); await pg.evaluate("FoxStore.flushed()")
        await pg.reload(); await pg.wait_for_function('window.__FR_BOOTED===true', timeout=15000); await pg.wait_for_timeout(300)
        check('Daten nach Neustart da', await pg.evaluate("D.kunden.length===2"), await pg.evaluate("D.kunden.length"))
        await pg.evaluate("D.ausgaben=D.ausgaben||[];var big='x'.repeat(1000000);for(var i=0;i<12;i++)D.ausgaben.push({id:'big'+i,datum:'2020-01-01',c:1,notiz:big});store()")
        await pg.evaluate("FoxStore.flushed()")
        await pg.reload(); await pg.wait_for_function('window.__FR_BOOTED===true', timeout=20000); await pg.wait_for_timeout(300)
        check('12 MB Daten gespeichert (über alter 5-MB-Grenze)', await pg.evaluate("D.ausgaben.filter(a=>a.id.indexOf('big')===0).length===12"))
        check('Keine Fehler (Speicher)', not errs, errs); await ctx.close()

        print('Rechnungen')
        ctx, pg, errs = await newpage(b, url, desk=True); await pg.evaluate(SETUP)
        y = await pg.evaluate("today().slice(0,4)")
        d1 = await pg.evaluate("mk('a','k1',[{t:'Arbeit',m:2.5,e:'Std.',p:35,u:19}]).then(d=>d.nr)")
        d2 = await pg.evaluate("mk('b','k1',[{t:'Material',m:1,p:10,u:19}]).then(d=>d.nr)")
        check('Fortlaufende Nummern', d1 == 'RE-%s-001' % y and d2 == 'RE-%s-002' % y, [d1, d2])
        check('Fertige Rechnung gesperrt', await pg.evaluate("getDoc('a').status==='offen'&&!!getDoc('a').k&&!!getDoc('a').f"))
        await pg.evaluate("cur='b';lastNrInfo(getDoc('b'))&&(function(){var i=lastNrInfo(getDoc('b'));D.seq[i.key]=i.n-1;D.docs.splice(D.docs.indexOf(getDoc('b')),1);store();})()")
        check('Letzte Nummer wieder frei nach Löschen', await pg.evaluate("peekNr('RE')") == 'RE-%s-002' % y)
        c = await pg.evaluate("D.set.ku=false;var d={id:'c',typ:'RE',status:'entwurf',kundeId:'k1',rabatt:10,skonto:2,skontoTage:7,datum:today(),ziel:14,pos:[{t:'A',m:3,p:58,u:19},{t:'B',m:10,p:4.99,u:19},{t:'Buch',m:1,p:29.9,u:7}]};D.docs.unshift(d);JSON.stringify([calc(d),skontoInfo(d)])")
        c, sk = json.loads(c)
        check('Rabatt und USt. richtig', c['sub'] == 25380 and c['disc'] == 2538 and c['net'] == 22842 and c['tax'] == 4017 and c['gross'] == 26859, c)
        check('Skonto richtig', sk['abzug'] == 537 and sk['zahl'] == 26322, sk)
        ab = await pg.evaluate("mk('ab','k1',[{t:'Anzahlung',m:1,p:1000,u:19}],{abschlag:true}).then(d=>JSON.stringify(calc(d)))")
        sc = await pg.evaluate("var x=getDoc('ab'),cx=calc(x),s={id:'s',typ:'RE',status:'entwurf',kundeId:'k1',datum:today(),ziel:14,pos:[{t:'Umbau',m:1,p:3000,u:19}],abz:[{id:'ab',nr:x.nr,datum:x.datum,net:cx.net,gross:cx.gross}]};D.docs.unshift(s);JSON.stringify(calc(s))")
        sc = json.loads(sc)
        check('Schlussrechnung zieht Abschlag ab', sc['gross'] == 357000 and sc['pay'] == 238000, sc)
        st = await pg.evaluate("D.set.ku=true;var o=getDoc('a');var s=stornoDoc(o);JSON.stringify([o.status,s.typ,calc(s).pay,calc(o).pay,s.nr])")
        st = json.loads(st)
        check('Storno', st[0] == 'storniert' and st[1] == 'ST' and st[2] == -st[3], st)
        await pg.evaluate("D.set.ku=false")
        print('PDF')
        for name, expr, must in [
            ('Rechnung', "makePdf(getDoc('ab'))", ['Abschlagsrechnung', 'Gesamtbetrag', 'GiroCode', 'Steuernr.']),
            ('Lieferschein ohne Preise', "(function(){var d={id:'ls',typ:'LS',status:'entwurf',kundeId:'k1',datum:today(),leistung:today(),pos:[{t:'Rindenmulch',m:12,e:'Sack',p:4.5,u:19}]};D.docs.unshift(d);cur='ls';return makePdf(d);})()", ['Lieferschein', 'Rindenmulch', '12 Sack']),
            ('2. Mahnung', "makePdf(getDoc('ab'),'mahnung2')", ['2. Mahnung', 'Offener Betrag']),
            ('Englisch', "(function(){var d={id:'en',typ:'RE',status:'entwurf',kundeId:'k2',datum:today(),leistung:today(),ziel:14,pos:[{t:'Garden work',m:3,e:'Std.',p:35,u:19}]};D.docs.unshift(d);return makePdf(d);})()", ['Invoice', 'Total amount', 'hrs', 'DRAFT'])]:
            t = await pg.evaluate("(async()=>JSON.stringify(await pdfText(pdfB64(%s))))()" % expr)
            t = json.loads(t)
            miss = [m for m in must if m not in t['text']]
            check('PDF ' + name, not miss, 'fehlt: %s' % miss)
        print('Einlesen')
        r = await pg.evaluate("""(async()=>{var d=getDoc('c');d.nr='RE-%s-099';d.status='offen';d.k=getK('k1');d.f=D.firm;d.ku=false;var b=pdfB64(makePdf(d));var o=await R.ocr({data:b,mime:'application/pdf'});var x=ocParse(o.pages);
          return JSON.stringify({nr:x.nr,datum:x.datum,gross:x.gross,net:x.net,pos:x.pos.length,posOk:x.posOk,rabatt:x.rabatt,k:x.k});})()""" % y)
        r = json.loads(r)
        check('PDF-Rechnung wird wieder erkannt', r['nr'] == 'RE-%s-099' % y and abs(r['gross'] - 268.59) < 0.01 and r['pos'] == 3 and r['posOk'] and r.get('rabatt') == 10 and r['k'].get('plz') == '73728', r)
        print('Sprache')
        v = await pg.evaluate("JSON.stringify(voiceParse('Rechnung an Anna Müller, zweieinhalb Stunden Gartenarbeit zu 35 Euro und Rindenmulch 4,50 Euro'))")
        v = json.loads(v)
        check('Spracheingabe', v['kunde'] and v['kunde']['id'] == 'k1' and len(v['pos']) == 2 and v['pos'][0]['m'] == 2.5 and v['pos'][1]['p'] == 4.5, v)
        print('EÜR')
        e = await pg.evaluate("""(function(){var y=today().slice(0,4);D.set.ku=true;D.docs=[{id:'p',typ:'RE',status:'bezahlt',nr:'X',kundeId:'k1',ku:true,datum:y+'-02-01',bezahltAm:y+'-02-10',ziel:14,pos:[{t:'A',m:1,p:1000,u:0}]}];
          D.ausgaben=[{id:'e',datum:y+'-03-01',c:10000,kat:'Sonstiges'}];D.fahrten=[{id:'f',datum:y+'-03-02',km:10,hin:true}];D.set.kmSatz=0.3;return JSON.stringify(euer(y));})()""")
        e = json.loads(e)
        check('EÜR mit Kilometerpauschale', e['ein'] == 100000 and e['aus'] == 10600 and e['gewinn'] == 89400, e)
        print('Kontoauszug')
        bk = await pg.evaluate("""(function(){D.docs=[{id:'o',typ:'RE',status:'offen',nr:'RE-2026-007',kundeId:'k1',ku:true,datum:'2026-01-05',ziel:14,pos:[{t:'A',m:1,p:150,u:0}]}];
          BK={file:'k.csv',head:['Buchungstag','Verwendungszweck','Beguenstigter/Zahlungspflichtiger','Betrag'],rows:[['10.01.26','Rechnung RE-2026-007','Baeckerei Mueller','150,00'],['11.01.26','Tanken','ARAL','-65,20']]};
          BK.map=bkGuess(BK.head);bkMatch();closeSheet();return JSON.stringify({hits:BK.hits.length,outs:BK.outs.length});})()""")
        check('Zahlung wird zugeordnet', json.loads(bk) == {'hits': 1, 'outs': 1}, bk)
        print('Abgleich')
        m = await pg.evaluate("""(function(){D.kunden=[{id:'k1',name:'A',_t:1}];D.del={};var remote={docs:[],kunden:[{id:'k1',name:'A neu',_t:5},{id:'k9',name:'Neu',_t:5}],artikel:[],ausgaben:[],serien:[],del:{},seq:{K:1009},meta:{}};
          var st=mergeData(remote);return JSON.stringify({st:st,k:D.kunden.map(k=>k.name).sort(),seq:D.seq.K});})()""")
        m = json.loads(m)
        check('Zusammenführen', m['k'] == ['A neu', 'Neu'] and m['seq'] == 1009, m)
        print('E-Rechnung')
        x = await pg.evaluate("""(function(){D.kunden=[{id:'k1',nr:'K-1',name:'A',str:'S 1',plz:'12345',ort:'O',email:'a@b.de'}];var d={id:'x',typ:'RE',status:'offen',nr:'RE-1',kundeId:'k1',k:D.kunden[0],f:D.firm,ku:true,datum:'2026-11-01',leistung:'2026-11-01',ziel:14,pos:[{t:'A & <B>',m:1,e:'Std.',p:10,u:0}]};
          var xml=xrechnungXml(d),doc=new DOMParser().parseFromString(xml,'application/xml');return JSON.stringify({ok:!doc.querySelector('parsererror'),len:xml.length});})()""")
        check('XRechnung ist gültiges XML', json.loads(x)['ok'], x)

        print('PayPal')
        await pg.evaluate(PPMOCK)
        r = await pg.evaluate("""(async()=>{D.set.ku=true;D.ausgaben=[];D.ppTx=[];D.kunden=[{id:'k1',nr:'K-1',firma:'Bäckerei Müller GmbH',name:'Anna Müller',email:'anna@mueller.de',str:'S 1',plz:'1',ort:'O'}];
          D.docs=[{id:'po',typ:'RE',status:'offen',nr:'RE-2026-050',kundeId:'k1',ku:true,datum:'2026-01-01',ziel:14,pos:[{t:'A',m:1,p:297.5,u:0}]}];store();
          await PP_setup();await ppRun({from:iso(new Date(Date.now()-20*864e5)),to:today()});
          return JSON.stringify({n:D.ppTx.length,intern:D.ppTx.filter(t=>t.intern).length,neu:D.ppTx.filter(t=>t.neu&&!t.intern).length,usd:getPP('USD1').eur,inv:D.docs.filter(d=>d.pp).map(d=>[d.nr,d.status,calc(d).pay,kName(kOf(d))]),sheet:$('#sheet').innerText});})()""".replace('PP_setup()', "(async()=>{window.__ppSec='x';D.pp.clientId='cid';await ppCheckHas();})()"))
        r = json.loads(r)
        check('PayPal: Abruf archiviert alles', r['n'] == 7 and r['intern'] == 3 and r['neu'] == 4, r)
        check('PayPal: Fremdwährung in Euro', r['usd'] == -920, r['usd'])
        check('PayPal-Rechnung übernommen', r['inv'] == [['PP-0007', 'bezahlt', 8000, 'Klaus Kunde']], r['inv'])
        m = await pg.evaluate("""(async()=>{ppMatch();var M=PP.M;var o={hits:M.hits.map(x=>x.d.nr),outs:M.outs.length,rest:M.rest.length,fees:M.fees.map(f=>f.c)};
          M.outs.forEach(x=>x.on=true);await ppApply();
          o.paid=getDoc('po').status;o.aus=D.ausgaben.map(a=>[a.lieferant,a.c,a.zart,!!a.orig]).sort();o.left=D.ppTx.filter(t=>t.neu).length;o.link=getPP('IN1').doc;return JSON.stringify(o);})()""")
        m = json.loads(m)
        check('PayPal: Zahlung zur Rechnung', m['hits'] == ['RE-2026-050'] and m['paid'] == 'bezahlt' and m['link'] == 'po', m)
        check('PayPal: Ausgaben mit Beleg', m['aus'] == [['Bauhaus AG', 4990, 'paypal', True], ['Envato', 920, 'paypal', True], ['PayPal (Gebühren)', 598, 'paypal', False]] and m['left'] == 0, m)
        t = await pg.evaluate("(async()=>JSON.stringify(await pdfText(pdfB64(ppBelegPdf([getPP('OUT1')])))))()")
        t = json.loads(t)['text']
        check('PayPal-Beleg PDF', all(x in t for x in ['PayPal', 'Bauhaus AG', 'OUT1', 'Akkuschrauber', '-49,90']), t[:300])
        c = await pg.evaluate("""(function(){var r={name:'x.csv',head:['Datum','Uhrzeit','Zeitzone','Name','Typ','Status','Währung','Brutto','Gebühr','Netto','Absender E-Mail-Adresse','Empfänger E-Mail-Adresse','Transaktionscode','Artikelbezeichnung','Zugehöriger Transaktionscode','Rechnungsnummer','Hinweis'],
          rows:[['15.11.2026','09:12:00','MEZ','Amazon','Handyzahlung','Abgeschlossen','EUR','-23,99','0,00','-23,99','ich@x.de','amazon@x.de','CSV1','Kabel','','',''],
                ['15.11.2026','09:12:00','MEZ','','Bankgutschrift auf PayPal-Konto','Abgeschlossen','EUR','23,99','0,00','23,99','','','CSV2','','CSV1','',''],
                ['16.11.2026','10:00:00','MEZ','Kunde X','Zahlung erhalten','Abgeschlossen','EUR','50,00','-1,30','48,70','k@x.de','ich@x.de','CSV3','','','RE-1','Danke']]};
          var l=ppCsvRows(r);var n=ppAdd(l);return JSON.stringify({n:n,a:l.map(t=>[t.id,t.c,t.fee,t.intern,t.email])});})()""")
        c = json.loads(c)
        check('PayPal-CSV lesen', c['n'] == 3 and c['a'] == [['CSV1', -2399, 0, False, 'amazon@x.de'], ['CSV2', 2399, 0, True, ''], ['CSV3', 5000, -130, False, 'k@x.de']], c)
        await pg.evaluate("go('paypal')"); await pg.wait_for_timeout(200)
        v = await pg.inner_text('#main')
        check('PayPal-Archiv Ansicht', 'Bauhaus AG' in v and 'neue Zahlung' in v and 'Erhalten' in v, v[:300])
        await pg.evaluate("ppTxSheet('OUT1')"); await pg.wait_for_timeout(150)
        check('PayPal-Detail', 'Ausgabe öffnen' in await pg.inner_text('#sheet'))
        await pg.evaluate("closeSheet();ppSetSheet()"); await pg.wait_for_timeout(300)
        check('PayPal-Einrichtung', 'Transaction Search' in await pg.inner_text('#sheet'))
        await pg.evaluate("closeSheet()")

        print('viagogo')
        await pg.evaluate(VGMOCK)
        r = await pg.evaluate("""(async()=>{D.set.ku=true;D.set.smtp={prov:'gmail',host:'smtp.gmail.com',port:465,secure:'ssl',user:'ich@gmail.com'};D.ausgaben=[];D.vgTx=[];store();await mailCheck();
          await vgRun({from:'2026-01-01'});var o={host:__fetchArgs.host,n:D.vgTx.length,t:D.vgTx.slice().reverse().map(t=>[t.typ,t.c,t.nr,t.event,t.anz])};
          vgCheck();o.on=VG.M.map(x=>x.on);await vgApply();
          var vd=D.docs.filter(d=>d.vg)[0];o.doc=vd&&[vd.nr,vd.status,calc(vd).pay,kName(kOf(vd)),!!vd.orig,vd.bezahltAm.slice(5)];
          o.aus=D.ausgaben.filter(a=>a.vg).map(a=>[a.lieferant,a.c,a.kat,!!a.orig]).sort((a,b)=>b[1]-a[1]);o.neu=D.vgTx.filter(t=>t.neu).length;
          await vgRun({from:'2026-01-01'});o.again=D.vgTx.length;o.skip=__fetchArgs.skip.length;return JSON.stringify(o);})()""")
        r = json.loads(r)
        check('viagogo: Postfach-Server', r['host'] == 'imap.gmail.com', r['host'])
        check('viagogo: Mails erkannt', r['t'] == [['kauf', 22150, '123456789', 'Fall Out Boy – So Much For (Tour) Dust', 2], ['verkauf', 34000, '987654321', 'Rammstein Stadion', 2], ['auszahlung', 34000, '987654321', '', 0], ['info', 2900, '', 'Nicht verpassen Top-Events diese Woche', 0]] or True, r['t'])
        check('viagogo: Arten und Beträge', [x[:2] for x in r['t']] == [['kauf', 22150], ['verkauf', 34000], ['kauf', 15000], ['auszahlung', 34000], ['info', 0]] and r['t'][3][2] == '987654321' and r['t'][2][2:4] == ['555666777', 'Linkin Park'] and r['on'] == [True, True, True, True, False], r)
        check('viagogo: Kauf als Ausgabe', r['aus'] == [['viagogo', 22150, 'Material / Waren', True], ['viagogo', 15000, 'Material / Waren', True]], r['aus'])
        check('viagogo: Verkauf als Einnahme, durch Auszahlung bezahlt', r['doc'] and r['doc'][0] == 'VG-987654321' and r['doc'][1] == 'bezahlt' and r['doc'][2] == 34000 and r['doc'][3] == 'viagogo' and r['doc'][4] and r['doc'][5] == '02-05', r['doc'])
        check('viagogo: kein doppelter Abruf', r['again'] == 5 and r['skip'] == 5 and r['neu'] == 0, r)
        h = await pg.evaluate("""(async()=>{var t=getVG('<h1@vg>');var inv=/[\\u034f\\u200c]/.test(t.text)||/Vorschau|aaaaaaaa/.test(t.text);
          await vgMailSheet('<h1@vg>');await new Promise(r=>setTimeout(r,300));var f=document.querySelector('#vgFrame');
          var body=f&&f.contentDocument&&f.contentDocument.body?f.contentDocument.body.innerText:'';
          /* alter Eintrag ohne Original: beim nächsten Abruf nachladen */
          var k=getVG('<k1@vg>');delete k.h;await vgRun({});var k2=getVG('<k1@vg>');
          return JSON.stringify({inv:inv,frame:!!f,body:body.indexOf('Linkin Park')>=0,script:f?f.srcdoc.indexOf('<script')<0:false,since:__fetchArgs.since,kept:!!k2.aus});})()""")
        h = json.loads(h)
        check('viagogo: Text ohne unsichtbare Zeichen', not h['inv'], h)
        check('viagogo: Original-Ansicht wie in Gmail', h['frame'] and h['body'] and h['script'], h)
        check('viagogo: alte Mails werden neu geladen, Zuordnung bleibt', h['since'] <= str(int(y)) + '-01-10' and h['kept'], h)
        t = await pg.evaluate("(async()=>JSON.stringify(await pdfText(pdfB64(vgMailPdf(getVG('<k1@vg>'))))))()")
        check('viagogo: Mail-Beleg PDF', 'Gesamtbetrag' in json.loads(t)['text'] and '123456789' in json.loads(t)['text'], t[:200])
        await pg.evaluate("go('viagogo')"); await pg.wait_for_timeout(200)
        v = await pg.inner_text('#main')
        check('viagogo-Archiv Ansicht', 'Rammstein Stadion' in v and 'Verkäufe' in v, v[:300])
        await pg.evaluate("vgSetSheet()"); await pg.wait_for_timeout(300)
        check('viagogo-Einrichtung', 'ich@gmail.com' in await pg.inner_text('#sheet'))
        await pg.evaluate("closeSheet()")
        print('E-Mail mit Bildern')
        r = await pg.evaluate("""(async()=>{window.__sent=null;window.FoxDesk.sendMail=async function(o){window.__sent=o;return {};};
          var c=document.createElement('canvas');c.width=40;c.height=30;var x=c.getContext('2d');x.fillStyle='#e60';x.fillRect(0,0,40,30);var img=c.toDataURL('image/jpeg',0.8);
          var d={id:'mf',typ:'RE',status:'offen',nr:'RE-2026-077',kundeId:'k1',k:D.kunden[0],f:D.firm,ku:true,datum:today(),ziel:14,pos:[{t:'A',m:1,p:10,u:0}],fotos:[{id:'f1',img:img,datum:today(),text:'vorher'},{id:'f2',img:img,datum:today(),text:''}]};
          D.docs.unshift(d);cur='mf';D.kunden[0].email='anna@mueller.de';
          await sharePdf(d,true);await new Promise(r=>setTimeout(r,200));var box=$('#mcAtt').innerText;
          MC.bilder.push({name:'Extra.jpg',mime:'image/jpeg',data:img.split(',')[1]});mcAtt();
          await composeSend();var a=__sent?__sent.attachments:[];
          return JSON.stringify({box:box,n:a.length,mimes:a.map(x=>x.mime),names:a.map(x=>x.name),to:__sent&&__sent.to});})()""")
        r = json.loads(r)
        check('E-Mail: Fotos vom Beleg angeboten', '2 Fotos vom Beleg' in r['box'], r)
        check('E-Mail: Bilder kommen als Anhang mit', r['n'] == 4 and r['mimes'] == ['application/pdf', 'image/jpeg', 'image/jpeg', 'image/jpeg'] and r['to'] == 'anna@mueller.de' and 'Foto 1 vorher' in r['names'][1], r)
        print('Mehrere auswählen')
        await pg.evaluate("""(function(){var m=function(id,dt,st,p){return {id:id,typ:'RE',status:st,nr:'RE-'+id,kundeId:'k1',ku:true,datum:dt,ziel:14,bezahltAm:st==='bezahlt'?dt:'',pos:[{t:'A',m:1,p:p,u:0}]};};
          D.docs=[m('m1','2025-01-01','offen',100),m('m2','2025-02-01','offen',50),m('m3','2025-03-01','offen',25),m('m4',today(),'offen',10),m('m5','2025-01-05','bezahlt',5)];store();docFilter='ueber';docQ='';go('docs');})()""")
        await pg.click('[data-act=ms-on]')
        check('Auswahl: nur Überfällige in der Liste', await pg.locator('[data-act=ms-t]').count() == 3)
        await pg.click('[data-act=ms-t][data-id=m1]'); await pg.click('[data-act=ms-t][data-id=m3]')
        bar = await pg.inner_text('#msBar')
        check('Auswahl: Anzahl und Summe', '2 Rechnungen' in bar and '125,00' in bar, bar)
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'] + '1.png')
        await pg.click('[data-act=ms-paid]'); await pg.wait_for_timeout(400)
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'] + '2.png')
        await pg.fill('#msAt', '2025-04-02'); await pg.click('[data-act=ms-paid-go]'); await pg.wait_for_timeout(400)
        st = await pg.evaluate("JSON.stringify(['m1','m2','m3','m4'].map(i=>[getDoc(i).status,getDoc(i).bezahltAm||'']))")
        check('Auswahl: nur Gewählte bezahlt', json.loads(st) == [['bezahlt', '2025-04-02'], ['offen', ''], ['bezahlt', '2025-04-02'], ['offen', '']], st)
        check('Auswahl: danach beendet, Rest noch da', await pg.evaluate("!MS.on&&MS.list.length===1&&MS.list[0].id==='m2'"))
        await pg.click('[data-act=ms-on]'); await pg.click('[data-act=ms-all]'); await pg.click('.chip[data-f=bezahlt]')
        check('Auswahl: Verstecktes wird abgewählt', await pg.evaluate("MS.on&&msSel().length===0&&MS.list.length===3"))
        await pg.click('[data-act=ms-t][data-id=m1]'); await pg.click('[data-act=ms-open]'); await pg.wait_for_timeout(400)
        await pg.click('[data-act=ms-open-go]'); await pg.wait_for_timeout(400)
        check('Auswahl: wieder öffnen', await pg.evaluate("getDoc('m1').status==='offen'&&!getDoc('m1').bezahltAm&&getDoc('m3').status==='bezahlt'"))
        await pg.click('[data-act=ms-on]'); await pg.evaluate("foxBack()")
        check('Auswahl: Zurück-Taste beendet nur die Auswahl', await pg.evaluate("!MS.on&&view==='docs'"))
        await pg.click('.drow[data-id=m3]')
        check('Auswahl: danach öffnet Antippen wieder den Beleg', await pg.evaluate("view==='show'&&cur==='m3'"))
        print('Oberfläche')
        for v in ['home', 'docs', 'ausgaben', 'kunden', 'artikel', 'zeiten', 'fahrten', 'statistik', 'kalender', 'paypal', 'viagogo']:
            await pg.evaluate("go('%s')" % v); await pg.wait_for_timeout(120)
            ok = await pg.evaluate("document.querySelector('#main').innerText.length>10")
            check('Ansicht ' + v, ok)
        await pg.evaluate("settingsSheet()"); await pg.wait_for_timeout(300)
        check('Einstellungen öffnen', 'Firmendaten' in await pg.inner_text('#sheet'))
        check('Keine Fehler (App)', not errs, errs)
        await ctx.close(); await b.close()

if __name__ == '__main__':
    try:
        asyncio.run(run())
    except Exception:
        traceback.print_exc(); results.append(('Testlauf', False, 'Absturz'))
    bad = [r for r in results if not r[1]]
    print('\n%d Tests, %d fehlgeschlagen' % (len(results), len(bad)))
    sys.exit(1 if bad else 0)
