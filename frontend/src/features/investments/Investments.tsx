import { useState, type FormEvent } from "react";
import PurchaseRegister from "./PurchaseRegister";
import { ArrowDownRight, ArrowUpRight, Calculator, Minus } from "lucide-react";
import { api, cents, money, today, type Account } from "../../lib/api";
import styles from "./Investments.module.css";

type Result = {
  net_gain_cents: number;
  tax_cents: number;
  inflation_adjustment_cents: number;
  real_gain_cents: number;
};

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

export default function Investments({ user }: { user: Account }) {
  return (
    <div className={styles.workspace}>
      <CalculatorForm user={user} />
      <PurchaseRegister user={user} />
    </div>
  );
}
