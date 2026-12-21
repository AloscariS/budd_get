import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, Calculator, Minus } from "lucide-react";
import { api, cents, money, today, type Account } from "../../lib/api";
import styles from "./Investments.module.css";

type Result = {
  net_gain_cents: number;
  tax_cents: number;
  inflation_adjustment_cents: number;
  real_gain_cents: number;
};

type Purchase = {
  id: number;
  date: string;
  amount_cents: number;
  fee_cents: number;
  unit_price_cents: number;
  shares: string;
};

const dateFormat = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "long",
  timeZone: "UTC",
});
const shareFormat = new Intl.NumberFormat("it-IT", {
  minimumFractionDigits: 6,
  maximumFractionDigits: 6,
});

function signedMoney(value: number) {
  return (value > 0 ? "+" : "") + money(value);
}

function decimal(data: FormData, key: string) {
  return String(data.get(key) ?? "")
    .trim()
    .replace(",", ".")
    .replace("−", "-")
    .replace(/^\+/, "");
}

function amount(data: FormData, key: string) {
  return cents(decimal(data, key) || "0");
}

function gain(data: FormData) {
  const value = decimal(data, "gain");
  return value.startsWith("-") ? -cents(value.slice(1)) : cents(value);
}

function Outcome({ result }: { result: Result | null }) {
  const real = result?.real_gain_cents ?? 0;
  const Icon = real > 0 ? ArrowUpRight : real < 0 ? ArrowDownRight : Minus;
  return (
    <section
      className={"card " + styles.result}
      aria-label="Risultato del calcolo"
      aria-live="polite"
    >
      <div className={styles.hero}>
        <div className={styles.heroIcon}>
          <Icon size={22} aria-hidden="true" />
        </div>
        <span>Dopo commissioni, imposte e inflazione</span>
        <strong>{result ? signedMoney(real) : "—"}</strong>
        <span>
          {!result
            ? "Risultato in euro di oggi"
            : real > 0
              ? "Profitto reale"
              : real < 0
                ? "Perdita reale"
                : "In pareggio"}
        </span>
      </div>
      {result ? (
        <dl className={styles.breakdown}>
          <div>
            <dt>Imposte stimate</dt>
            <dd>{money(result.tax_cents)}</dd>
          </div>
          <div>
            <dt>Risultato prima dell’inflazione</dt>
            <dd>{signedMoney(result.net_gain_cents)}</dd>
          </div>
          <div>
            <dt>Rivalutazione del capitale</dt>
            <dd>{signedMoney(result.inflation_adjustment_cents)}</dd>
          </div>
        </dl>
      ) : (
        <p className={styles.placeholder}>
          Compila i dati di acquisto e vendita per stimare quanto resta in
          termini di potere d’acquisto.
        </p>
      )}
    </section>
  );
}

function CalculatorForm({ user }: { user: Account }) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setResult(null);
    setError("");
    setPending(true);
    try {
      setResult(
        await api<Result>(
          "/investments/simulate",
          "POST",
          {
            invested_cents: amount(data, "invested"),
            purchase_date: data.get("purchaseDate"),
            gross_gain_cents: gain(data),
            sale_fee_cents: amount(data, "saleFee"),
            tax_percent: decimal(data, "tax"),
            annual_inflation: decimal(data, "inflation"),
          },
          user.csrf,
        ),
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Calcolo non disponibile.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.layout}>
      <form
        className={"card " + styles.panel}
        onSubmit={calculate}
        onChange={() => {
          setResult(null);
          setError("");
        }}
      >
        <h2>Profitto o perdita</h2>
        <fieldset disabled={pending}>
          <div className={styles.fields}>
            <label>
              Capitale investito (€)
              <input
                name="invested"
                inputMode="decimal"
                placeholder="1000,00"
                required
              />
              <small>Quanto hai speso all’acquisto.</small>
            </label>
            <label>
              Data di acquisto
              <input
                name="purchaseDate"
                type="date"
                min="1900-01-01"
                max={today()}
                required
              />
              <small>Serve a calcolare l’inflazione del periodo.</small>
            </label>
            <label>
              Guadagno lordo (€)
              <input name="gain" placeholder="150,00" required />
              <small>Dato del broker. Usa il segno − per una perdita.</small>
            </label>
            <label>
              Commissioni di vendita (€)
              <input name="saleFee" inputMode="decimal" placeholder="0,00" />
            </label>
            <label>
              Imposte (%)
              <input name="tax" inputMode="decimal" placeholder="0" required />
              <small>
                Aliquota sul guadagno positivo dopo le commissioni di vendita.
              </small>
            </label>
            <label>
              Inflazione media annua (%)
              <input name="inflation" placeholder="2,5" required />
            </label>
          </div>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <button className="primary" type="submit">
            <Calculator size={17} aria-hidden="true" />
            {pending ? "Calcolo…" : "Calcola risultato"}
          </button>
        </fieldset>
      </form>
      <Outcome result={result} />
    </div>
  );
}

