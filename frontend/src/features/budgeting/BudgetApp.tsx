"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Investments from "../investments/Investments";
import Categories from "./Categories";
import {
  fetchCatalog,
  CategoryLabel,
  categoryPath,
  groupStyle,
} from "./catalog";
import MovementActions from "./MovementActions";
import MovementImport from "./MovementImport";
import MovementExport from "./MovementExport";
import EntryEditor, { type Editor } from "./EntryEditor";
import Overview from "./Overview";
import MovementFilters, { useMovementFilters } from "./MovementFilters";
import { periodLabel, type Period } from "./overviewPeriods";
import { Brand, Empty, SectionTitle } from "./components";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  FileSpreadsheet,
  Trash2,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  CircleHelp,
  LayoutDashboard,
  List,
  LogOut,
  Plus,
  SquareCheck,
  Settings,
  Shapes,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  api,
  cents,
  money,
  monthRange,
  today,
  type Account,
  type Budget,
  type Movement,
  type MovementPage,
  type Report,
} from "../../lib/api";

const sections = [
  { name: "Panoramica", icon: LayoutDashboard },
  { name: "Movimenti", icon: List },
  { name: "Budget", icon: Target },
  { name: "Categorie", icon: Shapes },
  { name: "Investimenti", icon: TrendingUp },
  { name: "Impostazioni", icon: Settings },
];
const overviewComparisonKey = "budd_get.overviewComparison";

