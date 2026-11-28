# StudioLab

```text
StudioLab/
├── src/
│   ├── main.jsx              # Avvio dell’interfaccia React
│   ├── App.jsx               # Libreria, materie, upload e perimetro di studio
│   ├── components.jsx       # Impostazioni, schema, carosello e quiz
│   ├── domain.js             # Le 13 materie e i modelli predefiniti
│   ├── extract.js            # Estrazione locale e OCR Vision
│   ├── study-client.js       # Archivio locale e richieste al server
│   ├── export.js             # Download PDF e PPTX
│   ├── pdf-formulas.js       # Formule LaTeX e chimiche nei PDF
│   ├── demo.js               # Materiale ed esercizi di esempio
│   └── styles.css            # Layout responsive e temi
├── server/                   # API NVIDIA e accesso a Turso
├── database/schema.sql       # Schema della libreria cloud
├── api/                      # Funzioni per Vercel
├── netlify/functions/        # Funzione per Netlify
├── public/fonts/             # Font Unicode per i PDF e licenza
├── scripts/pdf-assets.js     # Prepara in automatico le risorse PDF.js
├── test/                     # Test del database e dell’API NVIDIA simulata
├── .env.example              # Modello di configurazione locale
├── index.html
├── vite.config.js
├── vercel.json
├── netlify.toml
├── package.json
└── package-lock.json
```

StudioLab organizza gli appunti delle 13 materie di un indirizzo Informatica. Il frontend usa React e Vite. Un backend Node.js inoltra le richieste a NVIDIA e funziona in locale o come funzione serverless su Vercel e Netlify. Per provare il flusso subito, apri **Prova con un esempio** in Panoramica. L’esempio permette di usare i tre generatori senza chiavi.

## 1. Avvio sul PC

1. Installa **Node.js 22.13 o successivo**.
2. Estrai l’archivio, apri la cartella `StudioLab` in PowerShell ed esegui:

   ```powershell
   npm ci
   Copy-Item .env.example .env
   npm run dev
   ```

   Su macOS/Linux usa `cp .env.example .env`.
