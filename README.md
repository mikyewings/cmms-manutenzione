# Manutenzione (CMMS interno)

Gestione della manutenzione per uso interno: anagrafica asset ad albero con QR Code, segnalazioni guasti da QR,
ordini di lavoro e manutenzione preventiva. Stack: Next.js + Supabase, pubblicato su Vercel.

## Stato

| Passo | Contenuto | Stato |
| --- | --- | --- |
| 2 | Login, utenti e ruoli, albero asset, scheda tecnica, allegati, etichette QR, import Excel, segnalazione da QR | fatto |
| 3 | Coda segnalazioni, ordini di lavoro, esecuzione da telefono, foto nelle segnalazioni, notifiche email | fatto |
| 4 | Piani preventivi con OdL automatici, scadenzario di legge (antincendio, serbatoi), cruscotto, export Excel | fatto |

## Messa in funzione (circa 20 minuti)

### 1. Supabase

1. Crea un account su [supabase.com](https://supabase.com) e un nuovo progetto, regione **Central EU (Frankfurt)**.
2. Apri **SQL Editor** ed esegui, in ordine, ogni file di `supabase/migrations/` (`0001_init.sql`, `0002_ordini_di_lavoro.sql`, ...).
3. In **Authentication > Sign In / Providers** disattiva **Allow new users to sign up**: gli utenti li crei tu dall'app.
4. In **Authentication > Users** premi **Add user > Create new user** e crea il tuo utente con email e password,
   spuntando *Auto Confirm User*. Il primo utente creato diventa automaticamente **Responsabile**.
5. In **Project Settings > API** copia `Project URL`, la chiave `anon` e la chiave `service_role`.

### 2. Prova sul tuo computer (facoltativo)

Serve [Node.js](https://nodejs.org) 20 o superiore.

```bash
cp .env.example .env.local   # poi compila i valori copiati da Supabase
npm install
npm run dev
```

Apri http://localhost:3000 e accedi con l'utente creato al punto 4.

### 3. Pubblicazione su Vercel

1. Accedi a [vercel.com](https://vercel.com) con GitHub e importa questo repository.
2. In **Environment Variables** inserisci le quattro variabili di `.env.example`.
   `NEXT_PUBLIC_SITE_URL` deve essere l'indirizzo definitivo (es. `https://manutenzione-tuaazienda.vercel.app`),
   perché finisce dentro i QR Code stampati.
3. Premi **Deploy**. Ogni modifica caricata su GitHub viene pubblicata in automatico.

### 4. Manutenzione preventiva automatica

La migrazione `0003_preventiva_scadenzario.sql` attiva **pg_cron**, che ogni notte crea gli ordini di lavoro dei piani in scadenza.
Se nel SQL Editor compare l'avviso *pg_cron non disponibile*, attiva **Integrations > Cron** in Supabase e riesegui il file.
Anche senza pg_cron gli OdL vengono creati ogni volta che il responsabile apre la Home o lo Scadenzario.

### 5. Email automatiche (facoltative)

Senza configurazione l'app funziona ma non invia email. Per attivarle crea un account su [resend.com](https://resend.com),
verifica il dominio aziendale e aggiungi su Vercel le variabili `RESEND_API_KEY` e `MAIL_FROM`
(es. `Manutenzione <manutenzione@tuaazienda.it>`). Le email partono quando un OdL viene assegnato o completato,
quando arriva una segnalazione e quando una segnalazione viene risolta o respinta.

Per gli avvisi della manutenzione programmata aggiungi anche `CRON_SECRET` (una frase lunga a caso, almeno 16 caratteri):
ogni mattina i tecnici ricevono gli OdL preventivi nuovi e il lunedì il responsabile riceve il riepilogo delle scadenze di legge.

## Primo utilizzo

1. **Asset > Importa da Excel**: scarica il modello, copia le tue anagrafiche, verifica e importa.
   La colonna `codice_padre` costruisce l'albero (sito > reparto > linea > asset).
2. **Utenti**: crea i tecnici con una password provvisoria.
3. **Asset > Stampa tutte le etichette QR**: PDF A4 con 21 etichette 70 x 42,3 mm per foglio.
   Dalla scheda di un elemento puoi stampare solo quello e ciò che contiene.
4. Chiunque inquadri un QR con il telefono vede l'asset e può inviare una segnalazione senza login.
5. **Scadenzario > Nuovo piano**: parti da un modello (estintori, idranti, porte tagliafuoco, luci di emergenza,
   recipienti a pressione, serbatoi), scegli l'asset o il reparto, la prima scadenza e i giorni di anticipo.
   L'OdL con la checklist compare da solo nella lista del tecnico; quando viene completato il piano si aggiorna.
   Le periodicità dei modelli vanno confermate con il manutentore o con il libretto dell'attrezzatura.

## Ruoli

| Ruolo | Può |
| --- | --- |
| Responsabile | tutto: utenti, anagrafica, import, etichette, documenti, piani e scadenzario, cruscotto, export |
| Tecnico | consultare asset e documenti, caricare foto e documenti |
| Richiedente | aprire segnalazioni |

## Struttura

- `supabase/migrations/` schema, permessi (Row Level Security), audit log, funzioni per il QR pubblico
- `src/app/(app)/` pagine riservate agli utenti autenticati
- `src/app/q/[token]/` pagina pubblica aperta dal QR
- `src/lib/` accesso a Supabase, ruoli, albero, import Excel
