import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import { money, type Category } from "../../lib/api";
import { categoryPath } from "./catalog";
import {
  downloadTemplate,
  duplicateWarning,
  importRules,
  readTemplate,
  type Preview,
  type ImportRow,
} from "./excel";

type Props = {
  categories: Category[];
  close: () => void;
  save: (rows: ImportRow[], missing: string | number | null) => Promise<void>;
};

export default function MovementImport({ categories, close, save }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview>();
  const [filename, setFilename] = useState("");
  const [choice, setChoice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const rows = preview?.rows ?? [];
  const missing = rows.filter((r) => r.category_id === null);
  const mixed = missing.some((r) => r.kind !== missing[0].kind);
  const options = categories.filter((c) => c.kind === missing[0]?.kind);
  const ready = preview && !preview.errors.length;
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await task();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function load(file?: File) {
    if (!file || busy) return;
    setFilename(file.name);
    setChoice("");
    setPreview(undefined);
    void run(async () => setPreview(await readTemplate(file, categories)));
  }
  return (
    <dialog
      className="card modal excel-dialog"
      ref={dialog}
      aria-labelledby="excel-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <button
        className="icon-button close"
        disabled={busy}
        aria-label="Chiudi"
        onClick={close}
      >
        <X size={20} />
      </button>
      <div className="excel-heading">
        <span>
          <FileSpreadsheet size={24} />
        </span>
        <h2 id="excel-title">Importa da Excel</h2>
      </div>
      {done ? (
        <div className="excel-success" role="status">
          <CheckCircle2 size={32} />
          <strong>
            {rows.length === 1
              ? "Movimento importato"
              : rows.length + " movimenti importati"}
          </strong>
          <p>Per visualizzarli, verifica il periodo e i filtri in Movimenti.</p>
          <button className="primary" onClick={close}>
            Fine
          </button>
        </div>
      ) : (
        <>
          <div className="excel-guide">
            <button
              className="text-button"
              disabled={busy}
              onClick={() => run(() => downloadTemplate(categories))}
            >
              <Download size={16} />
              Scarica il modello Excel
            </button>
            <p>Compila Nome, Importo e Data per ogni movimento.</p>
            <details className="excel-rules">
              <summary>Regole di compilazione</summary>
              <dl>
                {importRules.map(([label, instruction]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{instruction}</dd>
                  </div>
                ))}
              </dl>
            </details>
            <p className="excel-duplicate-warning">{duplicateWarning}</p>
          </div>
          <input
            hidden
            ref={input}
            type="file"
            accept=".xlsx"
            aria-label="File Excel"
            onChange={(e) => {
              load(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            className="excel-upload"
            disabled={busy}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              load(e.dataTransfer.files[0]);
            }}
            onClick={() => input.current?.click()}
          >
            <Upload size={19} />
            <span>
              {filename || "Scegli o trascina qui il file"}
              <small>
                {filename
                  ? "Scegli un altro file"
                  : "XLSX · fino a 5 MB e 1.000 movimenti"}
              </small>
            </span>
          </button>
          {preview && !ready && (
            <section className="excel-errors" role="alert">
              <strong>
                {preview.errors.length === 1
                  ? "Un errore da correggere"
                  : preview.errors.length + " errori da correggere"}
              </strong>
              <p>
                Correggi il file e caricalo di nuovo. Nessun movimento è stato
                inserito.
              </p>
              <ul className="excel-list">
                {preview.errors.map((message, i) => (
                  <li key={i}>{message}</li>
                ))}
              </ul>
            </section>
          )}
          {ready && (
            <>
              <div className="excel-summary">
                <strong>
                  {rows.length} {rows.length === 1 ? "movimento" : "movimenti"}
                </strong>
                {(["income", "expense"] as const).map((kind) => (
                  <span
                    key={kind}
                    className={
                      kind === "income" ? "positive" : "expense-amount"
                    }
                  >
                    {kind === "income" ? "Entrate" : "Uscite"}{" "}
                    <b>
                      {money(
                        rows
                          .filter((r) => r.kind === kind)
                          .reduce((total, r) => total + r.amount_cents, 0),
                      )}
                    </b>
                  </span>
                ))}
              </div>
              {missing.length > 0 && (
                <section>
                  <strong>Senza categoria ({missing.length})</strong>
                  <ul className="excel-list">
                    {missing.map((r) => (
                      <li key={r.row}>
                        <span>
                          Riga {r.row} · {r.description}
                        </span>
                        <b>
                          {money(
                            r.kind === "expense"
                              ? -r.amount_cents
                              : r.amount_cents,
                          )}
                        </b>
                      </li>
                    ))}
                  </ul>
                  <label>
                    Categoria per tutti i movimenti elencati
                    <select
                      value={choice}
                      disabled={busy}
                      onChange={(e) => setChoice(e.target.value)}
                    >
                      <option value="" disabled>
                        Scegli come procedere
                      </option>
                      <option value="unknown">Mantieni senza categoria</option>
                      {!mixed &&
                        options.map((c) => (
                          <option key={c.id} value={c.id}>
                            {categoryPath(c)}
                          </option>
                        ))}
                    </select>
                  </label>
                  {mixed && (
                    <p>
                      Una sola categoria può contenere solo entrate o solo
                      uscite. Per assegnarla, completa nel file le categorie di
                      uno dei due tipi e ricaricalo.
                    </p>
                  )}
                </section>
              )}
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button className="secondary" disabled={busy} onClick={close}>
              Annulla
            </button>
            <button
              className="primary"
              disabled={busy || !ready || (!!missing.length && !choice)}
              onClick={() =>
                run(async () => {
                  await save(
                    rows,
                    choice === "unknown"
                      ? choice
                      : choice
                        ? Number(choice)
                        : null,
                  );
                  setDone(true);
                })
              }
            >
              {busy ? "Attendi…" : "Importa movimenti"}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
