import { useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, money, today, type Category, type Movement } from "../../lib/api";
import { Empty, SectionTitle } from "./components";
import {
  adjacentPeriod,
  calendarPeriod,
  periodLabel,
  presetPeriod,
  validPeriod,
  type Period,
  type Preset,
  type Selection,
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
  categories: { id: number; name: string; amount: number }[];
  movements: Movement[];
};

const presets = {
  month: "Mese",
  year: "Anno",
  all: "Tutto",
  custom: "Personalizzato",
} as const;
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

function CustomPeriod({
  selection,
  apply,
}: {
  selection: Selection;
  apply: (period: Period, calendarMonth: boolean) => void;
}) {
  const [mode, setMode] = useState(selection.calendarMonth ? "month" : "range");
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const period =
      mode === "month"
        ? calendarPeriod(String(form.get("month")))
        : { start: String(form.get("start")), end: String(form.get("end")) };
    if (!validPeriod(period)) {
      setError(
        "Scegli un intervallo valido con la data iniziale prima o uguale a quella finale.",
      );
      return;
    }
    setError("");
    apply(period, mode === "month");
  }
  return (
    <form
      className="overview-fields"
      onSubmit={submit}
      onChange={() => setError("")}
    >
      <label>
        Modalità
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="range">Intervallo di date</option>
          <option value="month">Mese e anno</option>
        </select>
      </label>
      {mode === "month" ? (
        <label>
          Mese e anno
          <input
            type="month"
            name="month"
            required
            max="9999-12"
            defaultValue={selection.period.end.slice(0, 7)}
          />
        </label>
      ) : (
        <>
          <label>
            Data iniziale
            <input
              type="date"
              name="start"
              required
              max="9999-12-31"
              defaultValue={selection.period.start}
            />
          </label>
          <label>
            Data finale
            <input
              type="date"
              name="end"
              required
              max="9999-12-31"
              defaultValue={selection.period.end}
            />
          </label>
        </>
      )}
      <button className="secondary">Applica periodo</button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </form>
  );
}

