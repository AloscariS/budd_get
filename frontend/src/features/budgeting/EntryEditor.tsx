import {
  useEffect,
  useEffectEvent,
  useState,
  useRef,
  type FormEvent,
} from "react";
import { categoryPath, groupStyle, CategoryLabel } from "./catalog";
import GroupRemoval from "./GroupRemoval";
import CategoryFields, { GroupFields } from "./CategoryFields";
import MovementCategoryPicker from "./MovementCategoryPicker";
import { X } from "lucide-react";
import {
  monthRange,
  today,
  type Category,
  type Group,
  type DeletionPreview,
  type Movement,
} from "../../lib/api";
export type Editor =
  | { type: "movement"; value?: Movement }
  | { type: "category"; value?: Category; group?: Group }
  | { type: "group"; value?: Group }
  | {
      type: "deleteGroup";
      value: Group;
      counts: DeletionPreview;
    }
  | { type: "budget" }
  | {
      type: "delete";
      value: Category;
      counts: DeletionPreview;
    };

function formValues(form: HTMLFormElement) {
  return JSON.stringify([...new FormData(form)]);
}

type Props = {
  editor: Editor;
  cats: Category[];
  month: string;
  busy: boolean;
  error: string;
  close: () => void;
  submit: (event: FormEvent<HTMLFormElement>) => void;
  groups: Group[];
};
export default function EntryEditor({
  editor,
  cats,
  month,
  busy,
  error,
  close,
  submit,
  groups,
}: Props) {
  const [customBudget, setCustomBudget] = useState(false);
  const [action, setAction] = useState("unknown");
  const [target, setTarget] = useState("");
  const [scope, id] = target.split(":");
  const selectedGroup =
    scope === "group"
      ? groups.find((g) => g.id === Number(id))
      : cats.find((c) => c.id === Number(id))?.group;
  const dialogRef = useRef<HTMLElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const discardRef = useRef<HTMLDialogElement>(null);
  const initialValues = useRef<string>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const isCatalogEditor = editor.type === "group" || editor.type === "category";

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const element = dialogRef.current;
    if (formRef.current) initialValues.current = formValues(formRef.current);
    const first = element?.querySelector<HTMLElement>("input, select, button");
    if (element && !element.contains(previous)) first?.focus();
    const keydown = (event: KeyboardEvent) => handleKeyDown(event);
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      previous?.focus();
    };
  }, []);

  function requestClose() {
    if (busy) return;
    if (
      isCatalogEditor &&
      formRef.current &&
      initialValues.current !== formValues(formRef.current)
    ) {
      setEmojiOpen(false);
      discardRef.current?.showModal();
      return;
    }
    close();
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const element = dialogRef.current;
    if (!element || discardRef.current?.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (!event.repeat) requestClose();
      return;
    }
    if (event.key !== "Tab") return;
    const items = [
      ...element.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not([type=hidden]):not(:disabled), select:not(:disabled)",
      ),
    ];
    const first = items[0],
      last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget || busy) return;
        if (emojiOpen) setEmojiOpen(false);
        else requestClose();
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
          onClick={requestClose}
        >
          <X />
        </button>
        <h2 id="dialog-title">
          {editor.type === "movement" ? (
            editor.value ? (
              "Modifica movimento"
            ) : (
              "Nuovo movimento"
            )
          ) : editor.type === "group" ? (
            editor.value ? (
              "Modifica gruppo"
            ) : (
              "Nuovo gruppo"
            )
          ) : editor.type === "category" ? (
            editor.value ? (
              "Modifica categoria"
            ) : (
              "Nuova categoria"
            )
          ) : editor.type === "budget" ? (
            "Imposta un budget"
          ) : editor.type === "deleteGroup" ? (
            "Elimina gruppo " + editor.value.name
          ) : (
            <>
              Elimina <CategoryLabel category={editor.value} />
            </>
          )}
        </h2>
        <form ref={formRef} onSubmit={submit}>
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
              />
              {!cats.some((category) => !category.group?.system) && (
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
          {editor.type === "group" && <GroupFields value={editor.value} />}
          {editor.type === "category" && (
            <CategoryFields
              value={editor.value}
              group={editor.group}
              groups={groups}
              emojiOpen={emojiOpen}
              setEmojiOpen={setEmojiOpen}
              dialogRef={dialogRef}
            />
          )}
          {editor.type === "budget" && (
            <>
              <label>
                Gruppo o categoria
                <select
                  name="target"
                  aria-label="Gruppo o categoria"
                  value={target}
                  onChange={(event) => setTarget(event.target.value)}
                  style={groupStyle(selectedGroup)}
                  required
                >
                  <option value="">Scegli un gruppo o una categoria</option>
                  {cats.some((c) => !c.group) && (
                    <optgroup label="Senza gruppo">
                      {cats
                        .filter((c) => !c.group)
                        .map((c) => (
                          <option key={c.id} value={"category:" + c.id}>
                            {c.name}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {groups.map((g) => (
                    <optgroup key={g.id} label={g.name}>
                      <option style={groupStyle(g)} value={"group:" + g.id}>
                        Gruppo · {g.name}
                      </option>
                      {cats
                        .filter((c) => c.group_id === g.id)
                        .map((c) => (
                          <option
                            style={groupStyle(g)}
                            key={c.id}
                            value={"category:" + c.id}
                          >
                            {categoryPath(c)}
                          </option>
                        ))}
                    </optgroup>
                  ))}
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
                Il salvataggio aggiorna il budget dello stesso gruppo o
                categoria per il periodo scelto. Zero è un obiettivo esplicito.
              </p>
            </>
          )}
          {editor.type === "deleteGroup" && (
            <GroupRemoval
              group={editor.value}
              counts={editor.counts}
              groups={groups}
            />
          )}
          {editor.type === "delete" && (
            <>
              <p>
                Sono associati{" "}
                <strong>{editor.counts.transactions} movimenti</strong> e{" "}
                <strong>{editor.counts.budgets} budget</strong>.
              </p>

              <p>
                I budget associati verranno rimossi. Scegli come gestire i
                movimenti.
              </p>
              <label>
                Azione
                <select
                  name="action"
                  value={action}
                  onChange={(e) => setAction(e.target.value)}
                >
                  <option value="unknown">Lascia senza categoria</option>
                  <option value="reassign">
                    Riassegna a un’altra categoria
                  </option>
                  <option value="delete">Elimina i movimenti</option>
                </select>
              </label>
              {action === "delete" && editor.counts.transactions > 0 && (
                <p>
                  I movimenti di “{categoryPath(editor.value)}” verranno
                  eliminati definitivamente.
                </p>
              )}
              {action === "reassign" && (
                <label>
                  Destinazione
                  <select
                    name="target"
                    required
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    style={groupStyle(
                      cats.find((c) => c.id === Number(target))?.group,
                    )}
                  >
                    <option value="">Scegli una destinazione</option>
                    {cats
                      .filter(
                        (c) =>
                          !c.group?.system &&
                          c.id !== editor.value.id &&
                          c.kind === editor.value.kind,
                      )
                      .map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          style={groupStyle(c.group)}
                        >
                          {categoryPath(c)}
                        </option>
                      ))}
                  </select>
                </label>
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
              onClick={requestClose}
            >
              Annulla
            </button>
            <button className="primary" disabled={busy}>
              {busy
                ? "Salvataggio…"
                : editor.type === "delete" || editor.type === "deleteGroup"
                  ? "Conferma eliminazione"
                  : "Salva"}
            </button>
          </div>
        </form>
      </section>
      {isCatalogEditor && (
        <dialog
          ref={discardRef}
          className="card modal discard-dialog"
          aria-labelledby="discard-title"
          aria-describedby="discard-description"
        >
          <h2 id="discard-title">Modifiche non salvate</h2>
          <p id="discard-description">
            Vuoi uscire senza salvare le modifiche?
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="primary"
              onClick={() => discardRef.current?.close()}
            >
              Continua a modificare
            </button>
            <button type="button" className="secondary" onClick={close}>
              Esci senza salvare
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
