# Signierschlüssel

Der frühere Schlüssel (`fox-debug.keystore.b64`) liegt offen im Repo. Deshalb wechselt Fox Rechnung auf einen
geheimen Schlüssel. Er steht nur im GitHub-Secret `FOX_SIGN` (Settings → Secrets and variables → Actions).

- `fox-sign.sh` – wird vom Build aufgerufen, Ablauf steht dort im Kopf
- `fingerabdruck.txt` – Fingerabdruck des neuen Zertifikats, nicht geheim
- `aktiv` – liegt diese Datei hier, bricht der Build ohne den richtigen Schlüssel ab

Reihenfolge: Erst muss auf jedem Handy mindestens Version 40 installiert sein (sie erkennt den Wechsel),
dann das Secret eintragen, dann `aktiv` anlegen.