function OverviewCharts({ data }: { data: OverviewData }) {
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
  const expense = data.current?.expense || 0;
  return (
    <div className="overview-charts">
      <section className="card">
        <SectionTitle
          title={
            granularity ? `Andamento per ${unit[granularity]}` : "Andamento"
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
                <Bar
                  dataKey="income"
                  name="Entrate"
                  fill={palette[0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="expense"
                  name="Uscite"
                  fill={palette[1]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
                <Line
                  type="linear"
                  dataKey="balance"
                  name="Risparmio netto"
                  stroke="var(--text)"
                  strokeWidth={2}
                  dot={{ r: 2 }}
                  isAnimationActive={false}
                />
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
      <section className="card">
        <SectionTitle title="Incidenza delle spese per categoria" />
        {expense ? (
          <div className="overview-distribution">
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie
                  data={data.categories}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius={45}
                  outerRadius={70}
                  stroke="none"
                  isAnimationActive={false}
                >
                  {data.categories.map((row, i) => (
                    <Cell key={row.id} fill={palette[i % palette.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => money(Number(v))}
                  contentStyle={tooltip}
                />
              </PieChart>
            </ResponsiveContainer>
            <ol>
              {data.categories.map((row, i) => (
                <li key={row.id}>
                  <i style={{ background: palette[i % palette.length] }} />
                  <span>{row.name}</span>
                  <strong>{money(row.amount)}</strong>
                  <small>{percent.format((row.amount / expense) * 100)}%</small>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <Empty
            title="Nessuna uscita"
            text="Le categorie sono mostrate quando ci sono spese nel periodo e nei filtri selezionati."
          />
        )}
      </section>
    </div>
  );
}

export default function Overview({
  categories,
  renderMovements,
}: {
  categories: Category[];
  renderMovements: (items: Movement[]) => ReactNode;
}) {
  const [selection, setSelection] = useState<Selection>(() => ({
    preset: "month",
    period: presetPeriod("month"),
  }));
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [kind, setKind] = useState("");
  const [recurring, setRecurring] = useState("");
  const [compare, setCompare] = useState(true);
  const [editing, setEditing] = useState(false);
  const validIds = categoryIds.filter((id) =>
    categories.some((c) => c.id === id),
  );
  const { preset, period } = selection;
  const params = new URLSearchParams(preset === "all" ? {} : period);
  if (kind) params.set("kind", kind);
  if (recurring) params.set("recurring", recurring);
  for (const id of validIds) params.append("category_ids", String(id));
  params.set("compare", String(compare));
  const query = useQuery({
    queryKey: ["overview", params.toString()],
    queryFn: () => api<OverviewData>(`/overview?${params}`),
  });
  const data = query.data;
  const displayedPeriod = preset === "all" ? data?.period : period;
  const before = adjacentPeriod(selection, -1);
  const after = adjacentPeriod(selection, 1);
  const heading = displayedPeriod
    ? periodLabel(displayedPeriod)
    : query.isPending
      ? "Caricamento periodo…"
      : "Nessun periodo disponibile";
  function selectPreset(next: Preset) {
    if (next === "custom") {
      setEditing(!editing);
      return;
    }
    setEditing(false);
    setSelection({
      preset: next,
      period: next === "all" ? period : presetPeriod(next),
    });
  }
  function reset() {
    setCategoryIds([]);
    setKind("");
    setRecurring("");
    setCompare(true);
    selectPreset("month");
  }
  return (
    <>
      <section className="card overview-controls" aria-label="Periodo e filtri">
        <div className="overview-toolbar">
          <div
            className="overview-presets"
            aria-label="Periodi rapidi"
            role="group"
          >
            {(Object.keys(presets) as Preset[]).map((option) => (
              <button
                type="button"
                className="secondary"
                key={option}
                aria-pressed={preset === option}
                aria-expanded={option === "custom" ? editing : undefined}
                onClick={() => selectPreset(option)}
              >
                {presets[option]}
              </button>
            ))}
          </div>
          <div className="overview-dates">
            <button
              type="button"
              className="icon-button"
              aria-label="Periodo precedente"
              disabled={preset === "all" || !validPeriod(before)}
              onClick={() =>
                setSelection({
                  ...selection,
                  period: before,
                  yearOffset: (selection.yearOffset ?? 0) - 1,
                })
              }
            >
              <ChevronLeft size={20} />
            </button>
            <strong aria-live="polite">{heading}</strong>
            <button
              type="button"
              className="icon-button"
              aria-label="Periodo successivo"
              disabled={preset === "all" || !validPeriod(after)}
              onClick={() =>
                setSelection({
                  ...selection,
                  period: after,
                  yearOffset: (selection.yearOffset ?? 0) + 1,
                })
              }
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
        {editing && (
          <CustomPeriod
            key={heading}
            selection={{ ...selection, period: displayedPeriod || period }}
            apply={(period, calendarMonth) => {
              setSelection({ preset: "custom", period, calendarMonth });
              setEditing(false);
            }}
          />
        )}
        <div className="overview-fields">
          <details className="overview-category-filter">
            <summary>
              <SlidersHorizontal size={15} /> Categorie
              {validIds.length > 0 && ` (${validIds.length})`}
            </summary>
            <div className="card overview-category-options">
              {categories
                .filter((c) => !c.parent_id)
                .map((root) => (
                  <div key={root.id}>
                    {[
                      root,
                      ...categories.filter((c) => c.parent_id === root.id),
                    ].map((category) => (
                      <label
                        className={`check-inline ${category.parent_id ? "overview-child-option" : ""}`}
                        key={category.id}
                      >
                        <input
                          type="checkbox"
                          checked={validIds.includes(category.id)}
                          onChange={(e) =>
                            setCategoryIds(
                              e.target.checked
                                ? [...validIds, category.id]
                                : validIds.filter((id) => id !== category.id),
                            )
                          }
                        />
                        {category.name}
                      </label>
                    ))}
                  </div>
                ))}
              {!categories.length && <p>Nessuna categoria disponibile.</p>}
            </div>
          </details>
          <label>
            Tipo di movimento
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Tutti</option>
              <option value="income">Entrate</option>
              <option value="expense">Uscite</option>
            </select>
          </label>
          <label>
            Ricorrenza
            <select
              value={recurring}
              onChange={(e) => setRecurring(e.target.value)}
            >
              <option value="">Tutti</option>
              <option value="true">Ricorrenti</option>
              <option value="false">Non ricorrenti</option>
            </select>
          </label>
          <button type="button" className="secondary" onClick={reset}>
            <RotateCcw size={15} /> Ripristina filtri
          </button>
        </div>
      </section>
      <div className="overview-compare">
        <label className="check-inline">
          <input
            type="checkbox"
            checked={compare}
            onChange={(e) => setCompare(e.target.checked)}
          />{" "}
          Confronta con il periodo precedente
        </label>
        {data?.previous_period && (
          <span>{periodLabel(data.previous_period)}</span>
        )}
      </div>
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
          <OverviewCharts data={data} />
          <section className="card movements">
            <SectionTitle title="Ultimi movimenti" />
            {renderMovements(data.movements)}
          </section>
        </>
      )}
    </>
  );
}
