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
  const groups = [
    {
      kind: "income",
      name: "Lavoro",
      entries: [
        { name: "Stipendio", date: "2025-12-01", amount_cents: 185000 },
        { name: "Bonus", date: "2025-12-31", amount_cents: 42500 },
      ],
    },
    {
      kind: "expense",
      name: "Casa",
      entries: [
        { name: "Affitto", date: "2025-12-20", amount_cents: 70000 },
        { name: "Bollette", date: "2025-12-28", amount_cents: 13000 },
      ],
    },
  ];
  for (const { kind, name, entries } of groups) {
    const group_id = await create("groups", {
      kind,
      name,
      color: kind === "income" ? "#117461" : "#515cb0",
    });
    for (const { name, date, amount_cents } of entries) {
      const category_id = await create("categories", { name, group_id });
      await create("transactions", {
        date,
        category_id,
        amount_cents,
        description: name + " dicembre",
      });
    }
  }
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const filters = page.getByRole("region", { name: "Periodo e filtri" });
  await expect(filters).toContainText("01/12/2025 – 31/12/2025");
  for (const { title, group, child } of [
    { title: "Uscite per categoria", group: "Casa", child: "Affitto" },
    { title: "Entrate per categoria", group: "Lavoro", child: "Stipendio" },
  ]) {
    const chart = page.getByRole("region", { name: title });
    const all = chart.getByRole("heading", { name: "Tutte le categorie" });
    const detail = chart.getByRole("heading", {
      name: `Categorie di ${group}`,
    });
    const open = chart.getByRole("button", { name: group });
    const ring = chart.locator("circle.pie-full-ring");
    await expect(ring).toHaveCSS("cursor", "pointer");
    await ring.click({ position: { x: 70, y: 4 } });
    await expect(detail).toBeFocused();
    await expect(chart.locator("ol > li")).toHaveCount(2);
    await expect(chart).toContainText(child);
    await expect(chart.locator("path.recharts-sector").first()).toHaveCSS(
      "cursor",
      "default",
    );
    await expect(chart.getByRole("button", { name: child })).toHaveCount(0);
    await page.keyboard.press("Tab");
    await expect(
      chart.getByRole("button", { name: "Tutte le categorie" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(all).toBeFocused();
    await expect(chart.locator("ol > li")).toHaveCount(1);
    await expect(ring).toBeVisible();
    await expect(open).toBeVisible();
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
  await page.screenshot({
    path: "../docs/categories-preview.png",
    fullPage: true,
    animations: "disabled",
  });
  await button("Riordina categorie").click();
  const rows = page
    .locator(".sort-row")
    .filter({ hasText: /Affitto|Bollette/ });
  await rows.first().dragTo(rows.last());
  await expect(rows.first()).toContainText("Bollette");
  await button("Budget").click();
  await button("Imposta budget").click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Gruppo o categoria")
    .selectOption({ label: "Gruppo · Casa" });
  await dialog.getByLabel("Nome del budget").fill("Fine anno");
  await dialog.getByLabel("Periodo").selectOption("custom");
  await dialog.getByLabel("Dal", { exact: true }).fill("2025-12-17");
  await dialog.getByLabel("Al", { exact: true }).fill("2026-01-03");
  await dialog.getByLabel("Budget (€)").fill("835");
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
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(amount).toBeVisible();
  expect(
    await page
      .locator(".table-wrap")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBe(0);
  await page.screenshot({
    path: "test-results/mobile-movements.png",
    fullPage: true,
  });
  await button("Panoramica").click();
  await expect(page.locator(".pie-total")).toHaveCount(2);
  await button("Casa").click();
  await expect(
    page.getByRole("heading", { name: "Categorie di Casa" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/mobile-charts.png",
    fullPage: true,
    animations: "disabled",
  });
  await button("Tutte le categorie").click();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await button("Mese").click();
  await expect(
    page.getByRole("heading", { name: "Andamento per giorno" }),
  ).toBeVisible();
  await button("Casa").click();
  await button("Lavoro").click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(0, 0);
  await page.screenshot({
    path: "../docs/preview.png",
    fullPage: true,
    animations: "disabled",
  });
});
