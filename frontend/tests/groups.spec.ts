import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("standalone categories, filtered downloads and confirmed group removal", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2025-12-18T12:00:00Z"));
  const headers = { origin: "http://localhost:3001" };
  const login = await page.request.post("/api/auth/login", {
    headers,
    data: { username: "export-test", password: "synthetic-test-password" },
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
  const group_id = await create("groups", { name: "Casa", kind: "expense" });
  await create("groups", { name: "Viaggi", kind: "expense" });
  const transfer = await create("groups", { name: "Auto", kind: "expense" });
  const fuel = await create("categories", {
    name: "Carburante",
    group_id: transfer,
  });
  await create("transactions", {
    date: "2025-12-10",
    category_id: fuel,
    description: "Benzina",
    amount_cents: 2200,
  });
  const category_id = await create("categories", { name: "Luce", group_id });
  for (let i = 1; i <= 6; i++)
    await create("categories", { name: "Spesa " + i, group_id });
  await create("transactions", {
    date: "2025-11-30",
    category_id,
    description: "Novembre",
    amount_cents: 120,
  });
  await create("transactions", {
    date: "2025-12-01",
    category_id,
    description: '=1+1;"<script>"',
    amount_cents: 1203,
  });
  const income = await create("categories", { name: "Premio", kind: "income" });
  await create("transactions", {
    date: "2025-12-31",
    category_id: income,
    description: "Bonus",
    amount_cents: 5,
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const categories = page
    .getByRole("navigation")
    .getByRole("button", { name: "Categorie" });
  await expect(page.locator(".overview-distribution ol")).toHaveCount(2);
  await expect(page.locator(".overview-distribution ol").last()).toContainText(
    "Premio",
  );
  await button("Movimenti").click();
  async function download(format: string) {
    await button("Esporta movimenti").click();
    const pending = page.waitForEvent("download");
    await button(format).click();
    const file = await pending;
    expect(file.suggestedFilename()).toBe(
      "movimenti_2025-12-01_2025-12-31." + format.toLowerCase(),
    );
    return readFile(await file.path(), "utf8");
  }
  const csv = await download("CSV");
  expect(csv).toContain(
    `"'=1+1;""<script>""";"-12,03";"Casa";"Luce";"2025-12-01"`,
  );
  expect(csv).toContain('"Bonus";"0,05";"";"Premio";"2025-12-31"');
  expect(csv).not.toContain("Novembre");
  const html = await download("HTML");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toMatch(/<script>|Novembre/);
  await page
    .getByRole("region", { name: "Periodo e filtri" })
    .getByRole("button", { name: "Categorie" })
    .click();
  await page.getByRole("checkbox", { name: "Premio" }).check();
  await page.keyboard.press("Escape");
  await expect(button("Bonus")).toBeVisible();
  expect(await download("CSV")).not.toContain("Luce");

  await categories.click();
  const panels = page.locator(".category-panel");
  await expect(panels).toHaveCount(3);
  const sizes = await panels.evaluateAll((nodes) =>
    nodes.map((el) => [el.clientWidth, el.clientHeight]),
  );
  expect(sizes[0]).toEqual(sizes[1]);
  const list = panels.first().locator(".category-list");
  await expect(list).toHaveCSS("overflow-y", "auto");
  expect(
    await list.evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBeTruthy();
  await button("Nuova categoria").click();
  await page.getByLabel("Nome", { exact: true }).fill("Sport");
  await page.getByLabel("Tipo", { exact: true }).selectOption("expense");
  await button("Salva").click();
  const standalone = page.locator(".standalone-panel");
  await expect(standalone).toContainText("Sport");
  const dialog = page.getByRole("dialog");
  await button("Elimina gruppo Auto").click();
  await dialog.getByLabel("Categorie del gruppo").selectOption("transfer");
  await dialog
    .getByLabel("Destinazione per “Carburante”")
    .selectOption({ label: "Viaggi" });
  await dialog.getByRole("checkbox").check();
  await button("Conferma eliminazione").click();
  await expect(button("Modifica categoria Viaggi/Carburante")).toBeVisible();
  await button("Elimina gruppo Viaggi").click();
  await dialog.getByLabel("Categorie del gruppo").selectOption("delete");
  await dialog.getByLabel("Movimenti associati").selectOption("unknown");
  await dialog.getByRole("checkbox").check();
  await button("Conferma eliminazione").click();
  await expect(dialog).not.toBeVisible();
  await button("Elimina gruppo Casa").click();
  await button("Conferma eliminazione").click();
  await expect(dialog).toBeVisible();
  const check = dialog.getByRole("checkbox");
  await check.check();
  await dialog.getByLabel("Categorie del gruppo").selectOption("delete");
  await expect(check).not.toBeChecked();
  await dialog.getByLabel("Movimenti associati").selectOption("delete");
  await expect(dialog).toContainText("dei movimenti associati");
  await dialog.getByLabel("Categorie del gruppo").selectOption("ungroup");
  await check.check();
  await button("Conferma eliminazione").click();
  await expect(standalone).toContainText("Luce");
  await button("Movimenti").click();
  await button("Tutto").click();
  await page
    .getByRole("region", { name: "Periodo e filtri" })
    .getByRole("button", { name: /Categorie/ })
    .click();
  await page.getByRole("checkbox", { name: "Premio" }).uncheck();
  await expect(button("Novembre")).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Benzina" }),
  ).toContainText("Senza categoria");
});
