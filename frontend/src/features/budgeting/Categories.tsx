import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Plus,
  Search,
  Pencil,
  Trash2,
} from "lucide-react";
import { CategoryLabel, categoryPath } from "./catalog";
import {
  api,
  type Category,
  type Group,
  type DeletionPreview,
} from "../../lib/api";
import { CategoryRow, Empty, SectionTitle } from "./components";
import type { Editor } from "./EntryEditor";

export default function Categories({
  cats,
  groups,
  edit,
  error,
  busy,
  reorder,
}: {
  cats: Category[];
  groups: Group[];
  edit: (editor: Editor) => void;
  error: (message: string) => void;
  busy: boolean;
  reorder: (groupId: number, ids: number[]) => Promise<void>;
}) {
  const [ordering, setOrdering] = useState(false);
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase("it");
  const matches = (name: string) =>
    name.toLocaleLowerCase("it").includes(query);
  const standalone = cats.filter((c) => !c.group && matches(c.name));
  const panels = groups
    .map((group) => ({
      group,
      items: cats.filter(
        (c) => c.group_id === group.id && matches(categoryPath(c)),
      ),
    }))
    .filter(({ group, items }) => matches(group.name) || items.length);
  async function remove(item: Category | Group) {
    error("");
    try {
      const category = "group_id" in item;
      const path = category ? "/categories/" : "/groups/";
      const counts = await api<DeletionPreview>(path + item.id + "/deletion");
      const name = category ? categoryPath(item) : item.name;
      if (counts.name !== name || counts.kind !== item.kind)
        throw new Error(
          "Il nome o il tipo è cambiato. Aggiorna la pagina prima di procedere.",
        );
      if (category) edit({ type: "delete", value: item, counts });
      else edit({ type: "deleteGroup", value: item, counts });
    } catch (e) {
      error((e as Error).message);
    }
  }
  return (
    <>
      <div className="category-tools">
        <label className="category-search">
          <Search size={18} />
          <span className="sr-only">Cerca categorie</span>
          <input
            disabled={ordering}
            type="search"
            placeholder="Cerca gruppi e categorie"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button
          className="secondary"
          onClick={() => edit({ type: "category" })}
        >
          <Plus size={17} />
          Nuova categoria
        </button>
        <button
          className="secondary"
          disabled={!groups.length && !ordering}
          aria-pressed={ordering}
          onClick={() => {
            setSearch("");
            setOrdering(!ordering);
          }}
        >
          <GripVertical size={17} />
          {ordering ? "Fine riordino" : "Riordina categorie"}
        </button>
      </div>
      <div className="category-columns">
        {panels.map(({ group, items }) => (
          <section
            className="card category-panel"
            style={{ borderTopColor: group.color ?? undefined }}
            key={group.id}
          >
            <SectionTitle
              title={group.name}
              subtitle={
                (group.kind === "income" ? "Entrata" : "Uscita") +
                " · " +
                items.length +
                (items.length === 1 ? " categoria" : " categorie")
              }
              action={
                <div className="category-actions">
                  <button
                    className="icon-button"
                    aria-label={"Aggiungi categoria a " + group.name}
                    title="Aggiungi categoria"
                    onClick={() => edit({ type: "category", group })}
                  >
                    <Plus size={19} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={"Modifica gruppo " + group.name}
                    title="Modifica gruppo"
                    onClick={() => edit({ type: "group", value: group })}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="icon-button danger-action"
                    aria-label={"Elimina gruppo " + group.name}
                    title="Elimina gruppo"
                    onClick={() => remove(group)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              }
            />
            <div className="category-list">
              {!items.length ? (
                <button
                  className="text-button"
                  onClick={() => edit({ type: "category", group })}
                >
                  Aggiungi la prima categoria
                </button>
              ) : ordering ? (
                <CategoryOrder
                  groupId={group.id}
                  items={items}
                  busy={busy}
                  save={reorder}
                />
              ) : (
                items.map((c) => (
                  <CategoryRow
                    key={c.id}
                    category={c}
                    edit={(value) => edit({ type: "category", value })}
                    remove={remove}
                  />
                ))
              )}
            </div>
          </section>
        ))}
      </div>
      {standalone.length > 0 && (
        <section className="card standalone-panel">
          <SectionTitle title="Senza gruppo" />
          <div className="standalone-list">
            {standalone.map((c) => (
              <CategoryRow
                key={c.id}
                category={c}
                edit={(value) => edit({ type: "category", value })}
                remove={remove}
              />
            ))}
          </div>
        </section>
      )}
      {!panels.length && !standalone.length && (
        <Empty
          title={query ? "Nessun risultato" : "Nessuna categoria"}
          text={
            query
              ? "Prova con un altro nome."
              : "Crea una categoria o aggiungi un gruppo per organizzarne diverse."
          }
        />
      )}
    </>
  );
}

function CategoryOrder({
  groupId,
  items,
  busy,
  save,
}: {
  groupId: number;
  items: Category[];
  busy: boolean;
  save: (groupId: number, ids: number[]) => Promise<void>;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  function move(from: number, to: number) {
    if (busy || from === to) return;
    const ids = items.map((c) => c.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void save(groupId, ids);
  }
  return (
    <div>
      {items.map((item, index) => (
        <div
          key={item.id}
          className={
            "category-row sort-row" + (index === target ? " drop-target" : "")
          }
          draggable={!busy && items.length > 1}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", item.name);
            setDragging(index);
          }}
          onDragOver={(event) => {
            if (dragging === null) return;
            event.preventDefault();
            setTarget(index);
          }}
          onDrop={(event) => {
            event.preventDefault();
            if (dragging !== null) move(dragging, index);
            setTarget(null);
          }}
          onDragEnd={() => {
            setDragging(null);
            setTarget(null);
          }}
        >
          <GripVertical size={17} />
          <CategoryLabel category={item} compact />
          <button
            className="icon-button"
            disabled={busy || index === 0}
            aria-label={"Sposta su " + categoryPath(item)}
            onClick={() => move(index, index - 1)}
          >
            <ArrowUp size={17} />
          </button>
          <button
            className="icon-button"
            disabled={busy || index === items.length - 1}
            aria-label={"Sposta giù " + categoryPath(item)}
            onClick={() => move(index, index + 1)}
          >
            <ArrowDown size={17} />
          </button>
        </div>
      ))}
    </div>
  );
}
