import { useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, Search } from "lucide-react";
import { api, type Category } from "../../lib/api";
import { CategoryRow, Empty, SectionTitle } from "./components";
import type { Editor } from "./EntryEditor";

export default function Categories({
  cats,
  edit,
  error,
  busy,
  reorder,
}: {
  cats: Category[];
  edit: (editor: Editor) => void;
  error: (message: string) => void;
  busy: boolean;
  reorder: (parent: number, ids: number[]) => Promise<void>;
}) {
  const [ordering, setOrdering] = useState(false);
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase("it");
  const matches = (c: Category) =>
    c.name.toLocaleLowerCase("it").includes(query);
  async function remove(category: Category) {
    error("");
    try {
      const counts = await api<{
        transactions: number;
        budgets: number;
        children: number;
      }>(`/categories/${category.id}/deletion`);
      edit({ type: "delete", value: category, counts });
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
            placeholder="Cerca categorie e sottocategorie"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <button
          className="secondary"
          aria-pressed={ordering}
          onClick={() => {
            setSearch("");
            setOrdering(!ordering);
          }}
        >
          <GripVertical size={17} />
          {ordering ? "Fine riordino" : "Riordina sottocategorie"}
        </button>
      </div>
      <div className="category-columns">
        {(["income", "expense"] as const).map((kind) => {
          const roots = cats.filter((c) => c.kind === kind && !c.parent_id);
          const visible = roots.filter(
            (c) =>
              matches(c) ||
              cats.some((s) => s.parent_id === c.id && matches(s)),
          );
          const children = cats.filter(
            (c) => c.kind === kind && c.parent_id,
          ).length;
          return (
            <section key={kind} className="card category-panel">
              <SectionTitle
                title={kind === "income" ? "Entrate" : "Uscite"}
                subtitle={`${roots.length} ${roots.length === 1 ? "categoria" : "categorie"} · ${children} ${children === 1 ? "sottocategoria" : "sottocategorie"}`}
                action={
                  <button
                    className="icon-button"
                    aria-label={`Aggiungi categoria ${kind === "income" ? "entrata" : "uscita"}`}
                    title="Aggiungi categoria"
                    onClick={() => edit({ type: "category", kind })}
                  >
                    <Plus size={19} />
                  </button>
                }
              />
              <div className="category-list">
                {visible.map((c) => (
                  <div className="category-group" key={c.id}>
                    <CategoryRow
                      category={c}
                      edit={(value) => edit({ type: "category", value })}
                      remove={remove}
                      add={
                        !c.system
                          ? () => edit({ type: "category", parent: c })
                          : undefined
                      }
                    />
                    {ordering ? (
                      <ChildOrder
                        parent={c.id}
                        items={cats.filter((s) => s.parent_id === c.id)}
                        busy={busy}
                        save={reorder}
                      />
                    ) : (
                      <div className="category-children">
                        {cats
                          .filter(
                            (s) =>
                              s.parent_id === c.id &&
                              (matches(c) || matches(s)),
                          )
                          .map((s) => (
                            <CategoryRow
                              key={s.id}
                              category={s}
                              edit={(value) =>
                                edit({ type: "category", value })
                              }
                              remove={remove}
                            />
                          ))}
                      </div>
                    )}
                  </div>
                ))}
                {!visible.length && (
                  <Empty
                    title={query ? "Nessun risultato" : "Nessuna categoria"}
                    text={
                      query
                        ? "Prova con un altro nome."
                        : "Usa + per creare una categoria."
                    }
                  />
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}

function ChildOrder({
  parent,
  items,
  busy,
  save,
}: {
  parent: number;
  items: Category[];
  busy: boolean;
  save: (parent: number, ids: number[]) => Promise<void>;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  function move(from: number, to: number) {
    if (busy || from === to) return;
    const ids = items.map((c) => c.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void save(parent, ids);
  }
  return (
    <div className="category-children">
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
          <strong>{item.name}</strong>
          <button
            className="icon-button"
            disabled={busy || index === 0}
            aria-label={"Sposta su " + item.name}
            onClick={() => move(index, index - 1)}
          >
            <ArrowUp size={17} />
          </button>
          <button
            className="icon-button"
            disabled={busy || index === items.length - 1}
            aria-label={"Sposta giù " + item.name}
            onClick={() => move(index, index + 1)}
          >
            <ArrowDown size={17} />
          </button>
        </div>
      ))}
    </div>
  );
}