3. Apri [http://localhost:5173](http://localhost:5173). Se Vite mostra una porta diversa, usa l’indirizzo stampato nel terminale.
4. Scegli come configurare NVIDIA:
   - **File `.env`.** Con una chiave compila `NVIDIA_API_KEY`. Se ne hai due, usa `NVIDIA_VISION_KEY` e `NVIDIA_TEXT_KEY`. Riavvia `npm run dev` dopo ogni modifica al file.
   - **Pannello Impostazioni.** Inserisci le tue due chiavi. La casella **Ricorda le credenziali su questo dispositivo** le conserva nel browser. Se lasci la casella vuota dovrai reinserirle dopo un ricaricamento.
5. Esegui `npm test` per i test del backend e `npm run build` per compilare. Dopo il build, `npm run preview` avvia un’anteprima locale con l’API.

## 2. Configurazione NVIDIA

Crea le chiavi in [NVIDIA Build](https://build.nvidia.com/). I modelli sono configurabili separatamente. Verifica che entrambi gli ID siano disponibili sul tuo account e sull’endpoint `https://integrate.api.nvidia.com/v1`.

| Nome | Valore da impostare |
| --- | --- |
| `NVIDIA_API_KEY` | Una sola chiave per immagini e testi. Puoi lasciare vuote le due righe seguenti. |
| `NVIDIA_VISION_KEY` | Chiave primaria per OCR e lettura di foto. |
| `NVIDIA_TEXT_KEY` | Chiave primaria per classificazione e generatori. |
| `NVIDIA_VISION_MODEL` | Predefinito `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`. Deve accettare immagini. |
| `NVIDIA_TEXT_MODEL` | Predefinito `nvidia/nemotron-3.5-lightning-30b-a3b`. |
| `NVIDIA_VISION_FORMAT` | `image_url` per il modello Vision predefinito. Imposta `inline` solo se lo richiede la documentazione del tuo modello. |
| `CLASS_ACCESS_CODE` | Codice privato da comunicare ai compagni quando usi le tue chiavi sul server. Può essere vuoto in locale. |

La seconda chiave, se diversa, viene provata quando NVIDIA risponde con un limite di quota o rifiuta l’autorizzazione della prima. Il modello resta lo stesso. Se le due chiavi condividono la quota, il fallback può incontrare lo stesso limite. Per usare chiavi personali basta compilarne almeno una in **Impostazioni**. Le richieste con chiavi personali usano esclusivamente le credenziali inserite dall’utente.

I modelli Llama degli esempi iniziali sono configurabili se il tuo account li supporta. Le schede NVIDIA contrassegnano come deprecati gli endpoint gratuiti di [Llama 3.2 90B Vision](https://build.nvidia.com/meta/llama-3.2-90b-vision-instruct/build) e [Llama 3.3 70B](https://build.nvidia.com/meta/llama-3_3-70b-instruct).

## 3. GitHub e pubblicazione

### GitHub

1. Crea un repository su GitHub. Carica **il contenuto** della cartella `StudioLab` nella root del repository, inclusi `.gitignore`, `.env.example` e `package-lock.json`.
2. Tieni `.env` e i file con segreti sul PC. Il progetto ignora `.env` tramite Git, ma se carichi file trascinandoli su GitHub scegli solo i sorgenti. Escludi anche `node_modules/`, `dist/` e `public/pdfjs/`, che vengono rigenerati automaticamente.

### Vercel

1. Vai su **Add New → Project**, importa il repository e scegli **Vite**. Se hai lasciato StudioLab dentro una sottocartella del repository, indica quella cartella come **Root Directory**.
2. In **Settings → Environment Variables** aggiungi le variabili della tabella. Abilita **Production** e, se vuoi usare l’IA anche nelle anteprime, **Preview**. Usa i nomi esatti della tabella, senza prefisso `VITE_`.
3. Avvia il deploy. Dopo una modifica alle variabili avvia un nuovo deploy. Il comando di build è `npm run build` e la cartella pubblicata è `dist`.

### Netlify

1. Vai su **Add new project → Import an existing project** e collega il repository. Lascia che `netlify.toml` imposti il build e la directory delle funzioni. Se StudioLab è in una sottocartella, impostala come **Base directory**.
2. In **Project configuration → Environment variables** aggiungi le variabili della tabella. Includi lo scope **Functions** se il pannello consente di selezionarlo.
3. Avvia il deploy. Dopo una modifica alle variabili avvia un nuovo deploy.

### Accesso per i compagni

Genera un codice casuale per `CLASS_ACCESS_CODE` con il comando seguente:

```powershell
node -e "console.log(require('node:crypto').randomBytes(24).toString('base64url'))"
```

Invia ai compagni il link pubblico e **solo il codice classe**. Sul sito devono aprire **Impostazioni**, incollare il codice e salvare. Il codice protegge l’uso delle credenziali condivise, che rimangono sul server. Chi conosce quel codice può consumare la quota comune. Cambialo nelle variabili di ambiente e ripubblica se vuoi revocare un codice già condiviso.

## 4. Libreria cloud con Turso

1. In locale, apri `.env`. Su Vercel o Netlify usa lo stesso pannello di variabili d’ambiente usato per NVIDIA. Configura:

   ```dotenv
   TURSO_DATABASE_URL=libsql://1lstudiolab-festivalutente.aws-eu-west-1.turso.io
   TURSO_AUTH_TOKEN=incolla_qui_il_nuovo_token_turso
   CLASS_ACCESS_CODE=il_tuo_codice_classe
   ```

2. Usa un token Turso con permessi di scrittura. Se il token precedente è stato condiviso, invalidalo dalla dashboard o con `turso db tokens invalidate NOME_DATABASE`, poi creane uno nuovo. Il comando invalida i token emessi per quel database. I client che li usavano richiedono una sostituzione. Non copiare le credenziali nel repository, nel codice React o in variabili con prefisso `VITE_`.
3. Riavvia il server locale o fai un nuovo deploy. In **Impostazioni** salva il codice classe, quindi apri **Libreria cloud → Crea libreria**. Le tabelle vengono create automaticamente alla prima iscrizione. Lo schema è disponibile anche in `database/schema.sql`.
4. Conserva il **codice personale** mostrato nella finestra della libreria. Su un altro dispositivo apri **Libreria cloud**, incolla il codice e premi **Apri libreria**. Il codice personale dà accesso alla libreria e il sito lo ricorda nel browser finché non torni alla modalità locale. Se lo perdi e nessun browser è ancora collegato, questa versione non prevede il recupero.
5. Usa **Copia materiali locali** per trasferire a Turso il testo e la classificazione dei materiali già presenti sul dispositivo. Il comando è ripetibile senza creare doppioni. **Aggiorna libreria** ricarica le modifiche effettuate da altri dispositivi. Ogni compagno può creare una libreria separata con il proprio codice personale.

Turso conserva testi estratti, materie, argomenti e metadati. I file originali sono scaricabili dal browser che li ha caricati o copiati nel cloud. Su un altro dispositivo puoi leggere il testo e usarlo per generare schemi, slide e quiz. Per usare i generatori con le chiavi condivise, salva il codice classe nelle Impostazioni anche sul nuovo dispositivo.

## 5. Uso quotidiano

1. Trascina più file o premi **Scegli file**. La coda mostra lettura, eventuale OCR, classificazione e salvataggio. Puoi ritentare singoli file dalla coda.
2. Apri un materiale per leggere il testo riconosciuto, scaricare l’originale, spostarlo o eliminarlo. I casi di classificazione incerta sono contrassegnati con **Da confermare**.
3. Nella materia scegli **Tutti i file**, oppure seleziona alcune righe. Apri **Filtra per argomento** per concentrarti su uno o più argomenti rilevati.
4. Genera uno **Schema PDF** impaginato in A4, una **Presentazione** sfogliabile esportabile in PowerPoint o un **Quiz** da 5, 10 o 15 domande. Nel quiz rispondi una domanda alla volta per vedere correzione e spiegazione, poi consulta gli argomenti da ripassare.
5. Da Google Documenti, usa **File → Scarica → Microsoft Word (.docx)**, PDF o testo. Da Google Presentazioni, scarica in **Microsoft PowerPoint (.pptx)** o PDF e carica il file esportato.

## Comportamento e limiti

- **Archivi.** In modalità locale, originali, testo estratto e materia sono salvati in IndexedDB. In modalità cloud, il testo estratto e i metadati restano su Turso e gli originali sono conservati nel browser. I risultati generati restano aperti nella sessione corrente e puoi scaricare PDF e PPTX.
- **Elaborazione.** Il testo dei documenti viene letto nel browser. Il server inoltra a NVIDIA il testo necessario per classificare e generare, oppure il JPEG ridimensionato per l’OCR. Usa solo documenti che puoi inviare al servizio.
- **Formati.** JPG, JPEG, PNG, WebP, PDF, DOCX, PPTX e TXT, con limite di 30 MiB a file e 500.000 caratteri estratti. I PDF hanno un limite di 100 pagine e le presentazioni di 100 slide. Le pagine PDF scansionate con poco o nessun testo estraibile vengono inviate singolarmente a Vision. DOCX e PPTX privilegiano il testo nativo. Per leggere un’immagine dentro un documento misto con testo, carica l’immagine separatamente.
- **OCR e formule.** La resa dipende dalla qualità delle foto e dal modello abilitato. Il PDF usa font Unicode, codice monospaziato e formule LaTeX renderizzate anche con la sintassi chimica `\ce{…}`. Se una formula non è valida, viene mostrata con la sua notazione sorgente.
- **Verifica tecnica.** I test automatici simulano NVIDIA. La disponibilità dei modelli, la quota e la riuscita delle richieste reali dipendono dal tuo account. Vercel e Netlify sono configurati in questo repository per il deploy da GitHub.

Documentazione tecnica: [API NVIDIA Vision](https://build.nvidia.com/nvidia/nemotron-3-nano-omni-30b-a3b-reasoning/apireference), [modello testuale](https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b/apireference), [variabili Vercel](https://vercel.com/docs/environment-variables), [variabili Netlify Functions](https://docs.netlify.com/build/functions/environment-variables/).