export default function BudgetApp() {
  const cache = useQueryClient();
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => api<Account>("/auth/me"),
  });
  const [collapsed, setCollapsed] = useState(false);
  const [section, setSection] = useState("Panoramica");
  const [compareOverview, setCompareOverview] = useState(false);
  useEffect(() => {
    try {
      setCompareOverview(
        sessionStorage.getItem(overviewComparisonKey) === "true",
      );
    } catch {
      // The preference still works in memory when storage is unavailable.
    }
  }, []);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [loadingSelection, setLoadingSelection] = useState(false);
  const selectionRequest = useRef<AbortController | null>(null);
  const [pageSelection, setPageSelection] = useState({ filters: "", page: 1 });
  const movementCard = useRef<HTMLElement>(null);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [range, setRange] = useState(monthRange(month));
  const [importing, setImporting] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [alerts, setAlerts] = useState<Budget[]>([]);
  const [notice, setNotice] = useState("");
  const user = account.data;
  const categories = useQuery({
    queryKey: ["catalog", user?.username],
    queryFn: fetchCatalog,
    enabled: !!user,
  });
  const cats = categories.data?.categories ?? [];
  const groups = categories.data?.groups.filter((g) => !g.system) ?? [];
  const visibleCategories = cats.filter((c) => !c.group?.system);
  const overviewFilters = useMovementFilters(visibleCategories, groups);
  const savedFilters = useMovementFilters(visibleCategories, groups);
  const linkedFilters = useMovementFilters(visibleCategories, groups);
  const [fromOverview, setFromOverview] = useState(false);
  const movementFilters = fromOverview ? linkedFilters : savedFilters;
  const movementParams = movementFilters.params.toString();
  useEffect(() => {
    setSelected([]);
    setSelecting(false);
    setLoadingSelection(false);
    setPageSelection({ filters: movementParams, page: 1 });
    return () => selectionRequest.current?.abort();
  }, [section, movementParams]);
  const requestedPage =
    pageSelection.filters === movementParams ? pageSelection.page : 1;
  const movements = useQuery({
    queryKey: ["movements", movementParams, requestedPage],
    queryFn: () =>
      api<MovementPage>(
        `/transactions/page?${movementParams}&page=${requestedPage}`,
      ),
    enabled: !!user && section === "Movimenti",
    placeholderData: (previous, query) =>
      query?.queryKey[1] === movementParams ? previous : undefined,
  });
  const movementPage = movements.data;
  useEffect(() => {
    if (
      !movements.isPlaceholderData &&
      movementPage &&
      movementPage.page < requestedPage
    )
      setPageSelection({ filters: movementParams, page: movementPage.page });
  }, [
    movementPage,
    movementParams,
    movements.isPlaceholderData,
    requestedPage,
  ]);
  const movementBounds = useQuery({
    queryKey: ["movement-bounds"],
    queryFn: () => api<Period | null>("/transactions/bounds"),
    enabled:
      !!user &&
      section === "Movimenti" &&
      movementFilters.selection.preset === "all",
  });
  const report = useQuery({
    queryKey: ["report", range],
    queryFn: () => api<Report>(`/report?start=${range.start}&end=${range.end}`),
    enabled: !!user && section === "Budget",
  });
  async function selectAllMovements() {
    const controller = new AbortController();
    selectionRequest.current = controller;
    setLoadingSelection(true);
    setError("");
    try {
      const ids = await api<number[]>(
        `/transactions/selection?${movementParams}`,
        "GET",
        undefined,
        undefined,
        controller.signal,
      );
      if (!controller.signal.aborted) setSelected(ids);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    } finally {
      if (!controller.signal.aborted) setLoadingSelection(false);
    }
  }

  function goToMovementPage(page: number) {
    setPageSelection({ filters: movementParams, page });
    movementCard.current?.scrollIntoView({ block: "start" });
  }
  const byCategory = new Map(cats.map((c) => [c.id, c]));
  function budgetTarget(b: Budget) {
    const category = b.category_id ? byCategory.get(b.category_id) : undefined;
    const group = category?.group ?? groups.find((g) => g.id === b.group_id);
    return { name: category ? categoryPath(category) : group?.name, group };
  }
  useEffect(() => {
    const theme = user?.theme || "system";
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [user?.theme]);

  async function run(action: () => Promise<unknown>, close = true) {
    setBusy(true);
    setError("");
    try {
      setAlerts([]);
      await action();
      await cache.invalidateQueries();
      if (close) setEditor(null);
      setNotice("Modifiche salvate");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const write = <T,>(path: string, method: string, data?: unknown) =>
    api<T>(path, method, data, user?.csrf);
  function changeOverviewComparison(enabled: boolean) {
    setCompareOverview(enabled);
    try {
      if (enabled) sessionStorage.setItem(overviewComparisonKey, "true");
      else sessionStorage.removeItem(overviewComparisonKey);
    } catch {
      // The in-memory choice is already updated.
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      if (editor?.type === "movement") {
        const result = await write<{ alerts: Budget[] }>(
          `/transactions${editor.value ? `/${editor.value.id}` : ""}`,
          editor.value ? "PUT" : "POST",
          {
            description: data.get("description"),
            amount_cents: cents(data.get("amount")),
            category_id: Number(data.get("category")),
            date: data.get("date"),
            recurring: data.has("recurring"),
          },
        );
        setAlerts(result.alerts);
      }
      if (editor?.type === "group") {
        const name = String(data.get("name")).trim();
        if (
          /[\/\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20e3\uFE0F]/u.test(
            name,
          )
        )
          throw new Error(
            "Il nome del gruppo non può contenere emoji o barre oblique.",
          );
        await write(
          editor.value ? "/groups/" + editor.value.id : "/groups",
          editor.value ? "PUT" : "POST",
          {
            name,
            kind: data.get("kind"),
            color: data.has("colored") ? data.get("color") : null,
          },
        );
      }
      if (editor?.type === "category")
        await write(
          `/categories${editor.value ? `/${editor.value.id}` : ""}`,
          editor.value ? "PUT" : "POST",
          {
            name: [data.get("emoji"), String(data.get("name")).trim()]
              .filter(Boolean)
              .join(" "),
            ...(data.get("group")
              ? { group_id: Number(data.get("group")) }
              : { kind: data.get("kind") }),
          },
        );
      if (editor?.type === "budget") {
        const month = String(data.get("month") || "");
        const period = month
          ? monthRange(month)
          : { start: String(data.get("start")), end: String(data.get("end")) };
        if (period.start > period.end)
          throw new Error("La data iniziale deve precedere quella finale.");
        const [type, id] = String(data.get("target")).split(":");
        await write("/budgets", "PUT", {
          [type === "group" ? "group_id" : "category_id"]: Number(id),
          name: data.get("name"),
          ...(month ? { month } : period),
          amount_cents: cents(data.get("amount")),
        });
        setMonth(period.start.slice(0, 7));
        setRange(period);
      }
      if (editor?.type === "deleteGroup") {
        const action = data.get("action");
        const destinations =
          action === "transfer"
            ? Object.fromEntries(
                editor.counts.members.map((c) => [
                  c.id,
                  Number(data.get("destination-" + c.id)),
                ]),
              )
            : {};
        await write("/groups/" + editor.value.id, "DELETE", {
          action,
          destinations,
          movements: data.get("movements"),
          confirmed: true,
          revision: editor.counts.revision,
        });
      }
      if (editor?.type === "delete")
        await write(`/categories/${editor.value.id}`, "DELETE", {
          action: data.get("action"),
          confirmed: true,
          revision: editor.counts.revision,
          target_id: data.get("target") ? Number(data.get("target")) : null,
        });
    });
  }

  if (account.isPending || (user && categories.isPending))
    return <div className="loading">Caricamento…</div>;
  if (!user)
    return (
      <main className="login">
        <div className="login-layout card">
          <div className="login-intro">
            <h1 className="login-brand">
              <Brand />
            </h1>
            <p>
              Le tue finanze,
              <br />
              con chiarezza.
            </p>
          </div>
          <form
            className="login-form"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void run(async () => {
                const result = await api<Account>(
                  "/auth/login",
                  "POST",
                  Object.fromEntries(data),
                );
                changeOverviewComparison(false);
                cache.setQueryData(["account"], result);
                if (result.example_year) {
                  setMonth(`${result.example_year}-01`);
                  setRange({
                    start: `${result.example_year}-01-01`,
                    end: `${result.example_year}-03-31`,
                  });
                }
              });
            }}
          >
            <h2>Accedi</h2>
            <label>
              Nome utente
              <input name="username" autoComplete="username" required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button disabled={busy} className="primary">
              {busy ? "Accesso…" : "Accedi al tuo account"}
              <ArrowUpRight size={18} />
            </button>
            <p className="help">
              <CircleHelp size={16} /> Password dimenticata? L’amministratore
              può reimpostarla seguendo il README.
            </p>
          </form>
        </div>
      </main>
    );

  const data = report.data;
  const queryError =
    (section === "Movimenti"
      ? movements.error || movementBounds.error
      : section === "Budget"
        ? report.error
        : null) || categories.error;
  const movementsTable = (items: Movement[] = []) => (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {section === "Movimenti" && selecting && <th>Seleziona</th>}
            <th>Descrizione</th>
            <th>Categoria</th>
            <th>Data</th>
            <th className="right">Importo</th>
            <th>
              <span className="sr-only">Azioni</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((t) => {
            const category = byCategory.get(t.category_id);
            const income = category?.kind === "income";
            const toggle = () => {
              if (loadingSelection) return;
              setSelected((ids) =>
                ids.includes(t.id)
                  ? ids.filter((id) => id !== t.id)
                  : [...ids, t.id],
              );
            };
            const activate = () => {
              if (section === "Movimenti" && selecting) return toggle();
              setError("");
              setEditor({ type: "movement", value: t });
            };
            return (
              <tr
                key={t.id}
                onClick={activate}
                className={selected.includes(t.id) ? "is-selected" : ""}
              >
                {section === "Movimenti" && selecting && (
                  <td className="movement-select">
                    <input
                      style={{ width: "auto" }}
                      type="checkbox"
                      aria-label={`Seleziona ${t.description}`}
                      checked={selected.includes(t.id)}
                      disabled={loadingSelection}
                      onClick={(e) => e.stopPropagation()}
                      onChange={toggle}
                    />
                  </td>
                )}
                <td className="movement-description">
                  <button className="text-button movement-name">
                    {t.description}
                  </button>
                </td>
                <td className="movement-category">
                  {category ? (
                    <CategoryLabel category={category} />
                  ) : (
                    "Categoria non disponibile"
                  )}
                </td>
                <td className="movement-date">
                  {new Date(t.date + "T12:00:00").toLocaleDateString("it-IT")}
                </td>
                <td
                  className={`right amount ${!category ? "muted" : income ? "positive" : "expense-amount"}`}
                >
                  {category
                    ? (income ? "+" : "−") + money(t.amount_cents)
                    : "—"}
                </td>
                <td>
                  <button
                    className="icon-button delete-movement"
                    title="Elimina movimento"
                    aria-label={`Elimina ${t.description}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (
                        confirm(
                          `Eliminare il movimento “${t.description}”${category ? " di “" + categoryPath(category) + "”" : ""}?`,
                        )
                      )
                        void run(async () => {
                          await write(`/transactions/${t.id}`, "DELETE");
                          setSelected((ids) => ids.filter((id) => id !== t.id));
                        });
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!items.length && (
        <Empty
          title="Nessun movimento nel periodo"
          text="Aggiungi un movimento oppure modifica il periodo selezionato."
        />
      )}
    </div>
  );
  return (
    <div className={`shell ${collapsed ? "nav-collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-header">
          <Brand />
          {section !== "Impostazioni" && section !== "Investimenti" && (
            <MovementActions
              single={() => {
                setError("");
                setEditor({ type: "movement" });
              }}
              excel={() => setImporting(true)}
            />
          )}
          <button
            className="icon-button nav-toggle"
            aria-label={
              collapsed ? "Espandi navigazione" : "Riduci navigazione"
            }
            aria-expanded={!collapsed}
            aria-controls="main-navigation"
            title={collapsed ? "Espandi navigazione" : "Riduci navigazione"}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <PanelLeftOpen size={20} />
            ) : (
              <PanelLeftClose size={20} />
            )}
          </button>
        </div>
        <nav id="main-navigation" aria-label="Navigazione principale">
          {sections.map(({ name, icon: Icon }) => (
            <button
              key={name}
              aria-label={name}
              title={name}
              aria-current={section === name ? "page" : undefined}
              className={section === name ? "active" : ""}
              onClick={() => {
                setFromOverview(false);
                setSection(name);
                setError("");
              }}
            >
              <Icon size={19} />
              <span className="nav-label">{name}</span>
            </button>
          ))}
        </nav>
        <div className="profile">
          <span className="avatar">
            {user.username.slice(0, 2).toUpperCase()}
          </span>
          <strong className="profile-name">{user.username}</strong>
          <button
            aria-label="Esci"
            className="icon-button"
            onClick={() =>
              void run(async () => {
                await write("/auth/logout", "POST");
                changeOverviewComparison(false);
                cache.clear();
              })
            }
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="main">
        <div
          className={`content${section === "Impostazioni" || section === "Investimenti" ? "" : " has-movement-fab"}`}
        >
          <div className="page-heading" key={section}>
            <h1>{section}</h1>
            {(section === "Categorie" || section === "Budget") && (
              <button
                className="primary"
                onClick={() => {
                  setError("");
                  setEditor({
                    type: section === "Categorie" ? "group" : "budget",
                  });
                }}
              >
                <Plus size={18} />
                {section === "Categorie" ? "Nuovo gruppo" : "Imposta budget"}
              </button>
            )}
          </div>
          {section === "Budget" && (
            <div className="filters">
              <label>
                Mese
                <input
                  type="month"
                  value={month}
                  onChange={(e) => {
                    if (e.target.value) {
                      setMonth(e.target.value);
                      setRange(monthRange(e.target.value));
                    }
                  }}
                />
              </label>
              <span className="filter-divider" />
              <label>
                Dal
                <input
                  aria-label="Dal"
                  type="date"
                  value={range.start}
                  onChange={(e) =>
                    setRange({ ...range, start: e.target.value })
                  }
                />
              </label>
              <label>
                Al
                <input
                  aria-label="Al"
                  type="date"
                  value={range.end}
                  onChange={(e) => setRange({ ...range, end: e.target.value })}
                />
              </label>
              <span className="filter-note">Importi in EUR</span>
            </div>
          )}
          {(error || queryError) && !editor && (
            <p role="alert" className="error">
              {error || queryError?.message}
            </p>
          )}
          {alerts.length > 0 && (
            <aside className="budget-banner card" role="alert">
              <div>
                {alerts.map((b) => (
                  <p key={b.id}>
                    <strong>
                      Budget {b.name && "“" + b.name + "” "}superato di{" "}
                      {money(-b.difference_cents)}
                    </strong>
                    <br />
                    <span
                      className="tag"
                      style={groupStyle(budgetTarget(b).group)}
                    >
                      {budgetTarget(b).name}
                    </span>{" "}
                    · {periodLabel(b)}
                  </p>
                ))}
              </div>
              <button
                className="icon-button"
                aria-label="Chiudi avviso"
                onClick={() => setAlerts([])}
              >
                <X size={18} />
              </button>
            </aside>
          )}
          {notice && (
            <div className="sr-only" role="status">
              {notice}
            </div>
          )}
          {section === "Panoramica" && (
            <Overview
              categories={visibleCategories}
              chartCategories={cats}
              filters={overviewFilters}
              compare={compareOverview}
              onCompareChange={changeOverviewComparison}
              viewAll={() => {
                linkedFilters.setSelection(overviewFilters.selection);
                linkedFilters.setCategoryIds(overviewFilters.validIds);
                linkedFilters.setGroupIds(overviewFilters.validGroups);
                linkedFilters.setKind(overviewFilters.kind);
                linkedFilters.setRecurring(overviewFilters.recurring);
                setFromOverview(true);
                setError("");
                setSection("Movimenti");
                window.scrollTo(0, 0);
              }}
              renderMovements={movementsTable}
            />
          )}
          {section === "Movimenti" && (
            <>
              <MovementFilters
                categories={visibleCategories}
                filters={movementFilters}
                bounds={movementBounds.data}
              />
              <section className="card movements" ref={movementCard}>
                <SectionTitle
                  title="I tuoi movimenti"
                  action={
                    <div className="movement-actions">
                      <button
                        className="icon-button"
                        aria-label="Importa Excel e scarica modello"
                        title="Importa Excel e scarica modello"
                        onClick={() => setImporting(true)}
                      >
                        <FileSpreadsheet size={20} />
                      </button>
                      <MovementExport
                        key={movementParams}
                        filters={movementParams}
                        available={!movements.isError && !!movementPage?.total}
                        categories={byCategory}
                        period={
                          movementFilters.selection.preset === "all"
                            ? movementBounds.data
                            : movementFilters.selection.period
                        }
                      />
                      <button
                        type="button"
                        className="icon-button selection-toggle"
                        aria-label="Seleziona movimenti"
                        aria-pressed={selecting}
                        title={
                          selecting
                            ? "Annulla selezione"
                            : "Seleziona movimenti"
                        }
                        onClick={() => {
                          selectionRequest.current?.abort();
                          setLoadingSelection(false);
                          setSelecting(!selecting);
                          setSelected([]);
                        }}
                      >
                        <SquareCheck size={21} />
                      </button>
                    </div>
                  }
                />
                {selecting && (
                  <div className="selection-toolbar">
                    <button
                      className="secondary"
                      disabled={
                        busy ||
                        loadingSelection ||
                        !movementPage?.total ||
                        movementPage.total > 1000
                      }
                      onClick={selectAllMovements}
                    >
                      {loadingSelection
                        ? "Selezione in corso…"
                        : "Seleziona tutti nel periodo"}
                    </button>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        loadingSelection ||
                        !selected.length ||
                        selected.length > 1000
                      }
                      onClick={() => {
                        if (
                          confirm(
                            `Eliminare definitivamente ${selected.length} movimenti selezionati?`,
                          )
                        )
                          void run(async () => {
                            await write("/transactions/bulk-delete", "POST", {
                              ids: selected,
                            });
                            setSelected([]);
                            setSelecting(false);
                          });
                      }}
                    >
                      Elimina selezionati ({selected.length})
                    </button>
                    {(selected.length > 1000 ||
                      (movementPage?.total ?? 0) > 1000) && (
                      <span>
                        Seleziona al massimo 1.000 movimenti per operazione.
                      </span>
                    )}
                  </div>
                )}
                {movements.isPending ? (
                  <p className="selection-toolbar" role="status">
                    Caricamento dei movimenti…
                  </p>
                ) : (
                  movementPage && movementsTable(movementPage.items)
                )}
                {movementPage && movementPage.total > movementPage.size && (
                  <nav
                    className="movement-pagination"
                    aria-label="Pagine dei movimenti"
                  >
                    <button
                      className="secondary"
                      disabled={
                        movementPage.page === 1 || movements.isPlaceholderData
                      }
                      onClick={() => goToMovementPage(movementPage.page - 1)}
                    >
                      Precedente
                    </button>
                    <span aria-live="polite">
                      Pagina {movementPage.page} di{" "}
                      {Math.ceil(movementPage.total / movementPage.size)}
                      {" · "}
                      {movementPage.total.toLocaleString("it-IT")} movimenti
                    </span>
                    <button
                      className="secondary"
                      disabled={
                        movementPage.page * movementPage.size >=
                          movementPage.total || movements.isPlaceholderData
                      }
                      onClick={() => goToMovementPage(movementPage.page + 1)}
                    >
                      Successiva
                    </button>
                  </nav>
                )}
              </section>
            </>
          )}
          {section === "Budget" && (
            <section className="card">
              <SectionTitle
                title="Previsto e speso"
                subtitle="Confronti sull’intero periodo di ciascun budget. Gruppi e categorie hanno obiettivi indipendenti."
              />
              {data?.budgets.length ? (
                <div className="budget-grid">
                  {data.budgets.map((b) => (
                    <article
                      className="budget-item"
                      key={b.id}
                      data-over={b.difference_cents < 0}
                    >
                      <div>
                        {b.name && <strong>{b.name}</strong>}
                        <span
                          className="tag"
                          style={groupStyle(budgetTarget(b).group)}
                        >
                          {budgetTarget(b).name}
                        </span>
                        <span>{periodLabel(b)}</span>
                      </div>
                      <p>
                        <strong>{money(b.actual_cents)}</strong>
                        <span> / {money(b.budget_cents)}</span>
                      </p>
                      <progress
                        aria-label={b.name || budgetTarget(b).name}
                        max={Math.max(b.budget_cents, 1)}
                        value={Math.min(
                          b.actual_cents,
                          Math.max(b.budget_cents, 1),
                        )}
                      />
                      <small>
                        {b.difference_cents >= 0
                          ? "Disponibile"
                          : "Oltre il previsto"}
                        : {money(Math.abs(b.difference_cents))}
                      </small>
                      <button
                        className="text-button"
                        onClick={() => {
                          if (
                            confirm(
                              `Rimuovere il budget ${b.name ? "“" + b.name + "” " : ""}per “${budgetTarget(b).name}” (${periodLabel(b)})?`,
                            )
                          )
                            void run(() => write(`/budgets/${b.id}`, "DELETE"));
                        }}
                      >
                        Rimuovi budget
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <Empty
                  title="Nessun budget impostato"
                  text="Scegli un gruppo o una categoria e imposta un budget per un mese o un intervallo di date."
                />
              )}
            </section>
          )}
          {section === "Categorie" && (
            <Categories
              groups={groups}
              cats={visibleCategories}
              busy={busy}
              reorder={(id, ids) =>
                run(() => write("/groups/" + id + "/order", "PUT", { ids }))
              }
              edit={(next) => {
                setError("");
                setEditor(next);
              }}
              error={setError}
            />
          )}
          {section === "Investimenti" && <Investments user={user} />}
          {section === "Impostazioni" && (
            <section className="card settings">
              <SectionTitle title="Aspetto" />
              <label>
                Tema
                <select
                  aria-label="Tema"
                  value={user.theme}
                  disabled={busy}
                  onChange={(e) =>
                    void run(
                      () =>
                        write("/auth/appearance", "PATCH", {
                          theme: e.target.value,
                        }),
                      false,
                    )
                  }
                >
                  <option value="system">Come il sistema</option>
                  <option value="light">Chiaro</option>
                  <option value="dark">Scuro</option>
                </select>
              </label>
              <p>
                La preferenza è salvata nel tuo account e ti segue su ogni
                dispositivo.
              </p>
              <button
                className="secondary settings-logout"
                onClick={() =>
                  void run(async () => {
                    await write("/auth/logout", "POST");
                    changeOverviewComparison(false);
                    cache.clear();
                  })
                }
              >
                Esci dall’account
              </button>
            </section>
          )}
        </div>
      </main>

      {importing && (
        <MovementImport
          categories={visibleCategories}
          close={() => setImporting(false)}
          save={async (rows, missing) => {
            const result = await write<{ alerts: Budget[] }>(
              "/transactions/import",
              "POST",
              { rows, missing },
            );
            setAlerts(result.alerts);
            await cache.invalidateQueries();
          }}
        />
      )}
      {editor && (
        <EntryEditor
          editor={editor}
          cats={cats}
          month={month}
          busy={busy}
          error={error}
          close={() => setEditor(null)}
          submit={submit}
          groups={groups}
        />
      )}
    </div>
  );
}
