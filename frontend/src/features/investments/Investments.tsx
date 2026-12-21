import { useState, useRef, type FormEvent } from "react";
import { Calculator, Info, ArrowRight } from "lucide-react";
import { api, cents, money, type Account } from "../../lib/api";
import styles from "./Investments.module.css";

type Result = {
  cost: number;
  value: number;
  proceeds: number;
  gain: number;
  adjusted_cost: number;
  real_gain: number;
};

function decimal(data: FormData, key: string) {
  const value = String(data.get(key))
    .trim()
    .replace(",", ".")
    .replace("−", "-")
    .replace(/^\+/, "");
  if (!/^-?\d+(\.\d+)?$/.test(value))
    throw new Error(
      "Usa solo numeri, senza simboli o separatori delle migliaia.",
    );
  return value;
}

function difference(value: number) {
  return (value > 0 ? "+" : "") + money(value);
}

function Outcome({ result }: { result: Result | null }) {
  const real = result?.real_gain;
  return (
    <>
      <div className={styles.hero}>
        <span>Se vendi tutto oggi</span>
        <strong>{result ? money(result.proceeds) : "—"}</strong>
        <span>Incasso stimato dopo i costi indicati</span>
      </div>
      <div className={styles.summary}>
        <div>
          Guadagno o perdita<b>{result ? difference(result.gain) : "—"}</b>
        </div>
        <div>
          Al netto dell’inflazione
          <b>{real !== undefined ? difference(real) : "—"}</b>
        </div>
        <p>
          {real === undefined
            ? "Simula la vendita per scoprire se hai guadagnato potere d’acquisto."
            : real === 0
              ? "Hai mantenuto il potere d’acquisto iniziale."
              : real > 0
                ? "Il tuo potere d’acquisto è aumentato."
                : "Il tuo potere d’acquisto è diminuito."}
        </p>
        {result && (
          <dl>
            <dt>Capitale investito</dt>
            <dd>{money(result.cost)}</dd>
            <dt>Valore di vendita</dt>
            <dd>{money(result.value)}</dd>
            <dt>Imposte e commissioni</dt>
            <dd>{money(result.value - result.proceeds)}</dd>
          </dl>
        )}
        {result && (
          <p>
            Per comprare oggi ciò che potevi acquistare con {money(result.cost)}{" "}
            ti servirebbero <strong>{money(result.adjusted_cost)}</strong>. La
            differenza tra l’incasso e questa cifra è il risultato reale, in
            euro di oggi.
          </p>
        )}
      </div>
    </>
  );
}

export default function Investments({ user }: { user: Account }) {
  const [units, setUnits] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const output = useRef<HTMLElement>(null);

  function clear() {
    setResult(null);
    setError("");
  }

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    clear();
    try {
      const gain = units ? "0" : decimal(data, "gain");
      const position = units
        ? {
            shares: decimal(data, "shares"),
            buy_in: decimal(data, "buy"),
            price: decimal(data, "price"),
          }
        : {
            value_cents: cents(decimal(data, "value")),
            gain_cents:
              cents(gain.replace(/^-/, "")) * (gain.startsWith("-") ? -1 : 1),
          };
      const body = {
        position,
        months: Number(decimal(data, "months")),
        inflation: decimal(data, "inflation"),
        costs_cents: data.get("costs") ? cents(decimal(data, "costs")) : 0,
      };
      setPending(true);
      setResult(
        await api<Result>("/investments/simulate", "POST", body, user.csrf),
      );
      requestAnimationFrame(() =>
        output.current?.scrollIntoView({ block: "nearest" }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Riprova tra poco.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={styles.layout}>
      <form
        className={"card " + styles.form}
        onSubmit={simulate}
        onChange={clear}
        autoComplete="off"
      >
        <h2>
          <Calculator size={21} /> Simula una vendita
        </h2>
        <p>
          Usa i dati di un solo investimento. La simulazione non salva dati e
          non invia ordini.
        </p>
        <fieldset disabled={pending}>
          <div className={styles.tabs}>
            {["Totali in euro", "Quantità e prezzi"].map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={units === Boolean(i)}
                onClick={() => {
                  setUnits(Boolean(i));
                  clear();
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {units ? (
            <div key="units" className={styles.fields}>
              <label className={styles.full}>
                Azioni o quote possedute
                <input
                  name="shares"
                  inputMode="decimal"
                  placeholder="Es. 2,634085"
                  required
                />
              </label>
              <label>
                Acquisto medio (€)
                <input
                  name="buy"
                  inputMode="decimal"
                  placeholder="Es. 100"
                  required
                />
              </label>
              <label>
                Prezzo attuale (€)
                <input
                  name="price"
                  inputMode="decimal"
                  placeholder="Es. 110"
                  required
                />
              </label>
            </div>
          ) : (
            <div key="totals" className={styles.fields}>
              <label>
                Valore attuale (€)
                <input
                  name="value"
                  inputMode="decimal"
                  placeholder="Es. 1100"
                  required
                />
              </label>
              <label>
                Guadagno o perdita (€)
                <input name="gain" placeholder="Es. 100 o -50" required />
              </label>
            </div>
          )}
          <p className={styles.hint}>
            <Info size={16} />
            {units
              ? "Inserisci entrambi i prezzi per una singola azione o quota. Puoi usare il punto o la virgola per i decimali."
              : "Copia il valore totale di oggi e il guadagno dall’acquisto, in euro. Per una perdita usa il segno meno."}
          </p>
          <h3>Potere d’acquisto</h3>
          <div className={styles.fields}>
            <label>
              Mesi dall’acquisto
              <input
                name="months"
                type="number"
                min="1"
                max="1200"
                placeholder="Es. 12"
                required
              />
            </label>
            <label>
              Inflazione annua (%)
              <input name="inflation" placeholder="Es. 2,5" required />
            </label>
          </div>
          <p>
            Applichiamo lo stesso tasso annuo per tutto il periodo. Se hai
            acquistato in più volte, usa una durata media indicativa.
          </p>
          <label>
            Imposte e commissioni di vendita (€) · Facoltativo
            <input name="costs" inputMode="decimal" placeholder="0,00" />
          </label>
          <p>
            Inserisci il totale da sottrarre. Se lasci vuoto, la stima esclude
            questi costi.
          </p>
          {error && (
            <div role="alert" className={styles.error}>
              {error}
            </div>
          )}
          <button type="submit" className="primary">
            {pending ? "Calcolo…" : "Simula vendita"}
            <ArrowRight size={17} />
          </button>
        </fieldset>
      </form>
      <section
        ref={output}
        aria-label="Risultato della simulazione"
        aria-live="polite"
        className={"card " + styles.output}
      >
        <Outcome result={result} />
      </section>
    </div>
  );
}
