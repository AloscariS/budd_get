"use client";

import { useEffect, useState, type FormEvent } from "react";
import Categories from "./Categories";
import EntryEditor, { type Editor } from "./EntryEditor";
import Overview from "./Overview";
import MovementFilters, { useMovementFilters } from "./MovementFilters";
import { periodLabel, type Period } from "./overviewPeriods";
import { Brand, Empty, SectionTitle } from "./components";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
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
} from "lucide-react";
import {
  api,
  cents,
  money,
  monthRange,
  today,
  type Account,
  type Budget,
  type Category,
  type Movement,
  type Report,
} from "../../lib/api";

const sections = [
  { name: "Panoramica", icon: LayoutDashboard },
  { name: "Movimenti", icon: List },
  { name: "Budget", icon: Target },
  { name: "Categorie", icon: Shapes },
  { name: "Impostazioni", icon: Settings },
];

export default function BudgetApp() {
  const cache = useQueryClient();
  const account = useQuery({
    queryKey: ["account"],
    queryFn: () => api<Account>("/auth/me"),
  });
  const [collapsed, setCollapsed] = useState(false);
  const [section, setSection] = useState("Panoramica");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [range, setRange] = useState(monthRange(month));
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [alerts, setAlerts] = useState<Budget[]>([]);
  const [notice, setNotice] = useState("");
  const user = account.data;
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<Category[]>("/categories"),
    enabled: !!user,
  });
  const cats = categories.data || [];
  const visibleCategories = cats.filter((category) => !category.system);
  const overviewFilters = useMovementFilters(visibleCategories);
  const savedFilters = useMovementFilters(visibleCategories);
  const linkedFilters = useMovementFilters(visibleCategories);
  const [fromOverview, setFromOverview] = useState(false);
  const movementFilters = fromOverview ? linkedFilters : savedFilters;
  const movementParams = movementFilters.params.toString();
  useEffect(() => {
    setSelected([]);
    setSelecting(false);
  }, [section, movementParams]);
  const movements = useQuery({
    queryKey: ["movements", movementParams],
    queryFn: () => api<Movement[]>(`/transactions?${movementParams}`),
    enabled: !!user && section === "Movimenti",
  });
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
  const visibleSelected = selected.filter((id) =>
    movements.data?.some((item) => item.id === id),
  );
  const label = (id: number) => {
    const c = cats.find((c) => c.id === id);
    if (c?.system) return "Senza categoria";
    const p = cats.find((p) => p.id === c?.parent_id);
    return c ? `${p ? p.name + " / " : ""}${c.name}` : "";
  };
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
      if (editor?.type === "category")
        await write(
          `/categories${editor.value ? `/${editor.value.id}` : ""}`,
          editor.value ? "PUT" : "POST",
          {
            name: [data.get("emoji"), String(data.get("name")).trim()]
              .filter(Boolean)
              .join(" "),
            kind: data.get("kind"),
            parent_id: data.get("parent") ? Number(data.get("parent")) : null,
            position: Number(data.get("position")),
          },
        );
      if (editor?.type === "budget") {
        const month = String(data.get("month") || "");
        const period = month
          ? monthRange(month)
          : { start: String(data.get("start")), end: String(data.get("end")) };
        if (period.start > period.end)
          throw new Error("La data iniziale deve precedere quella finale.");
        await write("/budgets", "PUT", {
          category_id: Number(data.get("category")),
          name: data.get("name"),
          ...(month ? { month } : period),
          amount_cents: cents(data.get("amount")),
        });
        setMonth(period.start.slice(0, 7));
        setRange(period);
      }
      if (editor?.type === "delete")
        await write(`/categories/${editor.value.id}`, "DELETE", {
          action: data.get("action"),
          target_id: data.get("target") ? Number(data.get("target")) : null,
        });
    });
  }

  if (account.isPending) return <div className="loading">Caricamento…</div>;
  if (!user)
    return (
      <main className="login">
        <h1 className="login-brand">
          <Brand />
        </h1>
        <form
          className="login-form card"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void run(async () => {
              const result = await api<Account>(
                "/auth/login",
                "POST",
                Object.fromEntries(data),
              );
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
            <CircleHelp size={16} /> Password dimenticata? L’amministratore può
            reimpostarla seguendo il README.
          </p>
        </form>
      </main>
    );

  const data = report.data;
  const queryError =
    (section === "Movimenti"
      ? movements.error || movementBounds.error
      : section === "Budget"
        ? report.error
        : null) || categories.error;
  function options() {
    return visibleCategories.map((c) => (
      <option key={c.id} value={c.id}>
        {c.kind === "income" ? "Entrate" : "Uscite"} · {label(c.id)}
      </option>
    ));
  }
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
            const income =
              cats.find((c) => c.id === t.category_id)?.kind === "income";
            const toggle = () =>
              setSelected((ids) =>
                ids.includes(t.id)
                  ? ids.filter((id) => id !== t.id)
                  : [...ids, t.id],
              );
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
                  <span className="tag">{label(t.category_id)}</span>
                </td>
                <td className="movement-date">
                  {new Date(t.date + "T12:00:00").toLocaleDateString("it-IT")}
                </td>
                <td
                  className={`right amount ${income ? "positive" : "expense-amount"}`}
                >
                  {income ? "+" : "−"}
                  {money(t.amount_cents)}
                </td>
                <td>
                  <button
                    className="icon-button delete-movement"
                    title="Elimina movimento"
                    aria-label={`Elimina ${t.description}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (confirm(`Eliminare il movimento “${t.description}”?`))
                        void run(() =>
                          write(`/transactions/${t.id}`, "DELETE"),
                        );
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
          {section !== "Impostazioni" && (
            <button
              type="button"
              className="movement-fab"
              aria-label="Nuovo movimento"
              title="Nuovo movimento"
              onClick={() => {
                setError("");
                setEditor({ type: "movement" });
              }}
            >
              <Plus aria-hidden="true" size={30} strokeWidth={2.5} />
            </button>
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
          className={`content${section === "Impostazioni" ? "" : " has-movement-fab"}`}
        >
          <div className="page-heading" key={section}>
            <h1>{section}</h1>
            {(section === "Categorie" || section === "Budget") && (
              <button
                className="primary"
                onClick={() => {
                  setError("");
                  setEditor({
                    type: section === "Categorie" ? "category" : "budget",
                  });
                }}
              >
                <Plus size={18} />
                {section === "Categorie" ? "Nuova categoria" : "Imposta budget"}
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
                    {label(b.category_id)} · {periodLabel(b)}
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
              viewAll={() => {
                linkedFilters.setSelection(overviewFilters.selection);
                linkedFilters.setCategoryIds([]);
                linkedFilters.setKind("");
                linkedFilters.setRecurring("");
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
              <section className="card movements">
                <SectionTitle
                  title="I tuoi movimenti"
                  action={
                    <button
                      type="button"
                      className="icon-button selection-toggle"
                      aria-label="Seleziona movimenti"
                      aria-pressed={selecting}
                      title={
                        selecting ? "Annulla selezione" : "Seleziona movimenti"
                      }
                      onClick={() => {
                        setSelecting(!selecting);
                        setSelected([]);
                      }}
                    >
                      <SquareCheck size={21} />
                    </button>
                  }
                />
                {selecting && (
                  <div className="selection-toolbar">
                    <button
                      className="secondary"
                      onClick={() =>
                        setSelected((movements.data || []).map((t) => t.id))
                      }
                    >
                      Seleziona tutti nel periodo
                    </button>
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        !visibleSelected.length ||
                        visibleSelected.length > 1000
                      }
                      onClick={() => {
                        if (
                          confirm(
                            `Eliminare definitivamente ${visibleSelected.length} movimenti selezionati?`,
                          )
                        )
                          void run(async () => {
                            await write("/transactions/bulk-delete", "POST", {
                              ids: visibleSelected,
                            });
                            setSelected([]);
                            setSelecting(false);
                          });
                      }}
                    >
                      Elimina selezionati ({visibleSelected.length})
                    </button>
                    {visibleSelected.length > 1000 && (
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
                  movements.data && movementsTable(movements.data)
                )}
              </section>
            </>
          )}
          {section === "Budget" && (
            <section className="card">
              <SectionTitle
                title="Previsto e speso"
                subtitle="Confronti sull’intero periodo di ciascun budget. Categorie e sottocategorie hanno obiettivi indipendenti."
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
                        <strong>{b.name || label(b.category_id)}</strong>
                        {b.name && <span>{label(b.category_id)}</span>}
                        <span>{periodLabel(b)}</span>
                      </div>
                      <p>
                        <strong>{money(b.actual_cents)}</strong>
                        <span> / {money(b.budget_cents)}</span>
                      </p>
                      <progress
                        aria-label={b.name || label(b.category_id)}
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
                              "Rimuovere questo budget e il relativo confronto?",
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
                  text="Scegli una categoria e imposta un budget per un mese o un intervallo di date."
                />
              )}
            </section>
          )}
          {section === "Categorie" && (
            <Categories
              cats={visibleCategories}
              busy={busy}
              reorder={(id, ids) =>
                run(() =>
                  write("/categories/" + id + "/children", "PUT", { ids }),
                )
              }
              edit={(next) => {
                setError("");
                setEditor(next);
              }}
              error={setError}
            />
          )}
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

      {editor && (
        <EntryEditor
          editor={editor}
          cats={cats}
          month={month}
          busy={busy}
          error={error}
          close={() => setEditor(null)}
          submit={submit}
          options={options}
          label={label}
        />
      )}
    </div>
  );
}
