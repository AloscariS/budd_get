import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { money, type Category, type Group } from "../../lib/api";
import { categoryPath, groupStyle } from "./catalog";
import { Empty, SectionTitle } from "./components";

type Props = {
  kind: Group["kind"];
  categories: Category[];
  breakdown: { id: number; amount: number }[];
};
const percent = new Intl.NumberFormat("it-IT", {
  style: "percent",
  maximumFractionDigits: 1,
});

function groupAmounts({ kind, categories, breakdown }: Props) {
  const amounts = new Map(breakdown.map((row) => [row.id, row.amount]));
  const groups = new Map<
    string,
    {
      group?: Group;
      amount: number;
      parts: { id: number; name: string; amount: number }[];
    }
  >();
  for (const category of categories) {
    const group = category.group?.system ? undefined : category.group;
    const key = group ? "g" + group.id : "c" + category.id;
    const amount = amounts.get(category.id);
    if (category.kind !== kind || !amount) continue;
    const row = groups.get(key) ?? { group, amount: 0, parts: [] };
    row.amount += amount;
    row.parts.push({ id: category.id, name: categoryPath(category), amount });
    groups.set(key, row);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount);
}

export default function CategoryPie(props: Props) {
  const [expanded, setExpanded] = useState<number[]>([]);
  const groups = groupAmounts(props);
  const total = groups.reduce((sum, group) => sum + group.amount, 0);
  const totalLabel = money(total);
  const income = props.kind === "income";
  const slices = groups.flatMap(({ group, parts, amount }, index) => {
    const open = !!group && expanded.includes(group.id);
    const hue = ((income ? 163 : 225) + index * 137.5) % 360;
    const items =
      open || !group ? parts : [{ id: group.id, name: group.name, amount }];
    return items.map((part, i) => ({
      ...part,
      key: (open || !group ? "c" : "g") + part.id,
      color: group?.color
        ? i === 0
          ? group.color
          : "color-mix(in srgb," +
            group.color +
            " 65%,hsl(" +
            i * 137.5 +
            " 70% 55%))"
        : "hsl(" + (hue + i * 19) + " 53% " + (46 + (i % 3) * 9) + "%)",
      group,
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
          groups.some((row) => row.group)
            ? "Clicca sugli spicchi per espandere o richiudere i gruppi."
            : undefined
        }
      />
      {total ? (
        <div className="overview-distribution">
          <div className="pie-visual">
            <div className="pie-total">
              <span>Totale</span>
              <strong
                className={totalLabel.length > 14 ? "long-amount" : undefined}
              >
                {totalLabel}
              </strong>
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
                    if (row.group) toggle(row.group.id);
                  }}
                >
                  {slices.map((row) => (
                    <Cell
                      key={row.key}
                      cursor={row.group ? "pointer" : "default"}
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
              <li key={row.key}>
                <i style={{ background: row.color }} />

                {row.group ? (
                  <button
                    className="pie-toggle"
                    aria-expanded={row.open}
                    onClick={() => row.group && toggle(row.group.id)}
                  >
                    {row.open ? (
                      <ChevronDown size={15} />
                    ) : (
                      <ChevronRight size={15} />
                    )}
                    <span style={groupStyle(row.group)}>{row.name}</span>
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
