import {
  useEffect,
  useState,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import CategoryFields from "./CategoryFields";
import MovementCategoryPicker from "./MovementCategoryPicker";
import { X } from "lucide-react";
import { monthRange, today, type Category, type Movement } from "../../lib/api";
export type Editor =
  | { type: "movement"; value?: Movement }
  | {
      type: "category";
      value?: Category;
      parent?: Category;
      kind?: Category["kind"];
    }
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
  const [customBudget, setCustomBudget] = useState(false);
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
          "button:not(:disabled), input:not([type=hidden]), select",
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
                : editor.parent
                  ? "Nuova sottocategoria"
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
              <MovementCategoryPicker
                categories={cats}
                initialId={editor.value?.category_id}
                label={label}
              />
              {!cats.some((category) => !category.system) && (
                <p>Crea prima una categoria nella sezione Categorie.</p>
              )}
              <label className="check-inline">
                <input
                  type="checkbox"
                  name="recurring"
                  defaultChecked={editor.value?.recurring}
                />
                Movimento ricorrente
              </label>
            </>
          )}
          {editor.type === "category" && (
            <CategoryFields
              value={editor.value}
              parent={editor.parent}
              kind={editor.kind}
              cats={cats}
            />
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
                Nome del budget (facoltativo)
                <input
                  name="name"
                  maxLength={80}
                  placeholder="Es. Vacanze estive"
                />
              </label>
              <label>
                Periodo
                <select
                  value={customBudget ? "custom" : "month"}
                  onChange={(e) => setCustomBudget(e.target.value === "custom")}
                >
                  <option value="month">Mese</option>
                  <option value="custom">Intervallo di date</option>
                </select>
              </label>
              {customBudget ? (
                <div className="form-grid">
                  <label>
                    Dal
                    <input
                      name="start"
                      type="date"
                      defaultValue={monthRange(month).start}
                      required
                    />
                  </label>
                  <label>
                    Al
                    <input
                      name="end"
                      type="date"
                      defaultValue={monthRange(month).end}
                      required
                    />
                  </label>
                </div>
              ) : (
                <label>
                  Mese
                  <input
                    type="month"
                    name="month"
                    defaultValue={month}
                    required
                  />
                </label>
              )}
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
                dello stesso periodo. Zero è un obiettivo esplicito.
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
                      <option value="unknown">Lascia senza categoria</option>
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
                            !c.system &&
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
