# budd_get

Una web app personale per registrare entrate e
uscite, capire dove spendi e confrontare le spese con budget mensili o personalizzati.

L’app include account e password, gruppi e categorie,
movimenti modificabili, dashboard con grafici e filtri temporali, budget opzionali
e temi chiaro/scuro. La preferenza del tema si trova in **Impostazioni → Aspetto →
Tema** ed è salvata nell’account. Valuta iniziale: EUR. Lingua dell’interfaccia: italiano.

Crea ad esempio il gruppo Casa di tipo Uscita e la categoria `Casa/Affitto`, registra un pagamento di 700 € e,
se vuoi, imposta un budget di 1.000 € per Casa. Il totale Casa include Affitto.
Le categorie senza budget mostrano soltanto i dati effettivi. Zero è un budget
esplicito. I confronti coprono sempre tutto il periodo del budget, anche usando filtri parziali.

Investimenti, AI e Telegram sono sviluppi futuri.

In **Movimenti → I tuoi movimenti**, apri l’icona del foglio Excel oppure
passa sul pulsante **+** e scegli **Importa da Excel**. Scarica il modello
personalizzato e leggi le regole nella finestra di importazione o nel foglio
**Guida**. Compila il foglio **Movimenti** con una riga per movimento, fino a
1.000 movimenti e 5 MB per file .xlsx. Le righe vuote vengono ignorate.
Nome, importo e data sono obbligatori. Usa entrate positive e uscite negative
con al massimo due decimali, senza simboli o separatori delle migliaia.
Usa date in formato GG/MM/AAAA o celle data di Excel. La ricorrenza predefinita
è No. Scegli una categoria esistente oppure lascia la cella vuota per decidere
in anteprima. Puoi mantenere i movimenti senza categoria o scegliere una
categoria comune se sono tutti dello stesso tipo. Correggi gli errori nel file
e ricaricalo. La conferma inserisce tutte le righe insieme.
Importa ogni file una sola volta. Reimportarlo crea movimenti duplicati.

Al primo accesso, un nuovo account riceve 23 categorie con emoji nei gruppi
**Necessità**, **Extra** ed **Entrate**. Puoi modificare o eliminare gruppi e
categorie. L’app conserva le tue scelte agli accessi successivi.

Il primo accesso aggiunge anche dieci movimenti `[Esempio]` tra gennaio e marzo
dell’anno corrente. Seleziona **Tutto** in **Panoramica** per vederli. Puoi
modificarli o eliminarli. Gli account già inizializzati mantengono i propri dati.
La lista **Movimenti** mostra 50 risultati per pagina. L’esportazione include
tutti i movimenti che corrispondono ai filtri attivi.
In **Movimenti → Seleziona movimenti** puoi selezionare righe su più pagine
oppure usare **Seleziona tutti nel periodo**, quindi confermare l’eliminazione
multipla. Se cambi filtri o sezione, la selezione si azzera. Puoi eliminare
fino a 1.000 movimenti per operazione.

In **Categorie** puoi cercare gruppi e categorie. Ogni gruppo ha un tipo
(Entrata o Uscita) e un colore facoltativo, che si applica a tutte le sue
etichette. Puoi usare emoji solo nei nomi delle categorie. Non usare `/` nel
nome del gruppo. Puoi avere sia `Casa/Affitto` sia `Viaggi/Affitto`, ma i nomi
nello stesso gruppo devono essere distinti anche ignorando le maiuscole.

![Panoramica di budd_get con dati sintetici di prova](docs/preview.png)

La navigazione si riduce alle icone su desktop e si chiude su mobile usando il
pulsante accanto al nome dell’app.
Anteprime: [accesso](docs/login-preview.png), [tema scuro](docs/dark-preview.png),
[mobile](docs/mobile-preview.png).

## Avvio consigliato: Docker, passo per passo

Esegui tutti i comandi dalla cartella della repository, salvo diversa indicazione.
Non occorrono Python o Node sul computer per questo percorso.

### 1. Installa e verifica i prerequisiti

- [Git](https://git-scm.com/downloads).
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) su Windows/macOS,
  oppure Docker Engine e il plugin Compose su Linux.
- Docker Compose **2.24.4 o successivo** (necessario per l’override di produzione).

Apri Docker Desktop e attendi che il motore sia pronto. Apri PowerShell su Windows
o un terminale su macOS/Linux:

