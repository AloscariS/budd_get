import { expect, test } from "@playwright/test";

test("overview adapts its metrics, charts and layout to the selection", async ({
  page,
}, testInfo) => {
  await page.clock.setFixedTime(new Date("2025-12-18T12:00:00Z"));
  const origin = "http://localhost:3001";
  const login = await page.request.post("/api/auth/login", {
    headers: { origin },
    data: { username: "overview-test", password: "synthetic-test-password" },
  });
  expect(login.ok()).toBeTruthy();
  const { csrf } = await login.json();
  async function create(path: string, data: object) {
    const response = await page.request.post(`/api/${path}`, {
      headers: { origin, "X-CSRF-Token": csrf },
      data,
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).id as number;
  }
  const group_id = await create("groups", {
    kind: "expense",
    name: "Necessità",
  });
  const expense = await create("categories", { group_id, name: "Casa" });
  const income = await create("categories", { kind: "income", name: "Lavoro" });
  await create("transactions", {
    date: "2025-11-02",
    category_id: expense,
    amount_cents: 500,
    description: "Prima domenica",
  });
  await create("categories", { kind: "income", name: "Bonus" });
  for (const [category_id, amount_cents, description] of [
    [expense, 999999999999, "Spesa di dicembre"],
    [income, 500000000000, "Entrata di dicembre"],
  ] as const) {
    await create("transactions", {
      date: "2025-12-18",
      category_id,
      amount_cents,
      description,
    });
  }

  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const metric = (key: string) => page.locator(`[data-metric="${key}"]`);
  const charts = page.locator(".overview-charts");
  const trend = charts.locator(".trend-card");
  const expenses = charts.getByRole("heading", {
    name: "Uscite per categoria",
  });
  const incomes = charts.getByRole("heading", {
    name: "Entrate per categoria",
  });
  const rate = metric("balance").locator(".savings-rate");
  const filters = page.getByRole("region", { name: "Periodo e filtri" });
  const setCategory = (name: string, checked: boolean) =>
    filters.getByRole("checkbox", { name, exact: true }).setChecked(checked);

  await expect(rate).toHaveText("Tasso di risparmio: -100%");
  await expect(expenses).toBeVisible();
  await expect(incomes).toBeVisible();
  const expensePie = page.getByRole("region", { name: "Uscite per categoria" });
  await expect(
    expensePie.getByText("Necessità/Casa", { exact: true }),
  ).toBeVisible();
  await expect(
    expensePie.getByRole("button", { name: "Necessità" }),
  ).toHaveCount(0);
  await expect(metric("monthly_expense")).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("overview-desktop.png"),
    animations: "disabled",
  });

  await filters.getByRole("button", { name: "Categorie" }).click();
  await setCategory("Necessità", true);
  await expect(expenses).toBeVisible();
  await expect(incomes).toHaveCount(0);
  await expect(metric("balance")).toHaveCount(0);
  await expect(metric("income")).toHaveCount(0);
  await expect(
    trend.getByRole("group", { name: "Tipo di grafico" }),
  ).toHaveCount(0);
  await expect(trend.locator(".recharts-legend-item")).toHaveText(["Uscite"]);

  await setCategory("Bonus", true);
  await expect(metric("income").locator("strong")).toHaveText(/^0,00\s*€$/);
  await expect(rate).toHaveText(
    "Tasso di risparmio della selezione: Non disponibile",
  );

  await setCategory("Lavoro", true);
  await setCategory("Bonus", false);
  await setCategory("Necessità", false);
  await page.keyboard.press("Escape");
  await expect(incomes).toBeVisible();
  await expect(expenses).toHaveCount(0);
  await expect(metric("balance")).toHaveCount(0);
  await expect(metric("expense")).toHaveCount(0);
  await expect(metric("daily_expense")).toHaveCount(0);
  await expect(trend.locator(".recharts-legend-item")).toHaveText(["Entrate"]);
  await button("Anno").click();
  await expect(incomes).toBeVisible();
  await expect(metric("monthly_expense")).toHaveCount(0);

  await button("Vedi tutti").click();
  await expect(button("Entrata di dicembre")).toBeVisible();
  await expect(button("Spesa di dicembre")).toHaveCount(0);
  await button("Panoramica").click();
  await expect(incomes).toBeVisible();

  await filters.getByLabel("Tipo di movimento").selectOption("expense");
  await expect(page.getByText("Nessun movimento nel periodo")).toBeVisible();
  await expect(charts).toHaveCount(0);
  await expect(page.locator(".overview-stats")).toHaveCount(0);
  await button("Ripristina filtri").click();

  await button("Tutto").click();
  const plot = trend.getByRole("application");
  const dots = trend.locator(".recharts-line-dot");
  const tooltip = trend.locator(".recharts-tooltip-label");
  await expect(plot).toContainText("2 nov");
  await expect(plot).toContainText("15–18 dic");
  await dots.first().hover({ force: true });
  await expect(tooltip).toContainText("27 ott – 2 nov 2025");
  await expect(tooltip).toContainText("Nel periodo: 2 nov 2025");
  await dots.last().hover({ force: true });
  await expect(tooltip).toContainText("15–21 dic 2025");
  await expect(tooltip).toContainText("Nel periodo: 15–18 dic 2025");

  async function selectRange(end: string) {
    await button("Personalizzato").click();
    await page.getByLabel("Data iniziale").fill("2025-11-01");
    await page.getByLabel("Data finale").fill(end);
    await button("Applica periodo").click();
  }
  await selectRange("2025-12-30");
  await expect(
    trend.getByRole("heading", { name: "Andamento per settimana" }),
  ).toBeVisible();
  await expect(metric("monthly_expense")).toHaveCount(0);
  await selectRange("2025-12-31");
  await expect(metric("monthly_expense")).toBeVisible();

  await page.setViewportSize({ width: 360, height: 800 });
  const overflow = await page
    .locator(".overview-stats, .overview-charts, .stat")
    .evaluateAll(
      (elements) =>
        elements.filter((element) => element.scrollWidth > element.clientWidth)
          .length,
    );
  expect(overflow).toBe(0);
  await page.screenshot({
    path: testInfo.outputPath("overview-mobile.png"),
    fullPage: true,
    animations: "disabled",
  });
});
