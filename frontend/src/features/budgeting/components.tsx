import type { ReactNode } from "react";
import { categoryName } from "./categoryNames";
import {
  ChartNoAxesCombined,
  Plus,
  Pencil,
  Trash2,
  Shapes,
} from "lucide-react";
import { money, type Category } from "../../lib/api";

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
export function Stat({
  title,
  value,
  icon,
  positive,
  featured,
}: {
  title: string;
  value: number;
  icon: ReactNode;
  positive?: boolean;
  featured?: boolean;
}) {
  return (
    <article className={`stat card ${featured ? "featured" : ""}`}>
      <div>
        <span>{title}</span>
        <span className={`stat-icon ${positive ? "income" : ""}`}>{icon}</span>
      </div>
      <strong>{money(value)}</strong>
    </article>
  );
}
export function CategoryRow({
  category,
  edit,
  remove,
  add,
}: {
  category: Category;
  edit: (c: Category) => void;
  remove: (c: Category) => void;
  add?: () => void;
}) {
  const { emoji, name } = categoryName(category.name);
  return (
    <div className="category-row">
      <span className="category-emoji" aria-hidden="true">
        {emoji || <Shapes size={18} />}
      </span>
      <strong>{name}</strong>
      {category.system ? (
        <small>Di sistema</small>
      ) : (
        <>
          <div className="category-actions">
            {add && (
              <button
                className="icon-button"
                onClick={add}
                aria-label={`Aggiungi sottocategoria a ${name}`}
                title="Aggiungi sottocategoria"
              >
                <Plus size={17} />
              </button>
            )}
            <button
              className="icon-button"
              onClick={() => edit(category)}
              aria-label={`Modifica ${name}`}
              title="Modifica"
            >
              <Pencil size={16} />
            </button>
            <button
              className="icon-button danger-action"
              aria-label={`Elimina categoria ${name}`}
              title="Elimina categoria"
              onClick={() => remove(category)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
