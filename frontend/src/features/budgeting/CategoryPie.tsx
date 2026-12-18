import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { money, type Category } from "../../lib/api";
import { Empty, SectionTitle } from "./components";

type Props = {
  kind: Category["kind"];
  categories: Category[];
  breakdown: { id: number; amount: number }[];
};
const percent = new Intl.NumberFormat("it-IT", {
  style: "percent",
  maximumFractionDigits: 1,
});

function groupAmounts({ kind, categories, breakdown }: Props) {
  const amounts = new Map(breakdown.map((row) => [row.id, row.amount]));
  const children = new Map<number, Category[]>();
  for (const category of categories) {
    if (category.parent_id) {
      const siblings = children.get(category.parent_id) ?? [];
      siblings.push(category);
      children.set(category.parent_id, siblings);
    }
  }
  return categories
    .filter((c) => !c.parent_id && c.kind === kind)
    .map((root) => {
      const name = root.system ? "Senza categoria" : root.name;
      const direct = amounts.get(root.id) ?? 0;
      const parts = (children.get(root.id) ?? [])
        .filter((c) => amounts.has(c.id))
        .map((c) => ({
          id: c.id,
          name: name + " / " + c.name,
          amount: amounts.get(c.id)!,
        }));
      const expandable = children.has(root.id);
      if (direct)
        parts.push({ id: root.id, name: name + " / Diretti", amount: direct });
      const amount = parts.reduce((sum, item) => sum + item.amount, 0);
      return { id: root.id, name, amount, parts, expandable };
    })
    .filter((group) => group.amount)
    .sort((a, b) => b.amount - a.amount);
}

export default function CategoryPie(props: Props) {
  const [expanded, setExpanded] = useState<number[]>([]);
  const groups = groupAmounts(props);
  const total = groups.reduce((sum, group) => sum + group.amount, 0);
  const income = props.kind === "income";
  const slices = groups.flatMap((group, index) => {
    const open = group.expandable && expanded.includes(group.id);
    const hue = ((income ? 163 : 225) + index * 137.5) % 360;
    return (open ? group.parts : [group]).map((part, i) => ({
      id: part.id,
      name: part.name,
      amount: part.amount,
      color: "hsl(" + (hue + i * 19) + " 53% " + (46 + (i % 3) * 9) + "%)",
      groupId: group.id,
      expandable: group.expandable,
      open,
    }));
  });
  function toggle(id: number) {
    setExpanded((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }
  return (
    <section className="card">
      <SectionTitle
        title={income ? "Entrate per categoria" : "Uscite per categoria"}
        subtitle={
          groups.some((g) => g.expandable)
            ? "Clicca sugli spicchi per espandere o richiudere le categorie."
            : undefined
        }
      />
      {total ? (
        <div className="overview-distribution">
          <div className="pie-visual">
            <div className="pie-total">
              <span>Totale</span>
              <strong>{money(total)}</strong>
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <PieChart>
                <Pie
                  data={slices}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius={57}
                  outerRadius={82}
                  stroke="var(--surface)"
                  isAnimationActive={false}
                  onClick={(_, index) => {
                    const row = slices[index];
                    if (row.expandable) toggle(row.groupId);
                  }}
                >
                  {slices.map((row) => (
                    <Cell
                      key={row.id}
                      cursor={row.expandable ? "pointer" : "default"}
                      fill={row.color}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => money(Number(v))}
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                  }}
                  itemStyle={{ color: "var(--text)" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ol>
            {slices.map((row) => (
              <li key={row.id}>
                <i style={{ background: row.color }} />
                {row.expandable ? (
                  <button
                    className="pie-toggle"
                    aria-expanded={row.open}
                    onClick={() => toggle(row.groupId)}
                  >
                    {row.open ? (
                      <ChevronDown size={15} />
                    ) : (
                      <ChevronRight size={15} />
                    )}
                    <span>{row.name}</span>
                  </button>
                ) : (
                  <span>{row.name}</span>
                )}
                <strong>{money(row.amount)}</strong>
                <small>{percent.format(row.amount / total)}</small>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <Empty
          title={income ? "Nessuna entrata" : "Nessuna uscita"}
          text="Nessun movimento di questo tipo con i filtri selezionati."
        />
      )}
    </section>
  );
}
