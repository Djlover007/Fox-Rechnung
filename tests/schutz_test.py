# Tests für Schutz (Sicherung, PC-Sperre, Lizenz) und die App „Fox Lizenz“.
# Aufruf: python tests/schutz_test.py
import asyncio, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import app_test as T
from playwright.async_api import async_playwright
PRE = T.DESK + """;(function(){var S={},F=window.FoxDesk;window.__saved=[];
F.saveFile=async function(o){window.__saved.push(o);return {uri:'',path:o.name}};F.share=async function(o){window.__shared=o;};
F.bakPwGet=async()=>({pw:S.pw||''});F.bakPwSet=async o=>{S.pw=o.pw};F.oldBackups=async o=>{var n=S.del?0:3;if(o.del)S.del=1;return {n:n}};
F.deviceId=async()=>({id:'win-test-1'});F.lockHas=async()=>({has:!!localStorage.__l});F.lockSet=async p=>{if(p)localStorage.__l=p;else delete localStorage.__l};F.lockCheck=async p=>({ok:p===localStorage.__l});})();"""
import re
async def ohne_code(ctx):
    # Der echte Code gehört zum Passwort des Besitzers, die Tests nutzen ein eigenes
    async def h(route):
        r = await route.fetch(); t = await r.text()
        await route.fulfill(response=r, body=re.sub(r"((?:FOX_PUB|OFFIZIELL)=)'FOXP[^']*'", r"\1''", t))
    for u in ('**/schutz.js', '**/fox.bundle.js', '**/lizenz/app/index.html'): await ctx.route(u, h)
PW = 'vier bunte Lampen im Regen'

