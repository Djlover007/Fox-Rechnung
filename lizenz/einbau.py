#!/usr/bin/env python3
"""Setzt die Lizenzabfrage in eine index.html ein oder erneuert sie.
Aufruf: python lizenz/einbau.py <index.html> <app-kennung> <App-Name>"""
import os, re, sys
f, app, name = sys.argv[1:4]
here = os.path.dirname(os.path.abspath(__file__)); rd = lambda p: open(p, encoding='utf-8').read()
pub = re.search(r"OFFIZIELL='(FOXP[\w-]+)'", rd(here + '/app/index.html')).group(1)
assert "['%s'," % app in rd(here + '/app/index.html'), app + ' fehlt in der Liste von Fox Lizenz'
js = rd(here + '/../foxkey.js').strip() + '\n' + rd(here + '/src/sperre.js').replace('__PUB__', pub).replace('__APP__', app).replace('__NAME__', name).strip()
assert '</script' not in js
raw = open(f, 'rb').read(); nl = '\r\n' if b'\r\n' in raw else '\n'
s = raw.decode('utf-8').replace('\r\n', '\n') if nl == '\r\n' else raw.decode('utf-8')
A, B = '<!-- FOX-LIZENZ ANFANG (aus Fox-Rechnung/lizenz/einbau.py, nicht von Hand ändern) -->', '<!-- FOX-LIZENZ ENDE -->'
block = A + '\n<script>\n' + js + '\n</script>\n' + B + '\n'
if A in s: s = s[:s.index(A)] + block + s[s.index(B) + len(B) + 1:]
else: i = s.rindex('</body>'); s = s[:i] + block + s[i:]
open(f, 'wb').write(s.replace('\n', nl).encode('utf-8'))