```sh
git --version
docker version
docker compose version
```

`docker version` deve mostrare sia Client sia Server. Se manca Server, avvia Docker.
Su Windows, segui l’eventuale richiesta di Docker Desktop di attivare WSL 2.

### 2. Scarica il progetto

```sh
git clone https://github.com/AloscariS/budd_get.git
cd budd_get
```

Risultato atteso: nella cartella trovi `compose.yaml`, `backend` e `frontend`.

### 3. Prepara la configurazione

PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```sh
cp .env.example .env
```

Per l’avvio locale puoi mantenere i valori predefiniti:

| Variabile | Valore locale | Significato |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./data/budd_get.db` | Percorso per l’avvio senza Docker. Compose usa un volume persistente dedicato. |
| `APP_ORIGIN` | `http://localhost:3000` | URL esatto del browser, senza slash finale; verifica origine e CSRF. |
| `COOKIE_SECURE` | `false` | Consente cookie su HTTP locale. Impostare `true` per HTTPS online. |

Non serve inventare un segreto condiviso: le sessioni usano token casuali generati
dall’app e revocabili nel database. `.env` è escluso da Git.

### 4. Compila e avvia

```sh
docker compose up --build -d
docker compose logs backend
```

Il primo avvio scarica immagini e dipendenze. Il backend applica automaticamente le
migrazioni Alembic prima di avviare l’API. Attendi `Application startup complete`.

```sh
docker compose ps
```

I servizi `backend` e `frontend` devono essere in esecuzione. Il solo frontend è
esposto sul computer, all’indirizzo locale della sezione successiva.

### 5. Crea il tuo account

Sostituisci `mario` con il nome utente che preferisci:

```sh
docker compose exec backend python -m app.cli create-user mario
```

Inserisci una password di almeno 8 caratteri e confermala. Durante la digitazione
non compaiono caratteri: è previsto. Non inserire la password nel comando.
Risultato atteso: `Account updated. You can now sign in.`

### 6. Apri l’app e registra il primo movimento

