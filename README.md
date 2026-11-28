# StudioLab

StudioLab è una web app in italiano con una libreria per tutta la classe. I compagni inseriscono il **codice classe** nella schermata iniziale e accedono agli stessi materiali. Ogni membro può caricare, spostare, scaricare ed eliminare i materiali della classe. L’eliminazione riguarda tutti.

## Configurazione Vercel

Importa il repository GitHub in Vercel con il preset **Vite**. Il build usa `npm run build` e pubblica `dist`.

In **Settings → Environment Variables**, imposta queste variabili per **Production** e fai un nuovo deploy quando le modifichi.

| Variabile | Valore |
| --- | --- |
| `CLASS_ACCESS_CODE` | Codice privato lungo e casuale da condividere con la classe. |
| `NVIDIA_API_KEY` | Chiave NVIDIA per le foto e come riserva per il testo. |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID da Workers AI, se usi Cloudflare per il testo. |
| `CLOUDFLARE_API_TOKEN` | Token Workers AI dello stesso account. |
| `TURSO_DATABASE_URL` | URL del database Turso, già indicato in `.env.example`. |
| `TURSO_AUTH_TOKEN` | Token Turso con permessi di scrittura. |

Nemotron 3.5 Parse estrae il testo dalle pagine via multipart. Nemotron Nano Omni gestisce il secondo tentativo di lettura. Se entrambe le variabili Cloudflare sono configurate, Qwen 3.8 27B classifica il testo e prepara i contenuti. Se uno schema o una classificazione fallisce, si passa a GLM 5.3 Flash su NVIDIA. Senza Cloudflare, Mistral Large 4 resta il modello principale per il testo. Le tabelle vengono create automaticamente al primo accesso con il codice corretto. La libreria condivisa usa uno spazio separato dalle librerie personali della versione precedente. I vecchi materiali personali non vengono pubblicati automaticamente. Puoi ricaricare nella libreria condivisa gli originali che desideri mettere a disposizione della classe.

Condividi ai compagni il link del sito e il codice classe. Conserva le credenziali NVIDIA, Cloudflare e Turso solo nelle variabili d’ambiente. Su Netlify è possibile usare le funzioni dichiarate in `netlify.toml` e configurare le variabili con lo scope Functions.

## Uso

- Carica foto, PDF, TXT, DOCX e PPTX (massimo 30 MiB). L’IA trascrive le immagini e classifica i materiali per materia.
- Turso conserva testo, classificazione e file originali. Premi **Aggiorna** per vedere i cambiamenti effettuati dagli altri dispositivi.
- Nella materia, seleziona materiali e argomenti. Il documento è impaginato come una pagina e si scarica in PDF o Word `.docx`. Le presentazioni si vedono come slide 16:9 e si scaricano in PowerPoint `.pptx`. I quiz si svolgono nel browser.
- Se i servizi NVIDIA non rispondono, StudioLab può leggere le immagini sul dispositivo in italiano e inglese. Controlla la trascrizione, specialmente per la scrittura a mano.
- Presentazioni e quiz vengono generati via IA. Se Cloudflare fallisce, passa a NVIDIA Nemotron 3.5 Lightning. Senza Cloudflare, NVIDIA prova Nemotron e poi GLM. Il recupero con estratti locali è disponibile per gli schemi.
- Il testo viene inviato al servizio IA configurato su Vercel. Le foto inviate all’OCR remoto vengono elaborate da NVIDIA.

## Avvio locale

Installa Node.js 22.13 o successivo. Copia `.env.example` in `.env`, compila le variabili e avvia:

```powershell
npm ci
npm run dev
```

Apri [localhost:5173](http://localhost:5173). Esegui `npm test` per le verifiche del database e dell’API con risposte simulate. `npm run build` compila il sito.
