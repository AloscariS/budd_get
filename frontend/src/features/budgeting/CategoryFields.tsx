import { useRef, useState, type RefObject } from "react";
import { Smile } from "lucide-react";
import type { Category, Group } from "../../lib/api";
import { useDismissible } from "./useDismissible";
import { groupStyle } from "./catalog";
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
  group,
  groups,
  emojiOpen,
  setEmojiOpen,
  dialogRef,
}: {
  value?: Category;
  group?: Group;
  groups: Group[];
  emojiOpen: boolean;
  setEmojiOpen: (open: boolean) => void;
  dialogRef: RefObject<HTMLElement | null>;
}) {
  const initial = categoryName(value?.name || "");
  const [emoji, setEmoji] = useState(initial.emoji);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useDismissible(
    emojiOpen,
    panel,
    trigger,
    () => setEmojiOpen(false),
    dialogRef,
  );
  const [groupId, setGroupId] = useState(value?.group_id ?? group?.id);
  const selected = groups.find((g) => g.id === groupId);
  return (
    <>
      <div className="category-name-field">
        <button
          type="button"
          className="emoji-trigger"
          ref={trigger}
          aria-label="Scegli emoji"
          aria-expanded={emojiOpen}
          aria-controls="emoji-picker"
          title="Scegli emoji (facoltativa)"
          onClick={() => setEmojiOpen(!emojiOpen)}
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
      {emojiOpen && (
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
                  setEmojiOpen(false);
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
              setEmojiOpen(false);
            }}
          >
            Rimuovi emoji
          </button>
        </div>
      )}
      <label>
        Gruppo
        <select
          style={groupStyle(selected)}
          name="group"
          aria-label="Gruppo"
          value={groupId ?? ""}
          onChange={(event) =>
            setGroupId(Number(event.target.value) || undefined)
          }
        >
          <option value="">Senza gruppo</option>
          {groups.map((g) => (
            <option style={groupStyle(g)} key={g.id} value={g.id}>
              {g.name} · {g.kind === "income" ? "Entrata" : "Uscita"}
            </option>
          ))}
        </select>
      </label>
      {!selected && <KindField kind={value?.kind} />}
      {value && value.group_id !== (selected?.id ?? null) && (
        <small>
          Lo spostamento aggiorna anche i movimenti storici. I budget della
          categoria la seguono.
        </small>
      )}
    </>
  );
}

function KindField({ kind }: { kind?: Group["kind"] }) {
  return (
    <label>
      Tipo
      <select name="kind" aria-label="Tipo" required defaultValue={kind ?? ""}>
        <option value="" disabled>
          Scegli il tipo
        </option>
        <option value="expense">Uscita</option>
        <option value="income">Entrata</option>
      </select>
    </label>
  );
}

export function GroupFields({ value }: { value?: Group }) {
  const [colored, setColored] = useState(!!value?.color);
  return (
    <>
      <label>
        Nome del gruppo
        <input
          name="name"
          required
          maxLength={80}
          pattern=".*\S.*"
          defaultValue={value?.name}
          placeholder="Es. Casa"
        />
      </label>
      <KindField kind={value?.kind} />
      {value && (
        <small>
          Puoi cambiare il tipo solo se il gruppo e le sue categorie non hanno
          movimenti o budget.
        </small>
      )}
      <label className="check-inline">
        <input
          type="checkbox"
          name="colored"
          checked={colored}
          onChange={(e) => setColored(e.target.checked)}
        />
        Colore personalizzato
      </label>
      <label hidden={!colored} className="group-color">
        Colore del gruppo
        <input
          type="color"
          disabled={!colored}
          name="color"
          defaultValue={value?.color ?? "#117461"}
        />
      </label>
    </>
  );
}
