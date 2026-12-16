"use client";

import { useEffect, useState, type FormEvent } from "react";
import EntryEditor, { type Editor } from "./EntryEditor";
import { Brand, Empty, SectionTitle, Stat, CategoryRow } from "./components";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartNoAxesCombined,
  CircleHelp,
  LayoutDashboard,
  List,
  LogOut,
  Plus,
  Settings,
  Shapes,
  Target,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  api,
  cents,
  money,
  monthRange,
  today,
  type Account,
  type Category,
  type Movement,
  type Report,
} from "../../lib/api";

const palette = [
  "#398875",
  "#e2a04b",
  "#7b78bf",
  "#4e90b7",
  "#bd6e86",
  "#95a857",
];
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
  const [section, setSection] = useState("Panoramica");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [month, setMonth] = useState(today().slice(0, 7));
  const [range, setRange] = useState(monthRange(month));
  useEffect(() => {
    setSelected([]);
    setSelecting(false);
  }, [section, range.start, range.end]);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const user = account.data;
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: () => api<Category[]>("/categories"),
    enabled: !!user,
  });
  const movements = useQuery({
    queryKey: ["movements", range],
    queryFn: () =>
      api<Movement[]>(`/transactions?start=${range.start}&end=${range.end}`),
    enabled: !!user,
  });
  const report = useQuery({
    queryKey: ["report", range],
    queryFn: () => api<Report>(`/report?start=${range.start}&end=${range.end}`),
    enabled: !!user,
  });
  const cats = categories.data || [];
  const label = (id: number) => {
    const c = cats.find((c) => c.id === id);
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
  const write = (path: string, method: string, data?: unknown) =>
    api(path, method, data, user?.csrf);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      if (editor?.type === "movement")
        await write(
          `/transactions${editor.value ? `/${editor.value.id}` : ""}`,
          editor.value ? "PUT" : "POST",
          {
            description: data.get("description"),
            amount_cents: cents(data.get("amount")),
            category_id: Number(data.get("category")),
            date: data.get("date"),
          },
        );
      if (editor?.type === "category")
        await write(
          `/categories${editor.value ? `/${editor.value.id}` : ""}`,
          editor.value ? "PUT" : "POST",
          {
            name: data.get("name"),
            kind: data.get("kind"),
            parent_id: data.get("parent") ? Number(data.get("parent")) : null,
            position: Number(data.get("position")),
          },
        );
      if (editor?.type === "budget")
        await write("/budgets", "PUT", {
          category_id: Number(data.get("category")),
          month: data.get("month"),
          amount_cents: cents(data.get("amount")),
        });
      if (editor?.type === "delete")
        await write(`/categories/${editor.value.id}`, "DELETE", {
          action: data.get("action"),
          target_id: data.get("target") ? Number(data.get("target")) : null,
        });
    });
  }

  if (account.isPending)
    return <div className="loading">Prepariamo il tuo spazio…</div>;
  if (!user)
    return (
      <main className="login">
        <div className="login-copy">
          <Brand />
          <span className="eyebrow">UNO SPAZIO PER LE TUE FINANZE</span>
          <h1>
            Più chiarezza.
            <br />
            Più tranquillità.
          </h1>
          <p>
            Entrate, spese e obiettivi.
            <br />
            Tutto parte da una buona abitudine.
          </p>
          <div className="login-decoration">
            <ChartNoAxesCombined size={100} strokeWidth={1} />
          </div>
        </div>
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
          <span className="eyebrow">BENVENUTO SU BUDD_GET</span>
          <h2>Il tuo punto di partenza</h2>
          <p>Accedi al tuo spazio personale.</p>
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
  const expenseCategories =
    data?.categories.filter((c) => c.kind === "expense") || [];
  function options() {
    return cats.map((c) => (
      <option key={c.id} value={c.id}>
        {c.kind === "income" ? "Entrate" : "Uscite"} · {label(c.id)}
      </option>
    ));
  }
  const movementsTable = (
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
          {(section === "Panoramica"
            ? movements.data?.slice(0, 5)
            : movements.data
          )?.map((t) => {
            const income =
              cats.find((c) => c.id === t.category_id)?.kind === "income";
            return (
              <tr key={t.id}>
                {section === "Movimenti" && selecting && (
                  <td>
                    <input
                      style={{ width: "auto" }}
                      type="checkbox"
                      aria-label={`Seleziona ${t.description}`}
                      checked={selected.includes(t.id)}
                      onChange={(e) =>
                        setSelected((ids) =>
                          e.target.checked
                            ? [...ids, t.id]
                            : ids.filter((id) => id !== t.id),
                        )
                      }
                    />
                  </td>
                )}
                <td>
                  <button
                    className="text-button movement-name"
                    onClick={() => {
                      setError("");
                      setEditor({ type: "movement", value: t });
                    }}
                  >
                    {t.description}
                  </button>
                </td>
                <td>
                  <span className="tag">{label(t.category_id)}</span>
                </td>
                <td>
                  {new Date(t.date + "T12:00:00").toLocaleDateString("it-IT")}
                </td>
                <td className={`right amount ${income ? "positive" : ""}`}>
                  {income ? "+" : "−"}
                  {money(t.amount_cents)}
                </td>
                <td>
                  <button
                    className="text-button muted"
                    aria-label={`Elimina ${t.description}`}
                    onClick={() => {
                      if (confirm(`Eliminare il movimento “${t.description}”?`))
                        void run(() =>
                          write(`/transactions/${t.id}`, "DELETE"),
                        );
                    }}
                  >
                    Elimina
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!movements.data?.length && (
        <Empty
          title="Ogni abitudine inizia da un movimento"
          text="Registra la prima entrata o spesa. La tua panoramica prenderà forma qui."
        />
      )}
    </div>
  );
  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">IL TUO SPAZIO</div>
        <nav>
          {sections.map(({ name, icon: Icon }) => (
            <button
              key={name}
              className={section === name ? "active" : ""}
              onClick={() => {
                setSection(name);
                setError("");
              }}
            >
              <Icon size={19} />
              {name}
              {section === name && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="eyebrow">UN PASSO ALLA VOLTA</span>
          <p>Le piccole abitudini fanno spazio ai grandi progetti.</p>
          <span>Il tuo budget, al tuo ritmo.</span>
        </div>
        <div className="profile">
          <span className="avatar">
            {user.username.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <strong>{user.username}</strong>
            <small>Spazio personale</small>
          </div>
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
        <header className="topbar">
          <span>
            Il tuo spazio <span className="slash">/</span>{" "}
            <strong>Budgeting</strong>
          </span>
          <span className="private-pill">
            <span /> Personale
          </span>
        </header>
        <div className="content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">LE TUE FINANZE, CON CHIAREZZA</span>
              <h1>
                {section === "Panoramica" ? "Uno sguardo d’insieme" : section}
              </h1>
              <p>
                {section === "Panoramica"
                  ? "Tieni il presente sotto controllo. Fai spazio ai tuoi progetti."
                  : section === "Budget"
                    ? "Dai una direzione alle tue spese, una categoria alla volta."
                    : section === "Categorie"
                      ? "Organizza le tue finanze nel modo che ha senso per te."
                      : section === "Impostazioni"
                        ? "Il tuo spazio, come piace a te."
                        : "Tutte le tue entrate e uscite, in un unico posto."}
              </p>
            </div>
            {section !== "Impostazioni" && (
              <button
                className="primary"
                onClick={() => {
                  setError("");
                  setEditor({
                    type:
                      section === "Categorie"
                        ? "category"
                        : section === "Budget"
                          ? "budget"
                          : "movement",
                  });
                }}
              >
                <Plus size={18} />
                {section === "Categorie"
                  ? "Nuova categoria"
                  : section === "Budget"
                    ? "Imposta budget"
                    : "Nuovo movimento"}
              </button>
            )}
          </div>
          {section !== "Impostazioni" && section !== "Categorie" && (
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
          {(error || report.error || movements.error || categories.error) &&
            !editor && (
              <p role="alert" className="error">
                {error ||
                  report.error?.message ||
                  movements.error?.message ||
                  categories.error?.message}
              </p>
            )}
          {notice && (
            <div className="sr-only" role="status">
              {notice}
            </div>
          )}
          {section === "Panoramica" && (
            <>
              <div className="stats">
                <Stat
                  title="Entrate"
                  value={data?.income || 0}
                  icon={<ArrowDownLeft size={22} />}
                  positive
                />
                <Stat
                  title="Uscite"
                  value={data?.expense || 0}
                  icon={<ArrowUpRight size={22} />}
                />
                <Stat
                  title="Saldo del periodo"
                  value={data?.balance || 0}
                  icon={<Wallet size={22} />}
                  featured
                />
              </div>
              <div className="charts">
                <section className="card">
                  <SectionTitle
                    title="Dove vanno le tue spese"
                    subtitle="Distribuzione per categoria"
                  />
                  {expenseCategories.length ? (
                    <div className="donut-layout">
                      <div className="donut">
                        <ResponsiveContainer width="100%" height={220}>
                          <PieChart>
                            <Pie
                              isAnimationActive={false}
                              data={expenseCategories}
                              dataKey="amount"
                              nameKey="name"
                              innerRadius={68}
                              outerRadius={94}
                              paddingAngle={4}
                              stroke="none"
                            >
                              {expenseCategories.map((c, i) => (
                                <Cell
                                  key={c.id}
                                  fill={palette[i % palette.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip formatter={(v) => money(Number(v))} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="donut-center">
                          <small>Uscite totali</small>
                          <strong>{money(data?.expense || 0)}</strong>
                        </div>
                      </div>
                      <div className="legend">
                        {expenseCategories.map((c, i) => (
                          <div key={c.id}>
                            <span
                              style={{
                                background: palette[i % palette.length],
                              }}
                            />
                            {c.name}
                            <strong>{money(c.amount)}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <Empty
                      title="Il quadro si compone con te"
                      text="Le categorie delle tue spese compariranno qui."
                    />
                  )}
                </section>
                <section className="card">
                  <SectionTitle
                    title="Il ritmo delle tue finanze"
                    subtitle="Entrate e uscite, mese dopo mese"
                  />
                  {data?.months.length ? (
                    <div className="trend">
                      <ResponsiveContainer width="100%" height={235}>
                        <BarChart data={data.months} barGap={5}>
                          <CartesianGrid
                            vertical={false}
                            stroke="var(--border)"
                          />
                          <XAxis
                            dataKey="month"
                            tick={{ fill: "var(--muted)", fontSize: 12 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tickFormatter={(v) => `${Number(v) / 100} €`}
                            tick={{ fill: "var(--muted)", fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            formatter={(v) => money(Number(v))}
                            contentStyle={{
                              background: "var(--surface)",
                              border: "1px solid var(--border)",
                              borderRadius: 10,
                            }}
                          />
                          <Bar
                            isAnimationActive={false}
                            name="Entrate"
                            dataKey="income"
                            fill="#398875"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                          />
                          <Bar
                            isAnimationActive={false}
                            name="Uscite"
                            dataKey="expense"
                            fill="#e2a04b"
                            radius={[4, 4, 0, 0]}
                            maxBarSize={28}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                      <div className="chart-key">
                        <span>
                          <i style={{ background: palette[0] }} />
                          Entrate
                        </span>
                        <span>
                          <i style={{ background: palette[1] }} />
                          Uscite
                        </span>
                      </div>
                    </div>
                  ) : (
                    <Empty
                      title="Trova il tuo ritmo"
                      text="Aggiungi movimenti per vedere l’andamento mensile."
                    />
                  )}
                </section>
              </div>
            </>
          )}
          {(section === "Panoramica" || section === "Movimenti") && (
            <section className="card movements">
              <SectionTitle
                title={
                  section === "Panoramica"
                    ? "Ultimi movimenti"
                    : "I tuoi movimenti"
                }
                subtitle="Una traccia delle tue scelte quotidiane"
                action={
                  section === "Panoramica" && (
                    <button
                      className="text-button"
                      onClick={() => setSection("Movimenti")}
                    >
                      Vedi tutti →
                    </button>
                  )
                }
              />
              {section === "Movimenti" && (
                <div className="selection-toolbar">
                  <button
                    className="secondary"
                    onClick={() => {
                      setSelecting(!selecting);
                      setSelected([]);
                    }}
                  >
                    {selecting ? "Annulla selezione" : "Seleziona movimenti"}
                  </button>
                  {selecting && (
                    <>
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
                          busy || !selected.length || selected.length > 1000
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
                      {selected.length > 1000 && (
                        <span>
                          Seleziona al massimo 1.000 movimenti per operazione.
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}
              {movementsTable}
            </section>
          )}
          {section === "Budget" && (
            <section className="card">
              <SectionTitle
                title="Previsto e speso"
                subtitle="Confronti su mesi interi. Categorie e sottocategorie hanno obiettivi indipendenti."
              />
              {data?.budgets.length ? (
                <div className="budget-grid">
                  {data.budgets.map((b) => (
                    <article className="budget-item" key={b.id}>
                      <div>
                        <strong>{label(b.category_id)}</strong>
                        <span>{b.month}</span>
                      </div>
                      <p>
                        <strong>{money(b.actual_cents)}</strong>
                        <span> / {money(b.budget_cents)}</span>
                      </p>
                      <progress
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
                  title="I tuoi obiettivi sono facoltativi"
                  text="Imposta un budget mensile su una categoria o sottocategoria per confrontare previsto e speso."
                />
              )}
            </section>
          )}
          {section === "Categorie" && (
            <div className="category-columns">
              {(["income", "expense"] as const).map((kind) => (
                <section key={kind} className="card">
                  <SectionTitle
                    title={kind === "income" ? "Entrate" : "Uscite"}
                    subtitle="Categorie e sottocategorie"
                  />
                  <div className="category-list">
                    {cats
                      .filter((c) => c.kind === kind && !c.parent_id)
                      .map((c) => (
                        <div key={c.id}>
                          <CategoryRow
                            category={c}
                            edit={(c) => {
                              setError("");
                              setEditor({ type: "category", value: c });
                            }}
                            remove={async (c) => {
                              setError("");
                              try {
                                const counts = await api<{
                                  transactions: number;
                                  budgets: number;
                                  children: number;
                                }>(`/categories/${c.id}/deletion`);
                                setEditor({ type: "delete", value: c, counts });
                              } catch (e) {
                                setError((e as Error).message);
                              }
                            }}
                          />
                          {cats
                            .filter((s) => s.parent_id === c.id)
                            .map((s) => (
                              <div className="subcategory" key={s.id}>
                                <CategoryRow
                                  category={s}
                                  edit={(c) =>
                                    setEditor({ type: "category", value: c })
                                  }
                                  remove={async (c) => {
                                    const counts = await api<{
                                      transactions: number;
                                      budgets: number;
                                      children: number;
                                    }>(`/categories/${c.id}/deletion`);
                                    setEditor({
                                      type: "delete",
                                      value: c,
                                      counts,
                                    });
                                  }}
                                />
                              </div>
                            ))}
                        </div>
                      ))}
                    {!cats.some((c) => c.kind === kind) && (
                      <Empty
                        title="Fai spazio alle tue categorie"
                        text="Crea la prima categoria per iniziare."
                      />
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}
          {section === "Impostazioni" && (
            <section className="card settings">
              <SectionTitle
                title="Aspetto"
                subtitle="Scegli come vivere il tuo spazio."
              />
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
          <footer>
            budd_get <span>Un po’ più di chiarezza, ogni giorno.</span>
          </footer>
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
