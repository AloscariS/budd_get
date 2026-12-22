import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { api, cents, money, today, type Account } from "../../lib/api";
import styles from "./Investments.module.css";

type PurchaseFields = {
  date: string;
  amount_cents: number;
  fee_cents: number;
  unit_price_cents: number;
};

type Purchase = PurchaseFields & { id: number; shares: string };

const dateFormat = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "long",
  timeZone: "UTC",
});
const wholeSharesFormat = new Intl.NumberFormat("it-IT");
const shareScale = 1_000_000n;

function shareLabel(shares: string) {
  const [whole, fraction] = shares.split(".");
  return wholeSharesFormat.format(BigInt(whole)) + "," + fraction;
}

function purchaseAmount(data: FormData, key: string) {
  const value = cents(
    String(data.get(key) ?? "")
      .trim()
      .replace(/^\+/, "") || "0",
  );
  if (!Number.isSafeInteger(value) || value > 10 ** 14) {
    throw new Error("Importo troppo elevato.");
  }
  return value;
}

function previewShares(spent: number, price: number) {
  if (spent <= 0 || price <= 0) return null;
  const unit = BigInt(price);
  const millionths = (BigInt(spent) * shareScale + unit / 2n) / unit;
  return shareLabel(
    String(millionths / shareScale) +
      "." +
      String(millionths % shareScale).padStart(6, "0"),
  );
}

function euroInput(value: number | undefined) {
  return value === undefined
    ? undefined
    : (value / 100).toFixed(2).replace(".", ",");
}

function PurchaseForm({
  purchase,
  pending,
  save,
  cancel,
}: {
  purchase?: Purchase;
  pending: boolean;
  save: (values: PurchaseFields) => Promise<void>;
  cancel?: () => void;
}) {
  const [shares, setShares] = useState(
    purchase ? shareLabel(purchase.shares) : null,
  );
  const [error, setError] = useState("");

  function preview(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    try {
      setShares(
        previewShares(
          purchaseAmount(data, "amount"),
          purchaseAmount(data, "price"),
        ),
      );
    } catch {
      setShares(null);
    }
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    try {
      await save({
        date: String(data.get("date")),
        amount_cents: purchaseAmount(data, "amount"),
        fee_cents: purchaseAmount(data, "fee"),
        unit_price_cents: purchaseAmount(data, "price"),
      });
      if (!purchase) {
        form.reset();
        setShares(null);
      }
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Salvataggio non riuscito.",
      );
    }
  }

  return (
    <form onSubmit={submit} onChange={preview}>
      <fieldset disabled={pending}>
        <div className={styles.purchaseFields}>
          <label>
            Data
            <input
              name="date"
              type="date"
              defaultValue={purchase?.date ?? today()}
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
              defaultValue={euroInput(purchase?.amount_cents)}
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
              defaultValue={euroInput(purchase?.unit_price_cents)}
              placeholder="80,13"
              required
            />
          </label>
          <label>
            Commissioni di acquisto (€)
            <input
              name="fee"
              inputMode="decimal"
              defaultValue={euroInput(purchase?.fee_cents)}
              placeholder="0,00"
            />
          </label>
        </div>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.purchaseFooter}>
          <output className={styles.preview}>
            Azioni o quote <strong>{shares ?? "—"}</strong>
          </output>
          <div className={styles.purchaseActions}>
            {cancel && (
              <button type="button" className="secondary" onClick={cancel}>
                Annulla
              </button>
            )}
            <button
              type="submit"
              className={purchase ? "primary" : "secondary"}
            >
              {pending
                ? "Salvataggio…"
                : purchase
                  ? "Salva modifiche"
                  : "Salva acquisto"}
            </button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}

function PurchaseEditor({
  purchase,
  pending,
  save,
  close,
}: {
  purchase: Purchase;
  pending: boolean;
  save: (values: PurchaseFields) => Promise<void>;
  close: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={"card " + styles.panel + " " + styles.purchaseDialog}
      aria-labelledby="investment-purchase-edit-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) close();
      }}
    >
      <h2 id="investment-purchase-edit-title">Modifica acquisto</h2>
      <PurchaseForm
        purchase={purchase}
        pending={pending}
        save={save}
        cancel={close}
      />
    </dialog>
  );
}

export default function PurchaseRegister({ user }: { user: Account }) {
  const queryClient = useQueryClient();
  const key = ["investment-purchases", user.username];
  const purchases = useQuery({
    queryKey: key,
    queryFn: () => api<Purchase[]>("/investments/purchases"),
  });
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [pending, setPending] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  async function save(values: PurchaseFields) {
    setPending(true);
    try {
      await api<Purchase>(
        editing
          ? "/investments/purchases/" + editing.id
          : "/investments/purchases",
        editing ? "PUT" : "POST",
        values,
        user.csrf,
      );
      await queryClient.invalidateQueries({ queryKey: key });
      setEditing(null);
    } finally {
      setPending(false);
    }
  }

  async function remove(purchase: Purchase) {
    const date = dateFormat.format(new Date(purchase.date));
    if (
      !window.confirm(
        "Eliminare l’acquisto del " +
          date +
          " di " +
          money(purchase.amount_cents) +
          "?",
      )
    )
      return;
    setDeleteError("");
    setPending(true);
    try {
      await api(
        "/investments/purchases/" + purchase.id,
        "DELETE",
        undefined,
        user.csrf,
      );
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Eliminazione non riuscita.",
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
      <PurchaseForm pending={pending} save={save} />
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
      {deleteError && (
        <p className={styles.error} role="alert">
          {deleteError}
        </p>
      )}
      {!!purchases.data?.length && (
        <ul className={styles.purchases} aria-label="Acquisti salvati">
          {purchases.data.map((purchase) => {
            const date = dateFormat.format(new Date(purchase.date));
            return (
              <li key={purchase.id}>
                <button
                  type="button"
                  className={styles.purchaseRow}
                  aria-label={
                    "Modifica acquisto del " +
                    date +
                    " di " +
                    money(purchase.amount_cents)
                  }
                  disabled={pending}
                  onClick={() => setEditing(purchase)}
                >
                  <time dateTime={purchase.date}>{date}</time>
                  <span>
                    <strong>{shareLabel(purchase.shares)}</strong> azioni o
                    quote
                  </span>
                  <span>
                    {money(purchase.amount_cents)} a{" "}
                    {money(purchase.unit_price_cents)} per azione
                  </span>
                  <span>{money(purchase.fee_cents)} di commissioni</span>
                  <Pencil
                    size={15}
                    aria-hidden="true"
                    className={styles.editIcon}
                  />
                </button>
                <button
                  type="button"
                  className={"icon-button " + styles.deletePurchase}
                  title="Elimina acquisto"
                  aria-label={
                    "Elimina acquisto del " +
                    date +
                    " di " +
                    money(purchase.amount_cents)
                  }
                  disabled={pending}
                  onClick={() => void remove(purchase)}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <PurchaseEditor
          purchase={editing}
          pending={pending}
          save={save}
          close={() => setEditing(null)}
        />
      )}
    </section>
  );
}
