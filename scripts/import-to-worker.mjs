#!/usr/bin/env node
/**
 * Procedura sicura di migrazione dati verso Cloudflare Workers (Durable Object SQLite).
 *
 * Uso consigliato:
 *   ADMIN_PASSWORD="la-tua-password-admin" npm run migrate:data -- \
 *     --file ./backup-sadaqa-db.json \
 *     --url https://team-sadaqa.zakakhaissar.workers.dev
 *
 * Opzioni:
 *   --file <path>   Percorso locale del file JSON esportato/backup (es. vecchio sadaqa-db.json)
 *   --url <url>     URL base del Worker (default: https://team-sadaqa.zakakhaissar.workers.dev)
 *   --dry-run       Verifica il file e mostra un riepilogo senza inviare nulla al server
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const DEFAULT_WORKER_URL = 'https://team-sadaqa.zakakhaissar.workers.dev';

function parseArgs(argv) {
  const args = {
    file: '',
    url: DEFAULT_WORKER_URL,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--file' || token === '-f') {
      args.file = argv[++i] || '';
    } else if (token === '--url' || token === '-u') {
      args.url = argv[++i] || DEFAULT_WORKER_URL;
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--help' || token === '-h') {
      args.help = true;
    }
  }
  return args;
}

function promptPassword(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function sanitizeSnapshotForImport(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Il file JSON deve contenere un oggetto valido.');
  }

  // Defense-in-depth: remove any legacy plaintext password before transmission
  const { adminPassword: _ignoredPassword, ...rest } = raw;

  return {
    currentDistribution:
      rest.currentDistribution === 'wednesday' || rest.currentDistribution === 'friday'
        ? rest.currentDistribution
        : 'friday',
    distributions: rest.distributions && typeof rest.distributions === 'object' ? rest.distributions : undefined,
    products: Array.isArray(rest.products) ? rest.products : [],
    volunteersRegistry: Array.isArray(rest.volunteersRegistry) ? rest.volunteersRegistry : [],
    pledges: Array.isArray(rest.pledges) ? rest.pledges : [],
    settings: rest.settings && typeof rest.settings === 'object' ? rest.settings : undefined,
    verses: Array.isArray(rest.verses) ? rest.verses : undefined,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.file) {
    console.log(`
Migrazione sicura dati Team Sadaqa -> Cloudflare Worker (SQLite Durable Object)

Uso:
  ADMIN_PASSWORD="<password>" npm run migrate:data -- --file <backup.json> [--url <worker-url>] [--dry-run]

Parametri:
  --file, -f   Percorso al file JSON di backup locale (es. backup-sadaqa-db.json)
  --url, -u    URL del Worker (default: ${DEFAULT_WORKER_URL})
  --dry-run    Valida il file localmente senza inviare dati al server
`);
    process.exit(args.help ? 0 : 1);
  }

  const resolvedFile = path.resolve(process.cwd(), args.file);
  if (!fs.existsSync(resolvedFile)) {
    console.error(`Errore: file non trovato: ${resolvedFile}`);
    process.exit(1);
  }

  let parsedRaw;
  try {
    parsedRaw = JSON.parse(fs.readFileSync(resolvedFile, 'utf-8'));
  } catch (err) {
    console.error(`Errore lettura JSON: ${err.message}`);
    process.exit(1);
  }

  const snapshot = sanitizeSnapshotForImport(parsedRaw);
  const baseUrl = args.url.replace(/\/+$/, '');

  console.log('--- Riepilogo Snapshot da importare ---');
  console.log(`Destinazione : ${baseUrl}`);
  console.log(`Prodotti     : ${snapshot.products.length}`);
  console.log(`Volontari    : ${snapshot.volunteersRegistry.length}`);
  console.log(`Contributi   : ${snapshot.pledges.length}`);
  console.log(`Google Sheet : ${snapshot.settings?.sheetSync?.spreadsheetId ? 'configurato' : 'non configurato'}`);
  console.log(`Password rimossa dal payload: sì`);

  if (args.dryRun) {
    console.log('\nModalità --dry-run attiva: nessuna modifica inviata al server.');
    process.exit(0);
  }

  let adminPassword = process.env.ADMIN_PASSWORD?.trim() || '';
  if (!adminPassword) {
    adminPassword = await promptPassword('Inserisci la password ADMIN_PASSWORD configurata sul Worker: ');
  }
  if (!adminPassword) {
    console.error('Errore: ADMIN_PASSWORD richiesta per autenticare la migrazione.');
    process.exit(1);
  }

  // 1. Login Admin -> obtain opaque server-side session token
  const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: adminPassword }),
  });

  const loginContentType = loginRes.headers.get('content-type') || '';
  if (!loginContentType.includes('application/json')) {
    throw new Error(
      `Il server ha risposto con Content-Type non JSON (${loginContentType}). Verifica che il Worker sia deployato correttamente su ${baseUrl}.`
    );
  }

  const loginData = await loginRes.json();
  if (!loginRes.ok || !loginData.token) {
    throw new Error(loginData.error || `Autenticazione admin fallita (HTTP ${loginRes.status}).`);
  }

  const sessionToken = loginData.token;

  try {
    // 2. Upload sanitized snapshot to Durable Object SQLite
    const importRes = await fetch(`${baseUrl}/api/admin/import-snapshot`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-auth': sessionToken,
      },
      body: JSON.stringify(snapshot),
    });

    const importData = await importRes.json();
    if (!importRes.ok) {
      throw new Error(importData.error || `Importazione fallita (HTTP ${importRes.status}).`);
    }

    console.log('\nMigrazione completata con successo!');
    console.log(`- Prodotti importati  : ${importData.productsImported}`);
    console.log(`- Volontari importati : ${importData.volunteersImported}`);
    console.log(`- Contributi importati: ${importData.pledgesImported}`);
  } finally {
    // 3. Always revoke temporary migration session
    await fetch(`${baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { 'x-admin-auth': sessionToken },
    }).catch(() => {});
  }
}

main().catch((err) => {
  console.error(`\nErrore migrazione: ${err.message}`);
  process.exit(1);
});
