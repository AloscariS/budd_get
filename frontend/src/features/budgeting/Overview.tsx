import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ChartColumn,
  ChartLine,
  CalendarRange,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, money, type Category, type Movement } from "../../lib/api";
import CategoryPie from "./CategoryPie";
import { Empty, SectionTitle } from "./components";
import MovementFilters, { useMovementFilters } from "./MovementFilters";
import {
  adjacentPeriod,
  periodLabel,
  validPeriod,
  type Period,
} from "./overviewPeriods";

type Summary = {
  income: number;
  expense: number;
  balance: number;
  savings_rate: number | null;
  daily_expense: number;
  monthly_expense: number;
};
type OverviewData = {
  period: Period | null;
  previous_period: Period | null;
  current: Summary | null;
  previous: Summary | null;
  granularity: "day" | "week" | "month" | "year" | null;
  series: { date: string; income: number; expense: number; balance: number }[];
  breakdown: { id: number; amount: number }[];
  movements: Movement[];
};

const palette = [
  "#398875",
  "#e2a04b",
  "#7b78bf",
  "#4e90b7",
  "#bd6e86",
  "#95a857",
];
const metrics: { key: keyof Summary; title: string }[] = [
  { key: "income", title: "Entrate" },
  { key: "expense", title: "Uscite" },
  { key: "balance", title: "Risparmio netto" },
  { key: "savings_rate", title: "Tasso di risparmio" },
  { key: "daily_expense", title: "Spesa media giornaliera" },
  { key: "monthly_expense", title: "Spesa media mensile" },
];
const percent = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });
const zero: Summary = {
  income: 0,
  expense: 0,
  balance: 0,
  savings_rate: null,
  daily_expense: 0,
  monthly_expense: 0,
};
const tooltip = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  color: "var(--text)",
};

function delta(
  key: keyof Summary,
  current: number | null,
  previous: number | null,
) {
  if (current === null || previous === null)
    return "Variazione non disponibile";
  const difference = current - previous;
  const sign = difference > 0 ? "+" : "";
  const absolute =
    key === "savings_rate"
      ? `${percent.format(difference)} punti %`
      : money(difference);
  const relative =
    previous === 0 && current !== 0
      ? "percentuale non disponibile"
      : `${sign}${percent.format(previous ? (difference / Math.abs(previous)) * 100 : 0)}%`;
  return `${sign}${absolute} · ${relative}`;
}

