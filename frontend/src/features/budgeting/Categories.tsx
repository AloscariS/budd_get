import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { api, type Category } from "../../lib/api";
import { CategoryRow, Empty, SectionTitle } from "./components";
import type { Editor } from "./EntryEditor";

export default function Categories({
  cats,
  edit,
  error,
}: {
  cats: Category[];
  edit: (editor: Editor) => void;
  error: (message: string) => void;
}) {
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
      <label className="category-search">
        <Search size={18} />
        <span className="sr-only">Cerca categorie</span>
        <input
          type="search"
          placeholder="Cerca categorie e sottocategorie"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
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
                    <div className="category-children">
                      {cats
                        .filter(
                          (s) =>
                            s.parent_id === c.id && (matches(c) || matches(s)),
                        )
                        .map((s) => (
                          <CategoryRow
                            key={s.id}
                            category={s}
                            edit={(value) => edit({ type: "category", value })}
                            remove={remove}
                          />
                        ))}
                    </div>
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
