# budd_get

<p align="center"><img src="docs/immagini/marchio.webp" width="240" alt="La mascotte di budd_get con una moneta"></p>

**Un diario delle finanze personali da ospitare sul tuo server.** Registra entrate e uscite in euro, scopri quali categorie pesano di più e confronta le spese con il budget che hai scelto. L’interfaccia è in italiano e si adatta a desktop e telefono.

[Avvio con Docker](#avvio-con-docker) · [Anteprime](#anteprime) · [Guida](docs/guida.md) · [Sviluppo](#sviluppo)

![Panoramica in tema scuro. Il riepilogo di dicembre mostra entrate, uscite, risparmio netto e andamento giornaliero.](docs/immagini/panoramica.webp)

*Le immagini mostrano un account demo con movimenti di esempio.*

## Cosa puoi fare

| Sezione | Come usarla |
| --- | --- |
| **Panoramica** | Scegli un periodo e filtra per gruppo, categoria, tipo di movimento o ricorrenza. Esplora l’andamento nel tempo e apri un gruppo nel grafico a torta per vedere le categorie che lo compongono. |
| **Movimenti** | Registra una spesa, correggila dalla sua riga o importa più movimenti da Excel. Esporta in CSV o HTML tutti i risultati dei filtri attivi, anche quando occupano più pagine. |
| **Budget** | Assegna un limite a un gruppo o a una categoria per un mese o per un intervallo a tua scelta. Il confronto copre l’intero periodo del budget. |
| **Categorie** | Tieni le categorie autonome o raccoglile in gruppi. Puoi riordinarle e assegnare un colore a ogni gruppo per riconoscerlo nei movimenti. |

Per esempio, con un budget di **1.000 €** per il gruppo *Casa*, un pagamento di **700 €** in *Casa/Affitto* lascia **300 €** disponibili. Puoi anche registrare spese senza fissare un limite. Impostare un budget di **0 €** significa invece che la prima spesa supera il limite.

## Avvio con Docker

Servono Git e Docker con Compose. Su Windows e macOS puoi usare Docker Desktop. Esegui i comandi dalla radice del progetto dopo averlo scaricato.

1. **Scarica il progetto.**

   ```sh
   git clone https://github.com/AloscariS/budd_get.git
   cd budd_get
   ```

2. **Copia la configurazione locale.** In PowerShell usa `Copy-Item .env.example .env`. Su macOS o Linux usa `cp .env.example .env`. I valori predefiniti sono pronti per l’accesso da localhost.

3. **Avvia i servizi.** Il backend applica le migrazioni prima di avviare l’API.

   ```sh
   docker compose up --build -d
   docker compose logs backend
   ```

4. **Crea il tuo account** quando nei log compare `Application startup complete`. Sostituisci `mario` con il nome che preferisci. Il comando chiede una password di almeno otto caratteri.

   ```sh
   docker compose exec backend python -m app.cli create-user mario
   ```

5. **Apri [localhost:3000](http://localhost:3000)** e accedi. In **Panoramica → Tutto** puoi esplorare i dieci movimenti contrassegnati con `[Esempio]`. Premi **+** per aggiungere il tuo primo movimento. Il tema si sceglie in **Impostazioni → Aspetto → Tema**.

Per fermare l’app usa `docker compose down`. Per riavviarla usa `docker compose up -d`. I dati restano nel volume `budget_data`. **L’opzione `down -v` elimina il volume e i dati.**

## Anteprime

<details>
<summary>Movimenti · una giornata filtrata</summary>

![Movimenti in tema scuro. La lista del 5 dicembre mostra tre spese di esempio con categoria e importo.](docs/immagini/movimenti.webp)

</details>

<details>
<summary>Categorie · gruppi e colori</summary>

![Categorie in tema scuro. Necessità, Extra ed Entrate raccolgono le rispettive categorie.](docs/immagini/categorie.webp)

</details>

## Gestire l’installazione

- [Importare un file Excel](docs/guida.md#importare-da-excel)
- [Reimpostare la password di un account](docs/guida.md#password-dimenticata)
- [Creare un backup e ripristinarlo](docs/guida.md#backup-e-ripristino)
- [Aggiornare un’installazione esistente](docs/guida.md#aggiornamenti)
- [Pubblicare su un server con HTTPS](docs/guida.md#pubblicazione-su-un-tuo-server) · Docker Compose 2.24.4 o successivo
- [Risolvere i problemi comuni](docs/guida.md#problemi-comuni)

## Sviluppo

Il frontend usa **Next.js e TypeScript**. Il backend usa **FastAPI e SQLAlchemy**, con **SQLite** per i dati e **Alembic** per le migrazioni. Per lo sviluppo locale servono Python 3.13, un ambiente virtuale `.venv` e Node.js 24.

[Avvio senza Docker](docs/guida.md#avvio-per-sviluppatori-senza-docker) · [Test e contributi](docs/guida.md#verifiche-e-contributi) · [Architettura e regole del dominio](docs/architecture.md)

**Licenza** · La licenza del progetto è ancora da definire.
