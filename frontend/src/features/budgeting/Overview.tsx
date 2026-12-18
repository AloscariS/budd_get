import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  CalendarDays,
  CalendarClock,
  type LucideIcon,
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
  periodDays,
  periodLabel,
  trendLabels,
  validPeriod,
  type Granularity,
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
  granularity: Granularity | null;
  series: { date: string; income: number; expense: number; balance: number }[];
  breakdown: { id: number; amount: number }[];
  movements: Movement[];
};

type Metric = {
  key: Exclude<keyof Summary, "savings_rate">;
  title: string;
  icon: LucideIcon;
};

const totals: Metric[] = [
  { key: "balance", title: "Risparmio netto", icon: Wallet },
  { key: "income", title: "Entrate", icon: ArrowDownLeft },
  { key: "expense", title: "Uscite", icon: ArrowUpRight },
];
const averages: Metric[] = [
  {
    key: "daily_expense",
    title: "Spesa media giornaliera",
    icon: CalendarClock,
  },
  { key: "monthly_expense", title: "Spesa media mensile", icon: CalendarDays },
];
const percent = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });
const compactMoney = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 2,
});
const movementKinds = ["expense", "income"] as const;
type MovementKind = (typeof movementKinds)[number];
const tooltip = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  color: "var(--text)",
};

function delta(current: number, previous: number) {
  const difference = current - previous;
  const sign = difference > 0 ? "+" : "";
  const absolute = money(difference);
  if (previous === 0) return sign + absolute;
  const relative = percent.format((difference / Math.abs(previous)) * 100);
  return sign + absolute + " · " + sign + relative + "%";
}

function overviewKinds(
  categories: Category[],
  {
    validIds,
    validGroups,
    groups,
    kind,
  }: ReturnType<typeof useMovementFilters>,
) {
  const hasCategoryFilter = validIds.length > 0 || validGroups.length > 0;
  const selectedKinds = new Set([
    ...categories.filter((c) => validIds.includes(c.id)).map((c) => c.kind),
    ...groups.filter((g) => validGroups.includes(g.id)).map((g) => g.kind),
  ]);
  return movementKinds.filter(
    (type) =>
      (!kind || kind === type) &&
      (!hasCategoryFilter || selectedKinds.has(type)),
  );
}

