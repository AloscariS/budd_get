import { test, expect } from "@playwright/test";

test("calendar periods, charts, category order and budget alerts", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2025-12-18T12:00:00Z"));
  const headers = { origin: "http://localhost:3001" };
  const login = await page.request.post("/api/auth/login", {
    headers,
    data: { username: "period-test", password: "synthetic-test-password" },
  });
  const { csrf } = await login.json();
  async function create(path: string, data: object) {
    const response = await page.request.post("/api/" + path, {
      headers: { ...headers, "X-CSRF-Token": csrf },
      data,
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id as number;
  }
  for (const kind of ["income", "expense"]) {
    const parent_id = await create("categories", {
      kind,
      name: kind === "income" ? "Lavoro" : "Casa",
    });
    for (const name of kind === "income"
      ? ["Stipendio", "Bonus"]
      : ["Affitto", "Bollette"]) {
      const category_id = await create("categories", { kind, name, parent_id });
      await create("transactions", {
        date: "2025-12-31",
        category_id,
        amount_cents: 10000,
        description: name + " dicembre",
      });
    }
  }
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const filters = page.getByRole("region", { name: "Periodo e filtri" });
  await expect(filters).toContainText("01/12/2025 – 31/12/2025");
  for (const [index, child] of ["Affitto", "Stipendio"].entries()) {
    const chart = page.locator(".overview-distribution").nth(index);
    const wedge = chart.locator("path.recharts-sector").first();
    await expect(wedge).toHaveCSS("cursor", "pointer");
    await wedge.click({ position: { x: 82, y: 16 } });
    await expect(chart.locator("ol > li")).toHaveCount(2);
    await expect(chart).toContainText(child);
    await wedge.click({ position: { x: 82, y: 16 } });
    await expect(chart.locator("ol > li")).toHaveCount(1);
  }
  await button("Anno").click();
  await expect(filters).toContainText("01/01/2025 – 31/12/2025");
  await button("Movimenti").click();
  await expect(filters).toContainText("01/12/2025 – 31/12/2025");
  await button("Tutto").click();
  await button("Panoramica").click();
  await expect(button("Anno")).toHaveAttribute("aria-pressed", "true");
  await button("Vedi tutti").click();
  await expect(filters).toContainText("01/01/2025 – 31/12/2025");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Categorie" })
    .click();
  await button("Riordina sottocategorie").click();
  const rows = page
    .locator(".sort-row")
    .filter({ hasText: /Affitto|Bollette/ });
  await rows.first().dragTo(rows.last());
  await expect(rows.first()).toContainText("Bollette");
  await button("Budget").click();
  await button("Imposta budget").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Categoria").selectOption({ label: "Uscite · Casa" });
  await dialog.getByLabel("Nome del budget").fill("Fine anno");
  await dialog.getByLabel("Periodo").selectOption("custom");
  await dialog.getByLabel("Dal", { exact: true }).fill("2025-12-17");
  await dialog.getByLabel("Al", { exact: true }).fill("2026-01-03");
  await dialog.getByLabel("Budget (€)").fill("205");
  await button("Salva").click();
  await expect(dialog).toHaveCount(0);
  await button("Movimenti").click();
  await expect(button("Tutto")).toHaveAttribute("aria-pressed", "true");
  await button("Nuovo movimento").click();
  await dialog.getByLabel("Descrizione").fill("Luce");
  await dialog.getByLabel("Importo (€)").fill("10");
  const picker = dialog.getByRole("combobox", { name: "Categoria" });
  await picker.fill("Bollette");
  await picker.press("Enter");
  await button("Salva").click();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toContainText("Fine anno");
  await expect(alert).toContainText("superato di 5,00");
  await expect(alert).toContainText("17/12/2025 – 03/01/2026");
  await button("Chiudi avviso").click();
  const row = page.getByRole("row").filter({ hasText: "Luce" });
  const amount = row.locator(".amount");
  expect(await amount.evaluate((el) => getComputedStyle(el).color)).not.toEqual(
    await page
      .locator(".positive")
      .first()
      .evaluate((el) => getComputedStyle(el).color),
  );
  await amount.click();
  await expect(dialog).toContainText("Modifica movimento");
  await button("Annulla").click();
  await button("Seleziona movimenti").click();
  await amount.click();
  await expect(row.getByRole("checkbox")).toBeChecked();
  await row.getByRole("checkbox").click();
  await expect(row.getByRole("checkbox")).not.toBeChecked();
});
