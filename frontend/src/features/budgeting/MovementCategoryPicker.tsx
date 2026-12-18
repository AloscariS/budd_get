import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Category } from "../../lib/api";
import { categoryPath, groupStyle } from "./catalog";
import { useDismissible } from "./useDismissible";

const searchText = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("it");

export default function MovementCategoryPicker({
  categories,
  initialId,
}: {
  categories: Category[];
  initialId?: number;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(initialId);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  useDismissible(open, panel, input, () => setOpen(false));
  const options = categories.filter((c) => !c.group?.system);
  const results = options.filter((category) =>
    searchText(query.trim())
      .split(/\s+/)
      .every((term) => searchText(categoryPath(category)).includes(term)),
  );
  const current = categories.find((category) => category.id === selected);
  const activeId = results[active]
    ? `${id}-option-${results[active].id}`
    : undefined;

  useEffect(() => {
    input.current?.setCustomValidity(
      !current ? "Seleziona una categoria dai risultati." : "",
    );
  }, [current]);
  useEffect(() => {
    if (open && activeId)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId, open]);

  function show() {
    if (open) return;
    setQuery("");
    setActive(-1);
    setOpen(true);
  }
  function choose(category: Category) {
    setSelected(category.id);
    setOpen(false);
  }

  return (
    <div className="movement-category-picker" ref={panel}>
      <label htmlFor={id}>Categoria</label>
      <div className="movement-category-input">
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? `${id}-options` : undefined}
          aria-activedescendant={open ? activeId : undefined}
          aria-required="true"
          autoComplete="off"
          placeholder="Cerca una categoria"
          style={open ? undefined : groupStyle(current?.group)}
          value={open ? query : current ? categoryPath(current) : ""}
          onFocus={show}
          onClick={show}
          onBlur={() => setOpen(false)}
          onChange={(event) => {
            setOpen(true);
            setSelected(undefined);
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (!open) {
                show();
                setActive(0);
                return;
              }
              const next = event.key === "ArrowDown" ? active + 1 : active - 1;
              setActive(
                results.length
                  ? Math.max(0, Math.min(next, results.length - 1))
                  : -1,
              );
            }
            if (event.key === "Enter" && open) {
              event.preventDefault();
              const choice = results[Math.max(active, 0)];
              if (choice) choose(choice);
            }
          }}
        />
        <ChevronDown size={16} aria-hidden="true" />
      </div>
      <input type="hidden" name="category" value={selected ?? ""} />
      {open && (
        <>
          <ul
            id={`${id}-options`}
            role="listbox"
            aria-label="Categorie disponibili"
          >
            {results.map((category, index) => (
              <li
                key={category.id}
                id={`${id}-option-${category.id}`}
                role="option"
                aria-selected={selected === category.id}
                data-active={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(category)}
              >
                <span style={groupStyle(category.group)}>
                  {categoryPath(category)}
                </span>
              </li>
            ))}
          </ul>
          {!results.length && (
            <small role="status">Nessuna categoria trovata.</small>
          )}
        </>
      )}
    </div>
  );
}
