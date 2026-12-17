import { useRef, useState } from "react";
import { Smile } from "lucide-react";
import type { Category } from "../../lib/api";
import { useDismissible } from "./useDismissible";
import { categoryName } from "./categoryNames";

const emojis = [
  ["🏠", "Casa"],
  ["🛒", "Spesa"],
  ["🍽️", "Ristoranti"],
  ["☕", "Caffè"],
  ["🚗", "Auto"],
  ["🚌", "Trasporti"],
  ["🩺", "Salute"],
  ["💊", "Farmacia"],
  ["🎬", "Cinema"],
  ["🎮", "Giochi"],
  ["🎁", "Regali"],
  ["✈️", "Viaggi"],
  ["🏋️", "Sport"],
  ["📚", "Libri"],
  ["👕", "Abbigliamento"],
  ["🐾", "Animali"],
  ["💼", "Lavoro"],
  ["💰", "Entrate"],
  ["💡", "Bollette"],
  ["📱", "Telefono"],
  ["🎵", "Musica"],
  ["🎓", "Formazione"],
  ["🌱", "Risparmio"],
  ["⭐", "Altro"],
];

export default function CategoryFields({
  value,
  parent,
  kind: initialKind = "expense",
  cats,
}: {
  value?: Category;
  parent?: Category;
  kind?: Category["kind"];
  cats: Category[];
}) {
  const initial = categoryName(value?.name || "");
  const [emoji, setEmoji] = useState(initial.emoji);
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismissible(open, panel, trigger, () => setOpen(false));
  const [kind, setKind] = useState(value?.kind || parent?.kind || initialKind);
  const [parentId, setParentId] = useState(
    String(value?.parent_id || parent?.id || ""),
  );
  const hasChildren = cats.some((c) => c.parent_id === value?.id);
  return (
    <>
      <div className="category-name-field">
        <button
          type="button"
          className="emoji-trigger"
          ref={trigger}
          aria-label="Scegli emoji"
          aria-expanded={open}
          aria-controls="emoji-picker"
          title="Scegli emoji (facoltativa)"
          onClick={() => setOpen(!open)}
        >
          {emoji || <Smile size={25} />}
        </button>
        <input type="hidden" name="emoji" value={emoji} />
        <label>
          Nome
          <input
            autoFocus
            name="name"
            defaultValue={initial.name}
            maxLength={80 - emoji.length - (emoji ? 1 : 0)}
            required
            pattern=".*\S.*"
          />
        </label>
      </div>
      {open && (
        <div
          id="emoji-picker"
          ref={panel}
          className="emoji-picker"
          role="group"
          aria-label="Emoji della categoria"
        >
          <div className="emoji-grid">
            {emojis.map(([icon, name]) => (
              <button
                key={icon}
                type="button"
                aria-label={`Emoji ${name}`}
                aria-pressed={emoji === icon}
                title={name}
                onClick={() => {
                  setEmoji(icon);
                  setOpen(false);
                }}
              >
                {icon}
              </button>
            ))}
          </div>
          <label>
            Emoji personalizzata
            <input
              aria-label="Emoji personalizzata"
              placeholder="Incolla un’emoji"
              value={emoji}
              onChange={(e) => {
                const candidate = categoryName(e.target.value.trim());
                setEmoji(candidate.emoji);
              }}
            />
          </label>
          <button
            className="text-button"
            type="button"
            onClick={() => {
              setEmoji("");
              setOpen(false);
            }}
          >
            Rimuovi emoji
          </button>
        </div>
      )}
      <div className="form-grid">
        <label>
          Tipo
          <select
            name="kind"
            aria-label="Tipo"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Category["kind"]);
              setParentId("");
            }}
          >
            <option value="expense">Uscita</option>
            <option value="income">Entrata</option>
          </select>
        </label>
        {value ? (
          <label>
            Ordine
            <input
              name="position"
              type="number"
              min="0"
              defaultValue={value.position}
              required
            />
          </label>
        ) : (
          <input
            type="hidden"
            name="position"
            value={cats.reduce(
              (position, category) =>
                category.kind === kind &&
                category.parent_id === (Number(parentId) || null)
                  ? Math.max(position, category.position + 1)
                  : position,
              0,
            )}
          />
        )}
      </div>
      <label>
        Categoria principale
        <select
          name="parent"
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
        >
          <option value="">Nessuna: categoria principale</option>
          {!hasChildren &&
            cats
              .filter(
                (c) =>
                  !c.parent_id &&
                  !c.system &&
                  c.id !== value?.id &&
                  c.kind === kind,
              )
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.kind === "income" ? "Entrate" : "Uscite"} · {c.name}
                </option>
              ))}
        </select>
      </label>
      <small>
        {hasChildren
          ? "Sposta o elimina le sottocategorie prima di spostare questa categoria."
          : "Sono disponibili due livelli: categoria e sottocategoria."}
      </small>
    </>
  );
}