function OverviewCharts({
  data,
  categories,
}: {
  data: OverviewData;
  categories: Category[];
}) {
  const [bars, setBars] = useState(true);
  const [line, setLine] = useState(true);
  const granularity = data.granularity;
  const unit = {
    day: "giorno",
    week: "settimana",
    month: "mese",
    year: "anno",
  };
  const label = (date: string) => {
    if (granularity === "year") return date.slice(0, 4);
    const format = new Intl.DateTimeFormat("it-IT", {
      timeZone: "UTC",
      month: "short",
      day: granularity === "month" ? undefined : "numeric",
      year: granularity === "month" ? "2-digit" : undefined,
    });
    return format.format(new Date(date));
  };
  return (
    <div className="overview-charts">
      <section className="card">
        <SectionTitle
          title={
            granularity ? `Andamento per ${unit[granularity]}` : "Andamento"
          }
          action={
            <div
              className="chart-controls"
              role="group"
              aria-label="Tipo di grafico"
            >
              <button
                type="button"
                className="icon-button"
                aria-label="Barre di entrate e uscite"
                title="Barre di entrate e uscite"
                aria-pressed={bars}
                disabled={bars && !line}
                onClick={() => setBars(!bars)}
              >
                <ChartColumn size={18} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Linea del risparmio netto"
                title="Linea del risparmio netto"
                aria-pressed={line}
                disabled={line && !bars}
                onClick={() => setLine(!line)}
              >
                <ChartLine size={18} />
              </button>
            </div>
          }
        />
        {data.movements.length ? (
          <div className="trend">
            <ResponsiveContainer width="100%" height={256}>
              <ComposedChart data={data.series}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={label}
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                  minTickGap={20}
                />
                <YAxis
                  width={72}
                  tickFormatter={(value) => money(Number(value))}
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                />
                <Tooltip
                  labelFormatter={(value) => label(String(value))}
                  formatter={(v) => money(Number(v))}
                  contentStyle={tooltip}
                />
                <Legend />
                {bars && (
                  <Bar
                    dataKey="income"
                    name="Entrate"
                    fill={palette[0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                )}
                {bars && (
                  <Bar
                    dataKey="expense"
                    name="Uscite"
                    fill={palette[1]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                )}
                {line && (
                  <Line
                    type="linear"
                    dataKey="balance"
                    name="Risparmio netto"
                    stroke="var(--text)"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Empty
            title="Nessun movimento"
            text="Modifica il periodo o i filtri per visualizzare l’andamento."
          />
        )}
      </section>
      {(["expense", "income"] as const).map((kind) => (
        <CategoryPie
          key={kind}
          kind={kind}
          categories={categories}
          breakdown={data.breakdown}
        />
      ))}
    </div>
  );
}

export default function Overview({
  categories,
  chartCategories,
  filters,
  viewAll,
  renderMovements,
}: {
  categories: Category[];
  chartCategories: Category[];
  filters: ReturnType<typeof useMovementFilters>;
  viewAll: () => void;
  renderMovements: (items: Movement[]) => ReactNode;
}) {
  const { selection, params } = filters;
  const [compare, setCompare] = useState(true);
  params.set("compare", String(compare));
  const previous = adjacentPeriod(selection, -1);
  if (compare && selection.preset !== "all" && validPeriod(previous)) {
    params.set("comparison_start", previous.start);
  }
  const query = useQuery({
    queryKey: ["overview", params.toString()],
    queryFn: () => api<OverviewData>(`/overview?${params}`),
  });
  const data = query.data;
  return (
    <>
      <MovementFilters
        categories={categories}
        filters={filters}
        bounds={data?.period}
        resetExtra={() => setCompare(true)}
      />
      <section
        className="card overview-compare"
        aria-label="Confronto temporale"
      >
        <label className="check-inline comparison-toggle">
          <CalendarRange size={17} aria-hidden="true" />
          <input
            type="checkbox"
            checked={compare}
            onChange={(e) => setCompare(e.target.checked)}
          />{" "}
          Confronta con il periodo precedente
        </label>
        {data?.period && data.previous_period && (
          <dl className="comparison-periods">
            <div>
              <dt>Periodo selezionato</dt>
              <dd>{periodLabel(data.period)}</dd>
            </div>
            <div>
              <dt>Periodo precedente</dt>
              <dd>{periodLabel(data.previous_period)}</dd>
            </div>
          </dl>
        )}
      </section>
      {query.isPending && <p role="status">Caricamento delle statistiche…</p>}
      {query.error && (
        <p role="alert" className="error">
          {query.error.message}
        </p>
      )}
      {data && (
        <>
          <div className="stats overview-stats">
            {metrics.map(({ key, title }) => {
              const value = (data.current || zero)[key];
              return (
                <article
                  key={key}
                  className={`card stat ${key === "balance" ? "featured" : ""}`}
                >
                  <div>{title}</div>
                  <strong>
                    {value === null
                      ? "—"
                      : key === "savings_rate"
                        ? `${percent.format(value)}%`
                        : money(value)}
                  </strong>
                  {data.previous && (
                    <small>{delta(key, value, data.previous[key])}</small>
                  )}
                </article>
              );
            })}
          </div>
          <OverviewCharts data={data} categories={chartCategories} />
          <section className="card movements">
            <SectionTitle title="Ultimi movimenti" />
            {renderMovements(data.movements)}
            <button
              type="button"
              className="text-button view-all"
              onClick={viewAll}
            >
              Vedi tutti <ArrowRight size={16} />
            </button>
          </section>
        </>
      )}
    </>
  );
}
