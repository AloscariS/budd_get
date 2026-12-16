import type { ReactNode } from "react";
import { Wallet, ChartNoAxesCombined } from "lucide-react";
import { money, type Category } from "../../lib/api";

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Wallet size={22} />
      </span>
      budd<span className="brand-light">_get</span>
    </div>
  );
}
export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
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
      <small>
        {featured ? "Entrate meno uscite" : "Nel periodo selezionato"}
      </small>
    </article>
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
  return (
    <div className="category-row">
      <span className="category-marker" />
      <strong>{category.name}</strong>
      {category.system ? (
        <small>Di sistema</small>
      ) : (
        <>
          <button className="text-button" onClick={() => edit(category)}>
            Modifica
          </button>
          <button
            className="text-button muted"
            onClick={() => remove(category)}
          >
            Elimina
          </button>
        </>
      )}
    </div>
  );
}
