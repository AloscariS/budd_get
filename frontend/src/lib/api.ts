export type Group = {
  id: number;
  name: string;
  kind: "income" | "expense";
  color: string | null;
  position: number;
  system: boolean;
};
export type CategoryRecord = {
  id: number;
  group_id: number | null;
  kind: Group["kind"] | null;
  name: string;
  position: number;
};
export type Category = CategoryRecord & { group?: Group; kind: Group["kind"] };
export type DeletionPreview = {
  name: string;
  kind: Group["kind"];
  members: Pick<Category, "id" | "name">[];
  categories: number;
  transactions: number;
  budgets: number;
  category_budgets: number;
  revision: string;
};
export type Movement = {
  id: number;
  description: string;
  category_id: number;
  amount_cents: number;
  date: string;
  recurring: boolean;
};
export type MovementPage = {
  items: Movement[];
  total: number;
  page: number;
  size: number;
};
export type Account = {
  example_year?: number | null;
  username: string;
  theme: "light" | "dark" | "system";
  csrf: string;
};
export type Report = {
  income: number;
  expense: number;
  balance: number;
  groups: {
    id: number;
    name: string;
    kind: string;
    color: string | null;
    amount: number;
  }[];
  months: { month: string; income: number; expense: number }[];
  budgets: Budget[];
};
export type Budget = {
  id: number;
  category_id: number | null;
  group_id: number | null;
  name: string | null;
  start: string;
  end: string;
  month: string | null;
  budget_cents: number;
  actual_cents: number;
  difference_cents: number;
};
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  csrf?: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(csrf ? { "X-CSRF-Token": csrf } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status >= 500) {
    throw new Error(
      path === "/auth/login"
        ? "Il servizio di accesso non è disponibile. Riprova tra poco."
        : "Il server non ha completato la richiesta. Riprova tra poco.",
    );
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      typeof data.detail === "string"
        ? data.detail
        : "Controlla i dati inseriti e riprova.",
    );
  }
  return response.json();
}
export const money = (cents: number) =>
  new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
export function cents(value: FormDataEntryValue | null): number {
  const text = String(value).replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text))
    throw new Error("Inserisci un importo con al massimo due decimali.");
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  return {
    start: `${month}-01`,
    end: `${month}-${new Date(y, m, 0).getDate()}`,
  };
}
