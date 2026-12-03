# Guida Deployment Full-Stack su Cloudflare Workers Free (`team-sadaqa`)

Questa applicazione è configurata come **full-stack su Cloudflare Workers Free**:
- **Frontend React/Vite**: asset statici in `./dist` serviti da Workers Assets con fallback SPA (`not_found_handling: "single-page-application"`).
- **Backend API (`/api/*`)**: eseguito sul Worker (`worker/index.ts`) con precedenza garantita tramite `run_worker_first: ["/api/*"]`, così le richieste `/api/*` restituiscono sempre JSON (mai HTML del fallback SPA).
- **Database persistente**: **Cloudflare Durable Objects SQLite-backed** (`SadaqaStore`, migrazione `new_sqlite_classes: ["SadaqaStore"]`), incluso nel piano gratuito di Cloudflare Workers senza database esterni o servizi a pagamento.

---

## 1. Prerequisiti

- Node.js **22+** e `npm`
- Un account **Cloudflare Free** (con Workers abilitato)
- Login CLI eseguito una volta:

```bash
npx wrangler login
```

Verifica di essere autenticato:

```bash
npx wrangler whoami
```

---

## 2. Configurazione del secret `ADMIN_PASSWORD` su Cloudflare

Non esistono più password amministrative hardcoded nel codice. Imposta la password dei coordinatori come **secret cifrato lato server** prima (o subito dopo) il primo deploy:

```bash
npx wrangler secret put ADMIN_PASSWORD
```

Inserisci una password robusta (almeno 12 caratteri) quando richiesto dal terminale.

> **Nota sviluppo locale con Wrangler (`npm run cf:dev`)**: crea un file locale `.dev.vars` (già incluso in `.gitignore`, non viene mai committato):
> ```ini
> ADMIN_PASSWORD=una-password-locale-sicura
> ```
> Se `ADMIN_PASSWORD` non è ancora impostata, al primo accesso nell'Area Admin è disponibile un flusso di configurazione iniziale protetto (PBKDF2-SHA256 salvato in SQLite). Impostare `ADMIN_PASSWORD` come secret Cloudflare resta la modalità consigliata in produzione.

---

## 3. Build e Deploy su Cloudflare Workers Free

Esegui la build del frontend e il deploy del Worker + Durable Object SQLite:

```bash
npm run build
npx wrangler deploy
```

Oppure con lo script unico:

```bash
npm run deploy
```

Al termine Wrangler pubblicherà l'applicazione sull'URL:

```text
https://team-sadaqa.zakakhaissar.workers.dev
```

*(Nota: la prima volta che deployi un Durable Object con `new_sqlite_classes`, Cloudflare applica automaticamente la migrazione `v1` definita in `wrangler.jsonc` sul piano Free.)*

---

## 4. Configurazione Firebase Authentication & Google OAuth

Perché l'accesso Google (usato per la scrittura bidirezionale su Google Sheets) funzioni sul dominio Cloudflare in produzione:

### A. Firebase Console — Dominio autorizzato
1. Apri la [Firebase Console](https://console.firebase.google.com/) e seleziona il progetto dell'app (`team-sadaqa` / progetto configurato in `firebase-applet-config.json`).
2. Vai in **Authentication → Settings → Authorized domains**.
3. Clicca **Add domain** e aggiungi:
   ```text
   team-sadaqa.zakakhaissar.workers.dev
   ```
4. Salva le modifiche.

### B. Google Cloud Console — Origini JavaScript autorizzate (se usi un client OAuth personalizzato)
1. Apri [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Apri il tuo **OAuth 2.0 Client ID (Web application)** collegato al progetto Firebase.
3. In **Authorized JavaScript origins**, verifica che sia presente:
   ```text
   https://team-sadaqa.zakakhaissar.workers.dev
   ```
4. Verifica che l'API **Google Sheets API** sia abilitata nel progetto Google Cloud e che lo scope `https://www.googleapis.com/auth/spreadsheets` sia consentito nella schermata consenso OAuth.

---

## 5. Migrazione sicura dei dati esistenti (senza perdere nulla)

Il vecchio file `data/sadaqa-db.json` contenente dati personali e credenziali è stato **rimosso dal repository** per sicurezza (e `data/` è ora in `.gitignore`). L'app parte con un seed sintetico dimostrativo fino all'importazione del tuo backup reale.

Per importare in sicurezza i tuoi dati esistenti (volontari, catalogo prodotti, contributi, impostazioni e collegamento Google Sheet) nel Durable Object SQLite di produzione:

1. Recupera la tua copia locale/backup del vecchio `sadaqa-db.json` (fuori dal repository Git).
2. Esegui prima un controllo a secco (`--dry-run`) per verificare il contenuto:
   ```bash
   npm run migrate:data -- --file /percorso/al/tuo/backup-sadaqa-db.json --dry-run
   ```
3. Avvia l'importazione autenticata (lo script rimuove automaticamente eventuali campi `adminPassword` in chiaro, effettua il login con sessione temporanea, carica i dati in transazione SQLite e chiude subito la sessione):
   ```bash
   ADMIN_PASSWORD="LA_TUA_PASSWORD_ADMIN" npm run migrate:data -- \
     --file /percorso/al/tuo/backup-sadaqa-db.json \
     --url https://team-sadaqa.zakakhaissar.workers.dev
   ```

> **In alternativa**, se il Google Sheet è già aggiornato con la distribuzione corrente, puoi semplicemente accedere all'**Area Admin** sul Worker deployato, collegare il Google Sheet nella sezione **Google Sheet** (protetta da sessione Admin) e cliccare **Leggi dal Foglio ora**.

---

## 6. Verifica post-deploy

Dopo il deploy, verifica rapidamente da terminale che il routing API funzioni in JSON e che gli endpoint sensibili siano protetti:

```bash
# 1. Stato pubblico: deve restituire HTTP 200 e Content-Type: application/json (mai HTML)
curl -i "https://team-sadaqa.zakakhaissar.workers.dev/api/state?day=friday"

# 2. Endpoint inesistente: deve restituire HTTP 404 JSON (non il fallback SPA)
curl -i "https://team-sadaqa.zakakhaissar.workers.dev/api/non-esiste"

# 3. Dati Admin senza sessione: deve restituire HTTP 401
curl -i "https://team-sadaqa.zakakhaissar.workers.dev/api/admin/data"

# 4. Configurazione Google Sheet senza sessione Admin: deve restituire HTTP 401
curl -i -X POST -H "Content-Type: application/json" \
  -d '{"spreadsheetId":"test"}' \
  "https://team-sadaqa.zakakhaissar.workers.dev/api/sheets/config"

# 5. Frontend SPA: deve restituire HTTP 200 HTML
curl -I "https://team-sadaqa.zakakhaissar.workers.dev/"
```

---

## 7. Note sulle quote Cloudflare Workers Free

- Il polling frontend è unificato in un unico timer (ogni **25s** con Google Sheet attivo, **30s** altrimenti) e viene **automaticamente sospeso** quando la scheda browser è in background (`document.hidden`) o offline.
- Le letture automatiche dal Google Sheet pubblico sono limitate lato server (throttle minimo 15s) per evitare chiamate ridondanti.
- Tutte le scritture concorrenti su SQLite e su Google Sheets passano dal Durable Object singolo (`team-sadaqa-primary`) con coda serializzata, evitando collisioni di riga sul foglio e race condition.
