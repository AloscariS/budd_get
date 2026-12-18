import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import type { Category, Group } from "../../lib/api";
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
import { CategoryLabel, groupStyle } from "./catalog";
import { useDismissible } from "./useDismissible";

const presets = {
  month: "Mese",
  year: "Anno",
  all: "Tutto",
  custom: "Personalizzato",
} as const;

export function useMovementFilters(categories: Category[], groups: Group[]) {
  const [selection, setSelection] = useState<Selection>(() => ({
    preset: "month",
    period: presetPeriod("month"),
  }));
  const [groupIds, setGroupIds] = useState<number[]>([]);
  const validGroups = groupIds.filter((id) => groups.some((g) => g.id === id));
  const [categoryIds, setCategoryIds] = useState<number[]>([]);
  const [kind, setKind] = useState("");
  const [recurring, setRecurring] = useState("");
  const validIds = categoryIds.filter((id) =>
    categories.some((c) => c.id === id),
  );
  const params = new URLSearchParams(
    selection.preset === "all" ? {} : selection.period,
  );
  if (kind) params.set("kind", kind);
  if (recurring) params.set("recurring", recurring);
  for (const id of validGroups) params.append("group_ids", String(id));
  for (const id of validIds) params.append("category_ids", String(id));
  return {
    selection,
    setSelection,
    validIds,
    setCategoryIds,
    validGroups,
    groups,
    setGroupIds,
    kind,
    setKind,
    recurring,
    setRecurring,
    params,
  };
}

function CustomPeriod({
  selection,
  apply,
  panel,
}: {
  selection: Selection;
  panel: RefObject<HTMLFormElement | null>;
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
      ref={panel}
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

export default function MovementFilters({
  categories,
  filters,
  bounds,
  resetExtra,
}: {
  categories: Category[];
  filters: ReturnType<typeof useMovementFilters>;
  bounds?: Period | null;
  resetExtra?: () => void;
}) {
  const {
    selection,
    setSelection,
    validIds,
    setCategoryIds,
    validGroups,
    setGroupIds,
    kind,
    setKind,
    recurring,
    setRecurring,
  } = filters;
  const groups = filters.groups.filter(
    (group) =>
      validGroups.includes(group.id) ||
      categories.some((c) => c.group_id === group.id),
  );
  const count = validGroups.length + validIds.length;
  const [editing, setEditing] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const customPanel = useRef<HTMLFormElement>(null);
  const customTrigger = useRef<HTMLButtonElement>(null);
  const categoryPanel = useRef<HTMLDivElement>(null);
  const categoryTrigger = useRef<HTMLButtonElement>(null);
  const categoryId = useId();
  useDismissible(editing, customPanel, customTrigger, () => setEditing(false));
  useDismissible(categoryOpen, categoryPanel, categoryTrigger, () =>
    setCategoryOpen(false),
  );
  const { preset, period } = selection;
  const displayedPeriod = preset === "all" ? bounds : period;
  const before = adjacentPeriod(selection, -1);
  const after = adjacentPeriod(selection, 1);
  const heading = displayedPeriod
    ? periodLabel(displayedPeriod)
    : bounds === undefined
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
    setGroupIds([]);
    setKind("");
    setRecurring("");
    resetExtra?.();
    selectPreset("month");
  }
  return (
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
              ref={option === "custom" ? customTrigger : undefined}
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
          panel={customPanel}
          selection={{ ...selection, period: displayedPeriod || period }}
          apply={(period, calendarMonth) => {
            setSelection({ preset: "custom", period, calendarMonth });
            setEditing(false);
          }}
        />
      )}
      <div className="overview-fields">
        <div className="overview-category-filter" ref={categoryPanel}>
          <button
            type="button"
            className="secondary"
            ref={categoryTrigger}
            aria-expanded={categoryOpen}
            aria-controls={categoryOpen ? categoryId : undefined}
            onClick={() => setCategoryOpen(!categoryOpen)}
          >
            <SlidersHorizontal size={15} /> Categorie
            {count > 0 && ` (${count})`}
          </button>
          {categoryOpen && (
            <div id={categoryId} className="card overview-category-options">
              {categories
                .filter((c) => !c.group)
                .map((c) => (
                  <label key={c.id} className="check-inline">
                    <input
                      type="checkbox"
                      checked={validIds.includes(c.id)}
                      onChange={(event) =>
                        setCategoryIds(
                          event.target.checked
                            ? [...validIds, c.id]
                            : validIds.filter((id) => id !== c.id),
                        )
                      }
                    />
                    <CategoryLabel category={c} />
                  </label>
                ))}
              {groups.map((group) => {
                const checked = validGroups.includes(group.id);
                const members = categories.filter(
                  (c) => c.group_id === group.id,
                );
                return (
                  <div key={group.id}>
                    <label className="check-inline" style={groupStyle(group)}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setGroupIds(
                            checked
                              ? validGroups.filter((id) => id !== group.id)
                              : [...validGroups, group.id],
                          );
                          setCategoryIds(
                            validIds.filter(
                              (id) => !members.some((c) => c.id === id),
                            ),
                          );
                        }}
                      />
                      {group.name}
                    </label>
                    {members.map((category) => (
                      <label
                        className="check-inline filter-member"
                        key={category.id}
                      >
                        <input
                          type="checkbox"
                          checked={checked || validIds.includes(category.id)}
                          onChange={(event) => {
                            if (checked) {
                              setGroupIds(
                                validGroups.filter((id) => id !== group.id),
                              );
                              setCategoryIds(
                                [
                                  ...new Set([
                                    ...validIds,
                                    ...members.map((c) => c.id),
                                  ]),
                                ].filter((id) => id !== category.id),
                              );
                            } else
                              setCategoryIds(
                                event.target.checked
                                  ? [...validIds, category.id]
                                  : validIds.filter((id) => id !== category.id),
                              );
                          }}
                        />
                        <CategoryLabel category={category} />
                      </label>
                    ))}
                  </div>
                );
              })}
              {!categories.length && <p>Nessuna categoria disponibile.</p>}
            </div>
          )}
        </div>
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
  );
}
