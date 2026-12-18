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
    const group =
      record.group_id === null ? undefined : byId.get(record.group_id);
    const kind = group?.kind ?? record.kind;
    if (!kind) throw new Error("Il gruppo è cambiato. Aggiorna la pagina.");
    return { ...record, group, kind };
  });
  return { groups, categories };
}

export function categoryPath(category: Category) {
  if (!category.group || category.group.system) return category.name;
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

export function CategoryLabel({
  category,
  compact,
}: {
  category: Category;
  compact?: boolean;
}) {
  return (
    <span className="tag" style={groupStyle(category.group)}>
      {compact ? category.name : categoryPath(category)}
    </span>
  );
}