async def run():
    c = T.check; url = T.serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=T.CHROME, args=['--no-sandbox'])
        print('Sicherung')
        ctx, pg, errs = await T.newpage(b, url, desk=False, pre=PRE)
        c('Echte Version: ohne Schlüssel gesperrt', await pg.locator('#licScr').count() == 1)
        await ohne_code(ctx); await pg.reload(); await pg.wait_for_function('window.__FR_BOOTED===true'); await pg.wait_for_timeout(400); await pg.evaluate(T.MK); await pg.evaluate(T.SETUP)
        await pg.evaluate("autoBackup(false)")
        c('Ohne Passwort keine lesbare Sicherung', await pg.evaluate("__saved.length") == 0)
        await pg.evaluate("bakPwSheet()"); await pg.fill('#bkP', 'geheim-123'); await pg.fill('#bkP2', 'geheim-123'); await pg.click('[data-act=bkpw-go]')
        await pg.wait_for_selector('[data-act=bkold-del]')
        r = await pg.evaluate("(async()=>{var t=decodeURIComponent(escape(atob(__saved[0].data)));var j=JSON.parse(t);var d=await decryptData(j,'geheim-123');return {n:__saved.length,name:__saved[0].name,klar:t.indexOf('Anna')>=0,k:d.kunden.length}})()")
        c('Sicherung verschlüsselt und wieder lesbar', r['n'] == 1 and 'verschl' in r['name'] and not r['klar'] and r['k'] == 2, r)
        await pg.click('[data-act=bkold-del]'); await pg.wait_for_timeout(200)
        c('Alte Sicherungen erst nach Rückfrage gelöscht', '3 alte' in await pg.inner_text('#toast'))
        print('PC-Sperre')
        await pg.evaluate("pcSheet()"); await pg.fill('#pc1', 'pc-pass'); await pg.fill('#pc2', 'pc-pass'); await pg.click('[data-act=pc-save]'); await pg.wait_for_timeout(200)
        await pg.evaluate("FoxStore.flushed()"); await pg.reload(); await pg.wait_for_selector('#pcP')
        await pg.fill('#pcP', 'falsch'); await pg.click('[data-act=pc-unlock]'); await pg.wait_for_timeout(200)
        c('Falsches PC-Passwort bleibt gesperrt', await pg.locator('#lockScr').count() == 1)
        print('Fox Lizenz')
        lc = await b.new_context(viewport={'width': 390, 'height': 844}); await ohne_code(lc); lz = await lc.new_page(); le = []; lz.on('pageerror', lambda e: le.append(str(e)))
        await lz.goto(url.replace('index.html', 'lizenz/app/index.html'))
        if os.environ.get('SHOT'): await lz.screenshot(path=os.environ['SHOT'] + 'l1.png')
        await lz.fill('#p1', 'kurz'); await lz.fill('#p2', 'kurz'); await lz.click('#go')
        c('Zu kurzes Passwort abgelehnt', await lz.locator('#go').count() == 1)
        await lz.fill('#p1', PW); await lz.fill('#p2', PW); await lz.click('#go'); await lz.wait_for_selector('#mk')
        pub = await lz.input_value('#pb')
        # PC-Sperre mit dem Fox-Passwort zurücksetzen
        await pg.evaluate("p=>{FOX_PUB=p}", pub); await pg.fill('#pcP', PW); await pg.click('[data-act=pc-unlock]'); await pg.wait_for_selector('#lockScr', state='detached')
        c('Vergessenes PC-Passwort: Fox-Passwort öffnet', await pg.evaluate("!localStorage.__l&&!locked"))
        print('Lizenz')
        dev = await pg.evaluate("licDevice()"); await pg.evaluate("licGate()")
        c('Ohne Schlüssel gesperrt', await pg.locator('#licScr').count() == 1 and dev in await pg.inner_text('#licScr'))
        if os.environ.get('SHOT'): await pg.screenshot(path=os.environ['SHOT'] + 'l2.png')
        await pg.click('#licScr [data-act=enc-share]'); await pg.fill('#encP', 'abcdef'); await pg.fill('#encP2', 'abcdef'); await pg.wait_for_timeout(350); await pg.click('[data-act=enc-go]'); await pg.wait_for_timeout(600)
        c('Sicherung geht auch gesperrt', await pg.evaluate("!!window.__shared"))
        await pg.fill('#licK', 'ganz falsches Passwort hier'); await pg.click('[data-act=lic-go]'); await pg.wait_for_timeout(2500)
        c('Falsches Passwort schaltet nicht frei', await pg.locator('#licScr').count() == 1)
        await lz.fill('#dv', 'ABCD-EFGH-JKLM'); await lz.click('#mk')
        c('Tippfehler in Gerätenummer erkannt', not await lz.is_visible('#ky'))
        await lz.select_option('#ap', 'wetter'); await lz.fill('#dv', dev.lower()); await lz.click('#mk'); falsch = await lz.input_value('#ky')
        await lz.select_option('#ap', 'rechnung'); await lz.fill('#nt', 'Mein PC'); await lz.click('#mk'); key = await lz.input_value('#ky')
        if os.environ.get('SHOT'): await lz.screenshot(path=os.environ['SHOT'] + 'l3.png', full_page=True)
        await pg.fill('#licK', falsch); await pg.click('[data-act=lic-go]'); await pg.wait_for_timeout(500)
        c('Schlüssel einer anderen App gilt nicht', await pg.locator('#licScr').count() == 1)
        await pg.fill('#licK', key[:40] + '\n' + key[40:]); await pg.click('[data-act=lic-go]'); await pg.wait_for_selector('#licScr', state='detached')
        c('Richtiger Schlüssel schaltet frei', await pg.evaluate("licGate()") and await pg.evaluate("D.kunden.length===2"))
        await pg.evaluate("localStorage.removeItem('fox-lic')"); await pg.evaluate("licGate()"); await pg.fill('#licK', PW); await pg.click('[data-act=lic-go]'); await pg.wait_for_selector('#licScr', state='detached')
        c('Fox-Passwort allein schaltet frei', await pg.evaluate("licGate()"))
        # App gelöscht und neu installiert: nur mit dem Passwort
        lc2 = await b.new_context(); await ohne_code(lc2); l2 = await lc2.new_page(); await l2.goto(url.replace('index.html', 'lizenz/app/index.html'))
        await l2.fill('#p1', PW); await l2.fill('#p2', PW); await l2.click('#go'); await l2.wait_for_selector('#mk')
        c('Neu installiert: gleiches Passwort, gleicher Hauptschlüssel', await l2.input_value('#pb') == pub)
        l3 = await (await b.new_context()).new_page(); await l3.goto(url.replace('index.html', 'lizenz/app/index.html'))
        await l3.fill('#p1', PW); await l3.click('#go'); await l3.wait_for_timeout(2500)
        c('Fox Lizenz: falsches Passwort wird erkannt', await l3.locator('#mk').count() == 0)
        c('Keine Fehler', not errs and not le, [errs, le]); await b.close()

asyncio.run(run())
bad = [r for r in T.results if not r[1]]
print('\n%d Tests, %d fehlgeschlagen' % (len(T.results), len(bad))); sys.exit(1 if bad else 0)
