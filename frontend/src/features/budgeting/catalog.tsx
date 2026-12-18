import type { CSSProperties } from "react";
import {
  api,
  type Category,
  type CategoryRecord,
  type Group,
} from "../../lib/api";

export async function fetchCatalog() {
  const [groups, records] = await Promise.all([
    api<Group[]>("/groups"),
    api<CategoryRecord[]>("/categories"),
  ]);
  const byId = new Map(groups.map((group) => [group.id, group]));
  const categories = records.map((record) => {
    const group = byId.get(record.group_id);
    if (!group) throw new Error("Il gruppo è cambiato. Aggiorna la pagina.");
    return { ...record, group };
  });
  return { groups, categories };
}

export function categoryPath(category: Category) {
  return category.group.name + "/" + category.name;
}

export function groupStyle(group?: Group): CSSProperties | undefined {
  if (!group?.color) return undefined;
  return {
    borderInlineStart: "4px solid " + group.color,
    backgroundColor:
      "color-mix(in srgb, " + group.color + " 15%, var(--surface))",
    color: "var(--text)",
  };
}

export function CategoryLabel({ category }: { category: Category }) {
  return (
    <span className="tag" style={groupStyle(category.group)}>
      {categoryPath(category)}
    </span>
  );
}