function OverviewCharts({
  data,
  categories,
  kinds,
}: {
  data: OverviewData;
  categories: Category[];
  kinds: MovementKind[];
}) {
  const [bars, setBars] = useState(true);
  const [line, setLine] = useState(true);
  const mixed = kinds.length === 2;
  const showBars = !mixed || bars;
  const granularity = data.granularity;
  const unit = {
    day: "giorno",
    week: "settimana",
    month: "mese",
    year: "anno",
  };
  const period = data.period;
  if (!period || !granularity) return null;
  const labels = new Map(
    data.series.map(({ date }) => [
      date,
      trendLabels(date, granularity, period),
    ]),
  );
  return (
    <div className="overview-charts">
      <section className="card trend-card">
        <SectionTitle
          title={`Andamento per ${unit[granularity]}`}
          action={
            mixed && (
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
            )
          }
        />
        <div className="trend">
          <ResponsiveContainer width="100%" height={256}>
            <ComposedChart data={data.series}>
              <CartesianGrid
                vertical={false}
                strokeDasharray="4 5"
                stroke="var(--border)"
              />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tickFormatter={(date) => labels.get(date)?.tick ?? ""}
                interval="preserveStartEnd"
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                minTickGap={12}
              />
              <YAxis
                width={72}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                tickFormatter={(value) =>
                  compactMoney.format(Number(value) / 100)
                }
                tick={{ fill: "var(--muted)", fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: "var(--accent-soft)" }}
                labelFormatter={(value) => {
                  const label = labels.get(String(value));
                  if (!label) return null;
                  return (
                    <>
                      <strong>{label.title}</strong>
                      {label.included && (
                        <span className="trend-included">
                          Nel periodo: {label.included}
                        </span>
                      )}
                    </>
                  );
                }}
                formatter={(v) => money(Number(v))}
                contentStyle={tooltip}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
              />
              {showBars && kinds.includes("income") && (
                <Bar
                  dataKey="income"
                  name="Entrate"
                  fill="var(--accent)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              )}
              {showBars && kinds.includes("expense") && (
                <Bar
                  dataKey="expense"
                  name="Uscite"
                  fill="var(--expense-amount)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              )}
              {mixed && line && (
                <Line
                  type="linear"
                  dataKey="balance"
                  name="Risparmio netto"
                  stroke="var(--text)"
                  strokeWidth={2}
                  dot={data.series.length < 45 ? { r: 2 } : false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>
      {kinds
        .filter((kind) => data.current?.[kind])
        .map((kind) => (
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
  compare,
  onCompareChange,
  viewAll,
  renderMovements,
}: {
  categories: Category[];
  chartCategories: Category[];
  filters: ReturnType<typeof useMovementFilters>;
  compare: boolean;
  onCompareChange: (enabled: boolean) => void;
  viewAll: () => void;
  renderMovements: (items: Movement[]) => ReactNode;
}) {
  const { selection } = filters;
  const params = new URLSearchParams(filters.params);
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
  const current = data?.current;
  const kinds = overviewKinds(categories, filters);
  const mixed = kinds.length === 2;
  const includesExpenses = kinds.includes("expense");
  const showMonthlyExpense = data?.period && periodDays(data.period) > 60;
  const partialSavings =
    filters.validIds.length > 0 ||
    filters.validGroups.length > 0 ||
    !!filters.recurring;
  function renderMetric({ key, title, icon: Icon }: Metric, current: Summary) {
    const balance = key === "balance";
    const amount = money(current[key]);
    const rate = current.savings_rate;
    const previousRate = data?.previous?.savings_rate;
    const rateChange =
      rate != null && previousRate != null ? rate - previousRate : null;
    return (
      <article
        key={key}
        data-metric={key}
        className={`card stat ${balance ? "featured" : ""}`}
      >
        <div>
          <Icon size={16} aria-hidden="true" />
          {title}
        </div>
        <strong className={amount.length > 14 ? "long-amount" : undefined}>
          {amount}
        </strong>
        {balance && (
          <p className="savings-rate">
            {partialSavings
              ? "Tasso di risparmio della selezione"
              : "Tasso di risparmio"}
            : {rate === null ? "Non disponibile" : `${percent.format(rate)}%`}
          </p>
        )}
        {data?.previous && (
          <small>
            {delta(current[key], data.previous[key])}
            {balance &&
              rateChange !== null &&
              ` · ${rateChange > 0 ? "+" : ""}${percent.format(rateChange)} punti %`}
          </small>
        )}
      </article>
    );
  }
  return (
    <>
      <MovementFilters
        categories={categories}
        filters={filters}
        bounds={data?.period}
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
            onChange={(e) => onCompareChange(e.target.checked)}
          />{" "}
          Confronta con il periodo precedente
        </label>
        {data?.period && data.previous_period && (
          <dl className="comparison-periods">
            <div>
              <dt className="sr-only">Periodo precedente</dt>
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
      {data && (!data.movements.length || !current) && (
        <section className="card">
          <Empty
            title="Nessun movimento nel periodo"
            text="Modifica il periodo o i filtri per visualizzare i movimenti e le statistiche."
          />
        </section>
      )}
      {data && current && data.movements.length > 0 && (
        <>
          <div className="overview-stats">
            <div className="overview-stat-row">
              {totals
                .filter(({ key }) =>
                  key === "balance"
                    ? mixed
                    : kinds.some((kind) => kind === key),
                )
                .map((metric) => renderMetric(metric, current))}
            </div>
            {includesExpenses && (
              <div className="overview-stat-row overview-averages">
                {averages
                  .filter(
                    ({ key }) => key === "daily_expense" || showMonthlyExpense,
                  )
                  .map((metric) => renderMetric(metric, current))}
              </div>
            )}
          </div>
          <OverviewCharts
            data={data}
            categories={chartCategories}
            kinds={kinds}
          />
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
