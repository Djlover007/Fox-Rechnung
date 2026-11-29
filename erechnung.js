'use strict';
/* ================= E-Rechnung: XRechnung 3.0 (UN/CEFACT CII, EN 16931) =================
   xrechnungXml(d) erzeugt das XML. Als Datei verschicken oder ins PDF einbetten (ZUGFeRD-Stil,
   Anhang „factur-x.xml“). Geprüft in GitHub Actions mit dem offiziellen KoSIT-Validator. */
var UNIT={'stück':'H87','stk':'H87','stk.':'H87','st':'H87','st.':'H87','std':'HUR','std.':'HUR','stunde':'HUR','stunden':'HUR','h':'HUR','tag':'DAY','tage':'DAY','km':'KMT','m':'MTR','m²':'MTK','m2':'MTK','qm':'MTK','m³':'MTQ','kg':'KGM','t':'TNE','l':'LTR','monat':'MON','monate':'MON','woche':'WEE','pauschal':'LS','pausch.':'LS','psch':'LS'};
function unitCode(e){return UNIT[String(e||'').trim().toLowerCase()]||'C62';}
function xe(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function xd(iso){return String(iso||'').replace(/-/g,'');}
function amt(c){var neg=c<0;c=Math.abs(Math.round(c));return (neg?'-':'')+Math.floor(c/100)+'.'+pad(c%100,2);}
function qty(n){return String(Math.round((+n||0)*10000)/10000);}
function price(p){return String(Math.round(Math.abs(+p||0)*10000)/10000);}
function country(k){var l=String((k&&k.land)||'').trim().toLowerCase();if(!l||/^(de|deutschland|germany)$/.test(l))return 'DE';if(/^(at|österreich|oesterreich|austria)$/.test(l))return 'AT';if(/^(ch|schweiz|switzerland)$/.test(l))return 'CH';if(/^[a-z]{2}$/.test(l))return l.toUpperCase();return 'DE';}
function erChecks(d){
  var F=d.f||D.firm,k=kOf(d)||{},m=[];
  if(!F.inhaber&&!F.name)m.push('Name in den Firmendaten');
  if(!F.tel)m.push('deine Telefonnummer (Firmendaten)');
  if(!F.email)m.push('deine E-Mail-Adresse (Firmendaten)');
  if(!F.stnr&&!F.ustid)m.push('Steuernummer oder USt-IdNr.');
  if(d.typ==='RE'&&!F.iban)m.push('deine IBAN (Bankverbindung)');
  if(!k.email)m.push('die E-Mail-Adresse des Kunden');
  if(!k.str||!k.plz||!k.ort)m.push('die vollständige Adresse des Kunden');
  return m;
}
function xrechnungXml(d){
  var F=d.f||D.firm,k=kOf(d)||{},c=calc(d),ku=c.ku,credit=d.typ==='ST';
  var sg=credit?-1:1;
  var type=credit?'381':(d.abschlag?'326':'380');
  var cat=function(r){return ku?'E':(+r>0?'S':'Z');};
  var x='<?xml version="1.0" encoding="UTF-8"?>\n<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">\n';
  x+='<rsm:ExchangedDocumentContext><ram:BusinessProcessSpecifiedDocumentContextParameter><ram:ID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</ram:ID></ram:BusinessProcessSpecifiedDocumentContextParameter>'+
     '<ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>\n';
  x+='<rsm:ExchangedDocument><ram:ID>'+xe(d.nr)+'</ram:ID><ram:TypeCode>'+type+'</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">'+xd(d.datum)+'</udt:DateTimeString></ram:IssueDateTime>';
  var notes=[];if(d.betreff)notes.push(d.betreff);if(d.intro)notes.push(d.intro);if(ku)notes.push('Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmerregelung).');if(d.outro)notes.push(d.outro);
  notes.forEach(function(n){x+='<ram:IncludedNote><ram:Content>'+xe(n)+'</ram:Content></ram:IncludedNote>';});
  x+='</rsm:ExchangedDocument>\n<rsm:SupplyChainTradeTransaction>\n';
  /* Positionen */
  d.pos.forEach(function(p,i){
    var lc=lineC(p)*sg,pr=Math.abs(+p.p||0),q=(+p.m||0);
    if(lc<0){q=-q;}
    x+='<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>'+(i+1)+'</ram:LineID></ram:AssociatedDocumentLineDocument>'+
      '<ram:SpecifiedTradeProduct><ram:Name>'+xe(p.t||'Leistung')+'</ram:Name>'+(p.d?'<ram:Description>'+xe(p.d)+'</ram:Description>':'')+'</ram:SpecifiedTradeProduct>'+
      '<ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>'+price(pr)+'</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement>'+
      '<ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="'+unitCode(p.e)+'">'+qty(q)+'</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>'+
      '<ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>'+cat(p.u)+'</ram:CategoryCode><ram:RateApplicablePercent>'+(ku?0:(+p.u||0))+'</ram:RateApplicablePercent></ram:ApplicableTradeTax>'+
      '<ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>'+amt(lc)+'</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>\n';
  });
  /* Verkäufer / Käufer */
  var buyerRef=k.leitweg||k.nr||kName(k)||'-';
  x+='<ram:ApplicableHeaderTradeAgreement><ram:BuyerReference>'+xe(buyerRef)+'</ram:BuyerReference>';
  x+='<ram:SellerTradeParty>'+(!F.ustid?'<ram:ID>'+xe(F.stnr||F.email||F.name)+'</ram:ID>':'')+'<ram:Name>'+xe(F.name||F.inhaber)+'</ram:Name>'+
    '<ram:DefinedTradeContact><ram:PersonName>'+xe(F.inhaber||F.name)+'</ram:PersonName><ram:TelephoneUniversalCommunication><ram:CompleteNumber>'+xe(F.tel||'')+'</ram:CompleteNumber></ram:TelephoneUniversalCommunication><ram:EmailURIUniversalCommunication><ram:URIID>'+xe(F.email||'')+'</ram:URIID></ram:EmailURIUniversalCommunication></ram:DefinedTradeContact>'+
    '<ram:PostalTradeAddress><ram:PostcodeCode>'+xe(F.plz)+'</ram:PostcodeCode><ram:LineOne>'+xe(F.str)+'</ram:LineOne><ram:CityName>'+xe(F.ort)+'</ram:CityName><ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>'+
    '<ram:URIUniversalCommunication><ram:URIID schemeID="EM">'+xe(F.email||'')+'</ram:URIID></ram:URIUniversalCommunication>'+
    (F.stnr?'<ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">'+xe(F.stnr)+'</ram:ID></ram:SpecifiedTaxRegistration>':'')+
    (F.ustid?'<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">'+xe(String(F.ustid).replace(/\s+/g,''))+'</ram:ID></ram:SpecifiedTaxRegistration>':'')+'</ram:SellerTradeParty>';
  x+='<ram:BuyerTradeParty>'+(k.nr?'<ram:ID>'+xe(k.nr)+'</ram:ID>':'')+'<ram:Name>'+xe(kName(k))+'</ram:Name>'+
    (k.firma&&k.name?'<ram:DefinedTradeContact><ram:PersonName>'+xe(k.name)+'</ram:PersonName></ram:DefinedTradeContact>':'')+
    '<ram:PostalTradeAddress><ram:PostcodeCode>'+xe(k.plz)+'</ram:PostcodeCode><ram:LineOne>'+xe(k.str)+'</ram:LineOne><ram:CityName>'+xe(k.ort)+'</ram:CityName><ram:CountryID>'+country(k)+'</ram:CountryID></ram:PostalTradeAddress>'+
    '<ram:URIUniversalCommunication><ram:URIID schemeID="EM">'+xe(k.email||'')+'</ram:URIID></ram:URIUniversalCommunication>'+
    (k.ustid?'<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">'+xe(String(k.ustid).replace(/\s+/g,''))+'</ram:ID></ram:SpecifiedTaxRegistration>':'')+'</ram:BuyerTradeParty></ram:ApplicableHeaderTradeAgreement>\n';
  /* Lieferung */
  x+='<ram:ApplicableHeaderTradeDelivery><ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">'+xd(d.leistung||d.datum)+'</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent></ram:ApplicableHeaderTradeDelivery>\n';
  /* Abrechnung */
  x+='<ram:ApplicableHeaderTradeSettlement><ram:PaymentReference>'+xe(d.nr)+'</ram:PaymentReference><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>';
  if(F.iban&&!credit)x+='<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>'+xe(String(F.iban).replace(/\s+/g,''))+'</ram:IBANID><ram:AccountName>'+xe(F.kontoinhaber||F.name)+'</ram:AccountName></ram:PayeePartyCreditorFinancialAccount>'+
    (F.bic?'<ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>'+xe(String(F.bic).replace(/\s+/g,''))+'</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution>':'')+'</ram:SpecifiedTradeSettlementPaymentMeans>';
  else x+='<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>1</ram:TypeCode></ram:SpecifiedTradeSettlementPaymentMeans>';
  /* Steuergruppen (je Satz; bei Kleinunternehmer eine Gruppe „E“) */
  var groups=c.ku?[{r:0,base:c.net,tax:0}]:c.groups;
  groups.forEach(function(g){
    x+='<ram:ApplicableTradeTax><ram:CalculatedAmount>'+amt(g.tax*sg)+'</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode>'+(ku?'<ram:ExemptionReason>Kleinunternehmer gemäß § 19 UStG</ram:ExemptionReason>':'')+
      '<ram:BasisAmount>'+amt(g.base*sg)+'</ram:BasisAmount><ram:CategoryCode>'+cat(g.r)+'</ram:CategoryCode>'+'<ram:RateApplicablePercent>'+g.r+'</ram:RateApplicablePercent></ram:ApplicableTradeTax>';
  });
  if(d.leistungBis&&d.leistungBis!==d.leistung)x+='<ram:BillingSpecifiedPeriod><ram:StartDateTime><udt:DateTimeString format="102">'+xd(d.leistung)+'</udt:DateTimeString></ram:StartDateTime><ram:EndDateTime><udt:DateTimeString format="102">'+xd(d.leistungBis)+'</udt:DateTimeString></ram:EndDateTime></ram:BillingSpecifiedPeriod>';
  /* Rabatt je Steuersatz */
  if(c.disc){
    var byR={};d.pos.forEach(function(p){var r=ku?0:(+p.u||0);byR[r]=(byR[r]||0)+lineC(p);});
    Object.keys(byR).sort(function(a,b){return b-a;}).forEach(function(r){var dr=Math.round(byR[r]*c.rb/100);if(!dr)return;
      x+='<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator><ram:CalculationPercent>'+c.rb+'</ram:CalculationPercent><ram:BasisAmount>'+amt(byR[r]*sg)+'</ram:BasisAmount><ram:ActualAmount>'+amt(dr*sg)+'</ram:ActualAmount><ram:Reason>Rabatt</ram:Reason>'+
        '<ram:CategoryTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>'+cat(r)+'</ram:CategoryCode><ram:RateApplicablePercent>'+(ku?0:+r)+'</ram:RateApplicablePercent></ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>';});
  }
  /* Zahlungsbedingungen */
  if(!credit){
    var sk=skontoInfo(d),desc=(+d.ziel?'Zahlbar bis '+dDE(due(d))+' ohne Abzug.':'Zahlbar sofort ohne Abzug.');
    if(sk)desc='#SKONTO#TAGE='+sk.tage+'#PROZENT='+Number(sk.p).toFixed(2)+'#\n'+desc;
    x+='<ram:SpecifiedTradePaymentTerms><ram:Description>'+xe(desc)+'</ram:Description><ram:DueDateDateTime><udt:DateTimeString format="102">'+xd(due(d))+'</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>';
  }
  var abG=c.gross-c.pay;
  x+='<ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>'+amt(c.sub*sg)+'</ram:LineTotalAmount>'+(c.disc?'<ram:AllowanceTotalAmount>'+amt(c.disc*sg)+'</ram:AllowanceTotalAmount>':'')+
    '<ram:TaxBasisTotalAmount>'+amt(c.net*sg)+'</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">'+amt(c.tax*sg)+'</ram:TaxTotalAmount><ram:GrandTotalAmount>'+amt(c.gross*sg)+'</ram:GrandTotalAmount>'+
    (abG?'<ram:TotalPrepaidAmount>'+amt(abG*sg)+'</ram:TotalPrepaidAmount>':'')+'<ram:DuePayableAmount>'+amt(c.pay*sg)+'</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>';
  /* Bezug: Storno → Original, Schlussrechnung → Abschläge */
  var refs=[];if(credit&&d.ref)refs.push([d.ref,d.refDatum]);(d.abz||[]).forEach(function(a){refs.push([a.nr,a.datum]);});
  refs.forEach(function(r){x+='<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>'+xe(r[0])+'</ram:IssuerAssignedID>'+(r[1]?'<ram:FormattedIssueDateTime><qdt:DateTimeString format="102">'+xd(r[1])+'</qdt:DateTimeString></ram:FormattedIssueDateTime>':'')+'</ram:InvoiceReferencedDocument>';});
  x+='</ram:ApplicableHeaderTradeSettlement>\n</rsm:SupplyChainTradeTransaction>\n</rsm:CrossIndustryInvoice>\n';
  return x;
}

/* ---------- PDF mit eingebetteter E-Rechnung ---------- */
function loadPdfLib(){return new Promise(function(res,rej){if(window.PDFLib)return res();var s=document.createElement('script');s.src='pdflib.js';s.onload=function(){res();};s.onerror=function(){rej(new Error('PDF-Werkzeug fehlt'));};document.head.appendChild(s);});}
function b64ToBytes(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;}
function bytesToB64(u){var s='',ch=0x8000;for(var i=0;i<u.length;i+=ch)s+=String.fromCharCode.apply(null,u.subarray(i,i+ch));return btoa(s);}
async function hybridPdfB64(d){
  await loadPdfLib();
  var pdf=await PDFLib.PDFDocument.load(b64ToBytes(pdfB64(makePdf(d))));
  var xml=new TextEncoder().encode(xrechnungXml(d));
  await pdf.attach(xml,'factur-x.xml',{mimeType:'text/xml',description:'E-Rechnung (XRechnung 3.0 / EN 16931)',creationDate:new Date(),modificationDate:new Date(),afRelationship:PDFLib.AFRelationship.Alternative});
  pdf.setSubject('E-Rechnung '+d.nr);pdf.setProducer('Fox Rechnung');
  return bytesToB64(await pdf.save());
}
function erSheet(d){
  var miss=erChecks(d);
  var h='<h3>E-Rechnung</h3><div class="srow"><small style="color:var(--fg)">Eine E-Rechnung enthält alle Angaben als maschinenlesbare Datei (XRechnung, EN 16931). Firmen können sie automatisch verbuchen.</small>'+
    (D.set.ku||kuOf(d)?'<small>Als Kleinunternehmer musst du keine E-Rechnungen ausstellen – nur wenn dein Kunde sie möchte.</small>':'')+'</div>';
  if(miss.length)h+='<div class="note bad">Dafür fehlt noch: '+esc(miss.join(', '))+'.</div><div class="g2"><button class="btn sm" data-act="set-firm">Firmendaten</button>'+(d.kundeId?'<button class="btn sm" data-act="kunde" data-id="'+d.kundeId+'">Kunde</button>':'')+'</div>';
  else h+='<div class="srow"><b>PDF mit eingebetteter E-Rechnung</b><small>Sieht aus wie immer, enthält zusätzlich die XRechnung (ZUGFeRD-Art). Für die meisten Firmen ideal.</small>'+
    '<div class="g2"><button class="btn sm" data-act="er-mail">'+ic('mail')+'Per E-Mail</button><button class="btn sm" data-act="er-save">'+ic('down')+'Speichern</button></div></div>'+
    '<div class="srow"><b>Nur XRechnung (XML)</b><small>Für Behörden und Firmen, die ausdrücklich XRechnung verlangen.</small><div class="g2"><button class="btn sm" data-act="er-xml">'+ic('share')+'Senden</button><button class="btn sm" data-act="er-xmlsave">'+ic('down')+'Speichern</button></div></div>'+
    '<div class="srow line"><div><b>Immer als E-Rechnung</b><br><small>„Per E-Mail“ schickt bei diesem Kunden automatisch die E-Rechnung</small></div><input type="checkbox" class="sw" id="swEr"'+((kOf(d)||{}).erech?' checked':'')+'></div>';
  openSheet(h);
  var sw=$('#swEr');if(sw)sw.addEventListener('change',function(){var k=getK(d.kundeId);if(k){k.erech=sw.checked;if(d.k)d.k.erech=sw.checked;store();toast(sw.checked?'Dieser Kunde bekommt E-Rechnungen.':'Wieder normale PDFs.');}});
}
async function erSend(d,how){
  try{
    var name=fileName(d,''),k=kOf(d)||{},F=d.f||D.firm;
    if(how==='xml'||how==='xmlsave'){
      var xb=b64utf8(xrechnungXml(d)),xn=name.replace(/\.pdf$/,'')+' XRechnung.xml';
      if(!R){webDownload(xb,xn,'application/xml');return;}
      if(how==='xml')await R.share({data:xb,name:xn,mime:'application/xml',subject:docName(d)+' '+d.nr,text:mailText(d),email:k.email||'',title:'Senden mit'});
      else{var r=await R.saveFile({data:xb,name:xn,mime:'application/xml',folder:yearOf(d)});toast('Gespeichert: '+(r.path||xn),5000);}
      return;
    }
    toast('E-Rechnung wird erstellt …',2000);
    var b=await hybridPdfB64(d);
    if(!R){webDownload(b,name,'application/pdf');return;}
    if(how==='mail')await R.share({data:b,name:name,mime:'application/pdf',subject:docName(d)+' '+d.nr+(F.name?' – '+F.name:''),text:mailText(d),email:k.email||'',title:'E-Mail-App wählen'});
    else{var r2=await R.saveFile({data:b,name:name,mime:'application/pdf',folder:yearOf(d)});toast('Gespeichert: '+(r2.path||name),5000);}
  }catch(e){toast('E-Rechnung fehlgeschlagen: '+errText(e).slice(0,150),6000);}
}
/* „Per E-Mail“ bei Kunden mit E-Rechnung automatisch als E-Rechnung */
(function(){
  if(typeof sharePdf!=='function')return;
  var orig=sharePdf;
  window.sharePdf=sharePdf=async function(d,email,mode){
    var k=kOf(d)||{};
    if(email&&!mode&&k.erech&&(d.typ==='RE'||d.typ==='ST')&&d.status!=='entwurf'&&!erChecks(d).length)return erSend(d,'mail');
    return orig(d,email,mode);
  };
})();
if(window.extraActs){var _ea=window.extraActs;window.extraActs=function(d){var h=_ea(d);if((d.typ==='RE'||d.typ==='ST')&&!d.alt&&d.status!=='entwurf')h='<button class="btn" data-act="erech">'+ic('doc')+'E-Rechnung</button>'+h;return h;};}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-act]');if(!b)return;
  var d=cur?getDoc(cur):null;if(!d)return;
  switch(b.dataset.act){
    case 'erech':erSheet(d);break;
    case 'er-mail':erSend(d,'mail');break;
    case 'er-save':erSend(d,'save');break;
    case 'er-xml':erSend(d,'xml');break;
    case 'er-xmlsave':erSend(d,'xmlsave');break;
  }
});
