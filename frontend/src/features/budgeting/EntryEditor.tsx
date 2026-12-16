import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { today, type Category, type Movement } from "../../lib/api";
export type Editor =
  | { type: "movement"; value?: Movement }
  | { type: "category"; value?: Category }
  | { type: "budget" }
  | {
      type: "delete";
      value: Category;
      counts: { transactions: number; budgets: number; children: number };
    };

type Props = {
  editor: Editor;
  cats: Category[];
  month: string;
  busy: boolean;
  error: string;
  close: () => void;
  submit: (event: FormEvent<HTMLFormElement>) => void;
  options: () => ReactNode;
  label: (id: number) => string;
};
export default function EntryEditor({
  editor,
  cats,
  month,
  busy,
  error,
  close,
  submit,
  options,
  label,
}: Props) {
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialogRef.current;
    element?.querySelector<HTMLElement>("input, select, button")?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) close();
      if (event.key !== "Tab" || !element) return;
      const items = [
        ...element.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input, select",
        ),
      ];
      const first = items[0],
        last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      }
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, [busy, close]);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        className="modal card"
      >
        <button
          disabled={busy}
          className="close icon-button"
          aria-label="Chiudi"
          onClick={() => close()}
        >
          <X />
        </button>
        <h2 id="dialog-title">
          {editor.type === "movement"
            ? editor.value
              ? "Modifica movimento"
              : "Nuovo movimento"
            : editor.type === "category"
              ? editor.value
                ? "Modifica categoria"
                : "Nuova categoria"
              : editor.type === "budget"
                ? "Imposta un budget"
                : `Elimina ${editor.value.name}`}
        </h2>
        <form onSubmit={submit}>
          {editor.type === "movement" && (
            <>
              <label>
                Descrizione
                <input
                  autoFocus
                  name="description"
                  defaultValue={editor.value?.description}
                  maxLength={200}
                  required
                />
              </label>
              <div className="form-grid">
                <label>
                  Importo (€)
                  <input
                    name="amount"
                    inputMode="decimal"
                    defaultValue={
                      editor.value
                        ? (editor.value.amount_cents / 100).toFixed(2)
                        : ""
                    }
                    placeholder="0,00"
                    required
                  />
                </label>
                <label>
                  Data
                  <input
                    name="date"
                    type="date"
                    defaultValue={editor.value?.date || today()}
                    required
                  />
                </label>
              </div>
              <label>
                Categoria
                <select
                  name="category"
                  aria-label="Categoria"
                  defaultValue={editor.value?.category_id || ""}
                  required
                >
                  <option value="" disabled>
                    Scegli una categoria
                  </option>
                  {options()}
                </select>
              </label>
              {!cats.length && (
                <p>Crea prima una categoria nella sezione Categorie.</p>
              )}
            </>
          )}
          {editor.type === "category" && (
            <>
              <label>
                Nome
                <input
                  autoFocus
                  name="name"
                  defaultValue={editor.value?.name}
                  maxLength={80}
                  required
                />
              </label>
              <div className="form-grid">
                <label>
                  Tipo
                  <select
                    name="kind"
                    defaultValue={editor.value?.kind || "expense"}
                  >
                    <option value="expense">Uscita</option>
                    <option value="income">Entrata</option>
                  </select>
                </label>
                <label>
                  Ordine
                  <input
                    name="position"
                    type="number"
                    min="0"
                    defaultValue={editor.value?.position || 0}
                    required
                  />
                </label>
              </div>
              <label>
                Categoria principale
                <select
                  name="parent"
                  defaultValue={editor.value?.parent_id || ""}
                >
                  <option value="">Nessuna: categoria principale</option>
                  {cats
                    .filter(
                      (c) =>
                        !c.parent_id && !c.system && c.id !== editor.value?.id,
                    )
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.kind === "income" ? "Entrate" : "Uscite"} · {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <small>
                Genitore e sottocategoria devono avere lo stesso tipo.
              </small>
            </>
          )}
          {editor.type === "budget" && (
            <>
              <label>
                Categoria
                <select name="category" aria-label="Categoria" required>
                  <option value="">Scegli una categoria</option>
                  {options()}
                </select>
              </label>
              <label>
                Mese
                <input
                  type="month"
                  name="month"
                  defaultValue={month}
                  required
                />
              </label>
              <label>
                Budget (€)
                <input
                  autoFocus
                  name="amount"
                  inputMode="decimal"
                  placeholder="0,00"
                  required
                />
              </label>
              <p>
                Salvando aggiorni l’eventuale budget della stessa categoria e
                dello stesso mese. Zero è un obiettivo esplicito.
              </p>
            </>
          )}
          {editor.type === "delete" && (
            <>
              <p>
                Sono associati{" "}
                <strong>{editor.counts.transactions} movimenti</strong> e{" "}
                <strong>{editor.counts.budgets} budget</strong>.
              </p>
              {editor.counts.children ? (
                <p className="error">
                  Prima sposta o elimina le {editor.counts.children}{" "}
                  sottocategorie.
                </p>
              ) : (
                <>
                  <p>
                    I budget associati verranno rimossi. Scegli come gestire i
                    movimenti:
                  </p>
                  <label>
                    Azione
                    <select name="action">
                      <option value="unknown">Assegna a Unknown</option>
                      <option value="reassign">
                        Riassegna a un’altra categoria
                      </option>
                      <option value="delete">Elimina i movimenti</option>
                    </select>
                  </label>
                  <label>
                    Destinazione (per riassegnazione)
                    <select name="target">
                      <option value="">Scegli una destinazione</option>
                      {cats
                        .filter(
                          (c) =>
                            c.id !== editor.value.id &&
                            c.kind === editor.value.kind,
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {label(c.id)}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              )}
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => close()}
            >
              Annulla
            </button>
            <button
              className="primary"
              disabled={
                busy || (editor.type === "delete" && editor.counts.children > 0)
              }
            >
              {busy
                ? "Salvataggio…"
                : editor.type === "delete"
                  ? "Conferma eliminazione"
                  : "Salva"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
