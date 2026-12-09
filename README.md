# NoSubApps

<img src="public/icons/icon-192.png" width="96" alt="NoSubApps-Icon">

Katalog & Filter für iPhone-/iPad-Apps **ohne Abomodell** im deutschen App Store.
Local-First: Der Katalog (`data/apps.json`) wird im Browser in IndexedDB gespiegelt –
Suche, Filter, Merkliste und eigene Korrekturen funktionieren ohne Latenz und offline.

**Web-Version:** https://orbitator.github.io/NubSubStore/ – ohne Installation, läuft komplett im Browser.

## Veröffentlichung (GitHub Pages)

Der Workflow `.github/workflows/pages.yml` veröffentlicht die Website bei jedem Push auf `main`,
sammelt den Katalog jeden Montag neu (iTunes API + Produktseiten) und committet `data/apps.json`.
Manuell: *Actions → „Katalog aktualisieren & auf GitHub Pages veröffentlichen“ → Run workflow*.

Einmalig nötig: *Settings → Pages → Build and deployment → Source: **GitHub Actions***.

In der Web-Version gibt es keinen Server: Der Live-Check holt Metadaten direkt von der iTunes API,
In-App-Käufe neu hinzugefügter Apps werden aber erst beim nächsten Katalog-Lauf geprüft
(bis dahin „Unbekannt“, manuell einstufbar). Merkliste und Korrekturen liegen im Browser (IndexedDB).

## Lokal entwickeln (optional)

```bash
npm install
npm test             # Klassifizierer- und Parser-Tests
npm run collect      # Katalog erzeugen/aktualisieren → data/apps.json
npm run reclassify   # Klassifizierung neu anwenden (offline)
npm start            # http://localhost:3000  (Port via PORT=…)
```

Collector-Optionen: `--max=N` (nur N Apps anreichern), `--refresh` (auch kürzlich geprüfte Apps neu laden),
`--delay=MS` (Pause zwischen Seitenabrufen, Standard 400 ms), `--terms=a,b` (Seeds überschreiben).
Bereits geprüfte Apps (< 7 Tage) werden übersprungen; der Zwischenstand wird alle 25 Apps gesichert.

## Aufbau

| Datei | Zweck |
|---|---|
| `scripts/seeds.json` | Suchbegriffe für die Discovery (142 Begriffe aus allen App-Store-Kategorien) |
| `scripts/collect.js` | Discovery (iTunes Search API) → Produktseite → Klassifizierung → `data/apps.json` |
| `lib/appstore.js` | Search/Lookup-API, Retry/Backoff, Produktseiten-Parser (geteilt von Collector & Server) |
| `public/classifier.js` | Klassifizierungs-Engine (Browser + Node) |
| `server.js` | Statische Auslieferung + `GET /api/lookup?query=…` (Link, ID oder Suchbegriff) |
| `public/index.html`, `styles.css`, `app.js`, `db.js`, `sw.js` | Frontend, IndexedDB, Offline-Service-Worker |
| `public/itunes.js` | Live-Check ohne Server (iTunes API per JSONP) |
| `scripts/test-*.js` | Unit-Tests |

## Klassifizierung

| Modell | Regel |
|---|---|
| `FREE_NO_IAP` | Preis 0, keine In-App-Käufe |
| `PAID_ONCE_NO_IAP` | Preis > 0, keine In-App-Käufe |
| `ONE_TIME_IAP` | In-App-Käufe vorhanden, kein Abo-Signal |
| `SUBSCRIPTION` | Mind. ein IAP-Titel mit Abo-Signal (Monat, Jahr, Woche, Abo, subscription, Testphase, Free Trial …) |
| `UNKNOWN` | Produktseite nicht auswertbar / IAPs vorhanden, aber nicht gelistet |

Titel mit „Lifetime“, „Lebenslang“, „Einmalig“ etc. gelten nie als Abo.
Die IAP-Daten stammen aus dem eingebetteten JSON (`script#serialized-server-data`, Annotation
„In-App-Käufe“) der Produktseite; ein DOM-Fallback für älteres Markup ist vorhanden.

**Grenzen:** Apple listet nur die beliebtesten In-App-Käufe (max. ~10). Bei voller Liste ohne Abo-Signal
wird die Konfidenz daher gesenkt. Abos mit neutralen Namen („Premium“) werden per Keyword nicht erkannt –
dafür gibt es die manuelle Korrektur im Detail-Dialog. Zusätzlich erkennt eine Preisstufen-Heuristik
(gleiches Produkt mit mehreren Preisen, viele „Premium/Plus“-Varianten) solche Abos mit geringerer Konfidenz.
Apps, die Abos ausschließlich außerhalb des App Stores verkaufen (z. B. Spotify), erscheinen als „Kostenlos“.

Nach Anpassungen am Klassifizierer: `npm run reclassify` (ohne Netzwerk).
