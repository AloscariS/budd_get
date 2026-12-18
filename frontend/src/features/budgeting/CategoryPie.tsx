import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  type PieSectorShapeProps,
} from "recharts";
import { money, type Category, type Group } from "../../lib/api";
import { categoryPath } from "./catalog";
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

function FullRing({
  cx,
  cy,
  innerRadius,
  outerRadius,
  fill,
  fillOpacity,
  cursor,
}: PieSectorShapeProps) {
  return (
    <circle
      className="pie-full-ring"
      cx={cx}
      cy={cy}
      r={(outerRadius + innerRadius) / 2}
      fill="none"
      stroke={fill}
      strokeWidth={outerRadius - innerRadius}
      strokeOpacity={fillOpacity}
      cursor={cursor}
    />
  );
}

function groupAmounts({ kind, categories, breakdown }: Props) {
  const amounts = new Map(breakdown.map((row) => [row.id, row.amount]));
  const groups = new Map<
    string,
    {
      group?: Group;
      amount: number;
      parts: { id: number; name: string; path: string; amount: number }[];
    }
  >();
  for (const category of categories) {
    const group = category.group?.system ? undefined : category.group;
    const key = group ? "g" + group.id : "c" + category.id;
    const amount = amounts.get(category.id);
    if (category.kind !== kind || !amount) continue;
    const row = groups.get(key) ?? { group, amount: 0, parts: [] };
    row.amount += amount;
    row.parts.push({
      id: category.id,
      name: category.name,
      path: categoryPath(category),
      amount,
    });
    groups.set(key, row);
  }
  return [...groups.values()].sort((a, b) => b.amount - a.amount);
}

export default function CategoryPie(props: Props) {
  const [groupId, setGroupId] = useState<number | null>(null);
  const [highlighted, setHighlighted] = useState<string>();
  const [direction, setDirection] = useState<"in" | "out">();
  const levelHeading = useRef<HTMLHeadingElement>(null);
  const focusLevel = useRef(false);
  const income = props.kind === "income";
  const title = income ? "Entrate per categoria" : "Uscite per categoria";
  const palette = (index: number) =>
    `hsl(${((income ? 163 : 225) + index * 137.5) % 360} 53% 46%)`;
  const groups = groupAmounts(props).map((row, index) => ({
    ...row,
    color: row.group?.color ?? palette(index),
    groupId: row.parts.length > 1 ? row.group?.id : undefined,
  }));
  const active = groups.find((row) => row.groupId === groupId);
  const activeGroup = active?.group;
  const slices = active
    ? [...active.parts]
        .sort((a, b) => b.amount - a.amount)
        .map((part, index) => ({
          key: `c${part.id}`,
          name: part.name,
          amount: part.amount,
          color: index === 0 ? active.color : palette(index),
          groupId: undefined,
        }))
    : groups.map(({ group, parts, amount, color, groupId }) => ({
        key: group ? `g${group.id}` : `c${parts[0].id}`,
        name: group && groupId !== undefined ? group.name : parts[0].path,
        amount,
        color,
        groupId,
      }));
  const total = slices.reduce((sum, row) => sum + row.amount, 0);
  const totalLabel = money(total);
  const singleSlice = slices.length === 1;
  const highlightedSlice = slices.find((row) => row.key === highlighted);

  function navigate(id: number | null) {
    focusLevel.current = true;
    setHighlighted(undefined);
    setDirection(id === null ? "out" : "in");
    setGroupId(id);
  }

  useLayoutEffect(() => {
    if (focusLevel.current) {
      levelHeading.current?.focus();
      focusLevel.current = false;
    }
  }, [groupId]);

  return (
    <section className="card pie-card" aria-label={title}>
      <SectionTitle title={title} />
      {total ? (
        <>
          <div className="pie-level">
            <h3 ref={levelHeading} tabIndex={-1}>
              {activeGroup
                ? `Categorie di ${activeGroup.name}`
                : "Tutte le categorie"}
            </h3>
            {activeGroup && (
              <button
                type="button"
                className="pie-back"
                onClick={() => navigate(null)}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                Tutte le categorie
              </button>
            )}
          </div>
          <div
            key={activeGroup?.id ?? "all"}
            className="overview-distribution"
            data-direction={direction}
          >
            <div className="pie-visual">
              <div className="pie-total">
                <span>{activeGroup ? "Totale gruppo" : "Totale"}</span>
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
                    strokeWidth={1.5}
                    shape={singleSlice ? FullRing : undefined}
                    isAnimationActive={false}
                    onMouseEnter={(_, index) =>
                      setHighlighted(slices[index]?.key)
                    }
                    onMouseLeave={() => setHighlighted(undefined)}
                    onClick={(_, index) => {
                      const id = slices[index]?.groupId;
                      if (id !== undefined) navigate(id);
                    }}
                  >
                    {slices.map((row) => (
                      <Cell
                        key={row.key}
                        cursor={
                          row.groupId !== undefined ? "pointer" : "default"
                        }
                        fill={row.color}
                        fillOpacity={
                          highlightedSlice && row.key !== highlighted ? 0.45 : 1
                        }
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
                <li
                  key={row.key}
                  data-highlighted={row.key === highlighted}
                  onPointerEnter={() => setHighlighted(row.key)}
                  onPointerLeave={() => setHighlighted(undefined)}
                >
                  <i style={{ background: row.color }} aria-hidden="true" />
                  {row.groupId !== undefined ? (
                    <button
                      type="button"
                      className="pie-group"
                      onFocus={() => setHighlighted(row.key)}
                      onBlur={() => setHighlighted(undefined)}
                      onClick={() => navigate(row.groupId ?? null)}
                    >
                      <span>{row.name}</span>
                      <ChevronRight size={15} aria-hidden="true" />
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
        </>
      ) : (
        <Empty
          title={income ? "Nessuna entrata" : "Nessuna uscita"}
          text="Nessun movimento di questo tipo con i filtri selezionati."
        />
      )}
    </section>
  );
}