function PurchaseRegister({ user }: { user: Account }) {
  const queryClient = useQueryClient();
  const key = ["investment-purchases", user.username];
  const purchases = useQuery({
    queryKey: key,
    queryFn: () => api<Purchase[]>("/investments/purchases"),
  });
  const [shares, setShares] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function preview(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    try {
      const spent = amount(data, "amount");
      const price = amount(data, "price");
      setShares(spent > 0 && price > 0 ? spent / price : null);
    } catch {
      setShares(null);
    }
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    setPending(true);
    try {
      await api<Purchase>(
        "/investments/purchases",
        "POST",
        {
          date: data.get("date"),
          amount_cents: amount(data, "amount"),
          fee_cents: amount(data, "fee"),
          unit_price_cents: amount(data, "price"),
        },
        user.csrf,
      );
      form.reset();
      setShares(null);
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Salvataggio non riuscito.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className={"card " + styles.panel}
      aria-labelledby="investment-purchases-title"
    >
      <h2 id="investment-purchases-title">Registro acquisti</h2>
      <p className={styles.subtitle}>
        Facoltativo. Salva un acquisto come riferimento.
      </p>
      <form onSubmit={save} onChange={preview}>
        <fieldset disabled={pending}>
          <div className={styles.purchaseFields}>
            <label>
              Data
              <input
                name="date"
                type="date"
                defaultValue={today()}
                min="1900-01-01"
                max={today()}
                required
              />
            </label>
            <label>
              Importo investito (€)
              <input
                name="amount"
                inputMode="decimal"
                placeholder="500,00"
                required
              />
              <small>Escluse le commissioni.</small>
            </label>
            <label>
              Prezzo per azione (€)
              <input
                name="price"
                inputMode="decimal"
                placeholder="80,13"
                required
              />
            </label>
            <label>
              Commissioni di acquisto (€)
              <input name="fee" inputMode="decimal" placeholder="0,00" />
            </label>
          </div>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.purchaseFooter}>
            <output className={styles.preview}>
              Azioni o quote{" "}
              <strong>
                {shares === null ? "—" : shareFormat.format(shares)}
              </strong>
            </output>
            <button type="submit" className="secondary">
              {pending ? "Salvataggio…" : "Salva acquisto"}
            </button>
          </div>
        </fieldset>
      </form>
      {purchases.isError && (
        <p className={styles.error} role="alert">
          Non è stato possibile caricare gli acquisti.
        </p>
      )}
      {purchases.isPending && (
        <p className={styles.subtitle} role="status">
          Caricamento acquisti…
        </p>
      )}
      {!!purchases.data?.length && (
        <ul className={styles.purchases} aria-label="Acquisti salvati">
          {purchases.data.map((purchase) => (
            <li key={purchase.id}>
              <time dateTime={purchase.date}>
                {dateFormat.format(new Date(purchase.date))}
              </time>
              <div>
                <strong>{shareFormat.format(Number(purchase.shares))}</strong>{" "}
                azioni o quote
              </div>
              <div>
                {money(purchase.amount_cents)} a{" "}
                {money(purchase.unit_price_cents)} per azione
              </div>
              <div>{money(purchase.fee_cents)} di commissioni</div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Investments({ user }: { user: Account }) {
  return (
    <div className={styles.workspace}>
      <CalculatorForm user={user} />
      <PurchaseRegister user={user} />
    </div>
  );
}
