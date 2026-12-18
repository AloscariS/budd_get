import type { ReactNode } from "react";
import { CategoryLabel, categoryPath } from "./catalog";
import { ChartNoAxesCombined, Trash2 } from "lucide-react";
import type { Category } from "../../lib/api";

export function Brand() {
  return (
    <span className="brand">
      <img
        className="brand-icon"
        src="/logo.svg"
        alt=""
        width={37}
        height={37}
      />
      <span className="brand-name">budd_get</span>
    </span>
  );
}
export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <div className="empty-symbol">
        <ChartNoAxesCombined size={26} strokeWidth={1.5} />
      </div>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
export function CategoryRow({
  category,
  edit,
  remove,
}: {
  category: Category;
  edit: (c: Category) => void;
  remove: (c: Category) => void;
}) {
  const name = categoryPath(category);
  return (
    <div className="category-row category-editable">
      <CategoryLabel category={category} compact />
      {!category.group && (
        <small>{category.kind === "income" ? "Entrata" : "Uscita"}</small>
      )}
      <button
        className="category-edit"
        aria-label={"Modifica categoria " + name}
        onClick={() => edit(category)}
      />
      <div className="category-actions">
        <button
          className="icon-button danger-action"
          aria-label={"Elimina categoria " + name}
          title="Elimina categoria"
          onClick={() => remove(category)}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}