Apri **[http://localhost:3000](http://localhost:3000)** e accedi con il tuo account.
Usa proprio `localhost`, non `127.0.0.1`, perché l’origine deve coincidere con `.env`.

1. In **Categorie → Nuova categoria** puoi lasciare **Senza gruppo** e scegliere
   Entrata o Uscita. Per raggruppare più categorie, usa **Nuovo gruppo** e scegli
   il tipo e, se vuoi, un colore.
2. Usa **+** sul gruppo per aggiungere una categoria. I gruppi vuoti non
   compaiono nel selettore dei movimenti.
3. Premi **Nuovo movimento**, scegli categoria e importo e salva. La data viene
   rilevata quando apri l’inserimento; puoi cambiarla.
4. In **Panoramica** e **Movimenti**, **Mese** e **Anno** selezionano il mese e
   l’anno solare correnti. Ogni sezione mantiene il periodo durante la navigazione.
   **Vedi tutti** apre i movimenti del periodo della panoramica per quella visita.
   Sono disponibili anche **Tutto** e **Personalizzato**.
   Le frecce scorrono i periodi adiacenti. Il confronto nella **Panoramica** usa
   gli stessi filtri e termina il giorno prima del periodo selezionato. Per filtrare le
   ricorrenze, spunta **Movimento ricorrente** quando crei o modifichi un movimento.
5. In **Budget → Imposta budget**, scegli un gruppo o una categoria, un mese o un intervallo
   inclusivo e un eventuale nome. Ogni movimento salvato segnala i budget superati
   per la categoria e il suo gruppo. Il confronto copre sempre l’intero periodo.
6. In **Categorie → Riordina categorie**, trascina le righe o usa le frecce.
   Il nuovo ordine viene salvato a ogni spostamento.
7. In **Movimenti**, scegli un periodo e premi l’icona di download in **I tuoi
   movimenti**. Scegli **CSV** o **HTML**. Il file include tutti i risultati dei
   filtri attivi, anche se hai selezionato solo alcune righe. Le uscite hanno
   segno negativo. Il CSV usa il punto e virgola e la virgola decimale.

Per modificare un movimento, premi la sua riga. Per rinominare o spostare una
categoria, premi la riga in **Categorie** e scegli il gruppo. Lo storico e i
budget della categoria la seguono. I totali dei gruppi vengono ricalcolati.
La matita sul gruppo permette di cambiarne nome, colore e tipo. Per proteggere
lo storico, il cambio di tipo e lo spostamento tra tipi diversi sono consentiti
solo in assenza di movimenti e budget interessati.

Quando elimini un gruppo puoi trasferire ciascuna categoria a un gruppo dello
stesso tipo, mantenerle tutte senza gruppo oppure eliminarle. In caso di
omonimia nella destinazione, rinomina prima una delle categorie. I budget del
gruppo vengono rimossi, quelli delle categorie rimangono finché le conservi.
Se elimini anche le categorie, scegli se tenere i movimenti senza categoria
oppure eliminarli definitivamente. Controlla il riepilogo prima di confermare.

Quando elimini una singola categoria puoi eliminare i movimenti, riassegnarli
a un’altra categoria dello stesso tipo o lasciarli senza categoria. In questo
caso il sistema conserva il segno originale in un gruppo protetto.

### Aggiornamento dei dati esistenti

Prima di aggiornare, crea un backup del database SQLite. La migrazione Alembic
`0005` converte le categorie con sottocategorie in gruppi e conserva i loro
budget a livello di gruppo. Se esistono anche movimenti diretti, conserva una
categoria dedicata con il nome e l’ID originali. Le categorie autonome e i loro
budget rimangono associati, nei gruppi **Altre entrate** o **Altre uscite**.
Le categorie di sistema restano separate per tipo.
La migrazione `0006` rende facoltativo il gruppo senza cambiare le associazioni esistenti.

La migrazione rimuove emoji e barre dai nomi dei gruppi e distingue gli
omonimi nello stesso ambito con suffissi numerici. Conserva nel campo
`original_name` i nomi che ha dovuto cambiare. Non accorpa movimenti e non
modifica importi, date o ricorrenze. Prima di avviare l’API applica le
migrazioni come indicato nella procedura di installazione. Per tornare alla
versione precedente serve ripristinare il backup e il codice precedente.

### 7. Arresta o riprendi

```sh
docker compose down
docker compose up -d
```

I dati restano nel volume Docker `budget_data` (il nome completo include il nome
del progetto Compose). **Non usare `docker compose down -v` se vuoi conservare i dati.**

## Password dimenticata

Non è possibile leggere la vecchia password: nel database è conservato soltanto
un hash Argon2. Chi ha accesso al server può impostarne una nuova:

```sh
docker compose exec backend python -m app.cli reset-password mario
```

Inserisci e conferma la nuova password. Tutte le sessioni dell’account vengono
revocate e puoi fare nuovamente login. Non è previsto il recupero via email.

## Backup e ripristino

Il backup contiene dati finanziari e hash delle password: conservalo in uno spazio
privato protetto. Il comando usa l’API di backup SQLite, quindi è coerente anche
con WAL attivo. Scegli ogni volta un nome nuovo:

```sh
docker compose exec backend python -m app.cli backup /app/data/backup-2026-12-16.db
docker compose cp backend:/app/data/backup-2026-12-16.db ./backup-2026-12-16.db
```

Per ripristinare, ferma prima i servizi. Il comando seguente copia il backup
nel volume; **sostituisce il database corrente**. Crea prima un backup corrente.

```sh
docker compose down
docker compose run --rm --no-deps -v "${PWD}:/restore:ro" backend python -c "import sqlite3; s=sqlite3.connect('/restore/backup-2026-12-16.db'); d=sqlite3.connect('/app/data/budd_get.db'); s.backup(d); d.execute('DELETE FROM sessions'); d.commit(); d.close(); s.close()"
docker compose up -d
```

Il comando con `${PWD}` funziona sia in PowerShell sia in shell Unix. Dopo il
ripristino esegui nuovamente il login e verifica categorie, movimenti e totali.

## Aggiornamenti

Prima crea un backup. Poi:

```sh
git pull --ff-only
docker compose up --build -d
docker compose logs backend
```

Le nuove migrazioni sono applicate prima dell’avvio. Se una migrazione fallisce,
il backend si arresta: consulta i log e non cancellare il volume.

## Avvio per sviluppatori senza Docker

Prerequisiti: **Python 3.13**, **Node.js 24 LTS**, Git. Installa Python dal
[sito ufficiale](https://www.python.org/downloads/) e verifica `python --version`.
Non installare librerie nell’ambiente Python globale.

### Windows / PowerShell

Dalla radice del progetto, dopo aver copiato `.env` come sopra:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m alembic -c backend/alembic.ini upgrade head
$env:PYTHONPATH = 'backend'
.\.venv\Scripts\python.exe -m app.cli create-user mario
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Lascia questo terminale aperto. In un secondo PowerShell, sempre dalla radice:

```powershell
npm.cmd ci --prefix frontend
npm.cmd run dev --prefix frontend
```

Usare `npm.cmd` evita il blocco degli script PowerShell su alcune installazioni.

### macOS / Linux

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m alembic -c backend/alembic.ini upgrade head
export PYTHONPATH=backend
.venv/bin/python -m app.cli create-user mario
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In un secondo terminale, dalla stessa cartella:

```sh
npm ci --prefix frontend
npm run dev --prefix frontend
```

Apri `http://localhost:3000`. Per arrestare premi Ctrl+C nei due terminali.
I dati sono in `data/budd_get.db`. Per reset password e backup usa gli stessi
comandi `python -m app.cli` descritti sopra con l’interprete della `.venv` e
`PYTHONPATH=backend`. Per una build frontend di produzione: `npm run build --prefix
frontend`, poi `npm run start --prefix frontend`.

## Pubblicazione su un tuo server

Usa un server Linux con Docker, disco persistente locale e un dominio. Non
condividere il file SQLite via filesystem di rete e mantieni una sola istanza backend.

1. Clona la repo sul server e prepara `.env`.
2. Imposta `DOMAIN=finanze.example.com`, `APP_ORIGIN=https://finanze.example.com`
   e `COOKIE_SECURE=true` in `.env`, sostituendo il dominio con quello reale.
3. Configura il record DNS A/AAAA verso il server e apri le porte TCP 80/443.
4. Esegui:

```sh
docker compose -f compose.yaml -f compose.production.yaml up --build -d
docker compose exec backend python -m app.cli create-user mario
```

5. Apri il tuo URL HTTPS. Caddy gestisce il certificato. Verifica login, logout e
   persistenza dei dati dopo un riavvio. Organizza backup esterni al server.

L’override rimuove l’esposizione della porta 3000: online l’accesso passa da Caddy.
Per arrestare usa gli stessi due argomenti `-f`. Se l’hosting richiede più istanze
o molto traffico in scrittura, pianifica il passaggio a PostgreSQL.

## Verifiche e contributi

Windows (su Unix usa `.venv/bin/python` e `npm`):

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m ruff check backend
.\.venv\Scripts\python.exe -m ruff format --check backend
npm.cmd run check --prefix frontend
npm.cmd run build --prefix frontend
```

I test HTTP verificano proprietà dei dati, CSRF, budget, gerarchia e cancellazioni.
La CI ripete questi controlli e applica le migrazioni su database vuoto.
Per il test completo nel browser, installa le dipendenze backend e frontend come
sopra, arresta gli eventuali server Next.js di sviluppo, poi esegui:

```powershell
npm.cmd exec --prefix frontend -- playwright install chromium
npm.cmd run test:e2e --prefix frontend
```

Su Unix sostituisci `npm.cmd` con `npm`. Il test avvia servizi sulle porte 3001/8001
e usa un database temporaneo con un account sintetico; non modifica i dati personali.
Convenzioni e confini dei moduli: [AGENTS.md](AGENTS.md) e
[architettura](docs/architecture.md). La licenza è ancora da scegliere prima di
presentare questa versione come distribuzione open source con diritti di riuso.

## Problemi comuni

| Problema | Cosa fare |
| --- | --- |
| Docker non trova il motore | Avvia Docker Desktop; verifica che `docker version` mostri Server. |
| Porta 3000 occupata | Arresta l’altro servizio; se cambi porta, aggiorna anche `APP_ORIGIN`. |
| Errore di origine o CSRF | Apri l’URL esatto di `APP_ORIGIN`; dopo un reset fai nuovamente login. |
| Account non trovato | Crea l’account via CLI nella stessa installazione/database del backend. |
| API non raggiungibile | Controlla `docker compose logs backend frontend`, oppure entrambi i terminali locali. |
| Nessun movimento visibile | Verifica le date del filtro e quelle dei movimenti. |
| Budget senza confronto | Imposta un budget per gruppo o categoria e periodo sovrapposto al filtro; nessun confronto è creato automaticamente. |
| SQLite bloccato | Evita altre istanze backend sullo stesso file e filesystem di rete. |
