import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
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
    const exportButton = button("Esporta movimenti");
    await expect(exportButton).toBeEnabled();
    await exportButton.hover();
    await expect(exportButton).toHaveCSS("cursor", "pointer");
    await exportButton.click();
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
  const clickBackdrop = () =>
    page.locator(".modal-backdrop").click({ position: { x: 4, y: 4 } });
  const discard = page.getByRole("dialog", { name: "Modifiche non salvate" });

  await button("Nuova categoria").click();
  const emoji = button("Scegli emoji");
  await emoji.click();
  await page.keyboard.press("Escape");
  await expect(emoji).toHaveAttribute("aria-expanded", "false");
  await emoji.click();
  await clickBackdrop();
  await expect(emoji).toHaveAttribute("aria-expanded", "false");
  await clickBackdrop();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await button("Nuova categoria").click();
  await emoji.click();
  await page.getByLabel("Emoji personalizzata").fill("🏠");
  await clickBackdrop();
  await expect(emoji).toHaveAttribute("aria-expanded", "false");
  await expect(discard).not.toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Nuova categoria" }),
  ).toBeVisible();

  await emoji.click();
  // Collapsing the picker under the pointer must not turn this into a backdrop click.
  const picker = page.getByRole("group", { name: "Emoji della categoria" });
  const box = await picker.boundingBox();
  expect(box).not.toBeNull();
  const dialogBox = await page
    .getByRole("dialog", { name: "Nuova categoria" })
    .boundingBox();
  expect(dialogBox).not.toBeNull();
  await page.mouse.click(
    dialogBox!.x + dialogBox!.width - 10,
    box!.y + box!.height - 10,
  );
  await expect(emoji).toHaveAttribute("aria-expanded", "false");
  await expect(discard).not.toBeVisible();
  await clickBackdrop();
  await expect(discard).toBeVisible();
  await button("Continua a modificare").click();
  await expect(emoji).toContainText("🏠");
  await emoji.click();
  await button("Rimuovi emoji").click();
  await clickBackdrop();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await button("Nuovo gruppo").click();
  await page.getByLabel("Colore personalizzato").check();
  await clickBackdrop();
  await expect(discard).toBeVisible();
  await button("Esci senza salvare").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await button("Modifica gruppo Casa").click();
  await page.getByLabel("Nome del gruppo").fill("Casa provvisoria");
  await clickBackdrop();
  await button("Continua a modificare").click();
  await expect(page.getByLabel("Nome del gruppo")).toHaveValue(
    "Casa provvisoria",
  );
  await page.keyboard.press("Escape");
  await expect(discard).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(discard).not.toBeVisible();
  await page.getByLabel("Nome del gruppo").fill("Casa");
  await clickBackdrop();
  await expect(page.getByRole("dialog")).toHaveCount(0);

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
  await button("Conferma eliminazione").click();
  await expect(button("Modifica categoria Viaggi/Carburante")).toBeVisible();
  await button("Elimina gruppo Viaggi").click();
  await dialog.getByLabel("Categorie del gruppo").selectOption("delete");
  await dialog.getByLabel("Movimenti associati").selectOption("unknown");
  await button("Conferma eliminazione").click();
  await expect(dialog).not.toBeVisible();
  await button("Modifica categoria Sport").click();
  await page.getByLabel("Tipo", { exact: true }).selectOption("income");
  await clickBackdrop();
  await expect(discard).toBeVisible();
  await button("Esci senza salvare").click();
  await expect(standalone).toContainText("Uscita");

  await button("Elimina gruppo Casa").click();
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
  await dialog.getByLabel("Categorie del gruppo").selectOption("delete");
  await dialog.getByLabel("Movimenti associati").selectOption("delete");
  await expect(dialog).toContainText("verranno eliminati definitivamente");
  await dialog.getByLabel("Categorie del gruppo").selectOption("ungroup");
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
  await page.keyboard.press("Escape");
  const add = button("Nuovo movimento");
  await add.hover();
  await expect(button("Inserisci a mano")).toBeVisible();
  await page.mouse.move(10, 10);
  await expect(button("Inserisci a mano")).toHaveCount(0);
  await add.hover();
  await button("Importa da Excel").click();
  await expect(dialog).toContainText("Reimportarlo crea movimenti duplicati.");
  await dialog.getByText("Regole di compilazione", { exact: true }).click();
  await expect(
    dialog.getByText(/Obbligatoria. Usa il formato GG\/MM\/AAAA/),
  ).toBeVisible();
  await dialog.getByText("Regole di compilazione", { exact: true }).click();
  const pending = page.waitForEvent("download");
  await button("Scarica il modello Excel").click();
  const template = await pending;
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(await template.path());
  const sheet = book.getWorksheet("Movimenti")!;
  expect(book.definedNames.getRanges("ElencoCategorie").ranges).toHaveLength(1);
  expect(book.getWorksheet("Guida")!.getColumn(2).values).toContain(
    "Importa ogni file una sola volta. Reimportarlo crea movimenti duplicati.",
  );
  sheet.getRow(2).values = ["", -3.1, "31/02/2025", "Sport", "Sì"];
  sheet.getRow(1003).values = ["Piscina", -4.25];
  sheet.getRow(1004).values = [
    "Palestra",
    -7,
    "2025-12-10",
    "Categoria inesistente",
  ];
  async function upload(workbook = book) {
    await page.locator('input[type="file"]').setInputFiles({
      name: "test.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(await workbook.xlsx.writeBuffer()),
    });
  }
  await upload();
  await expect(dialog).toContainText("Riga 2 · Nome");
  await expect(dialog).toContainText("Riga 2 · Data");
  await expect(dialog).toContainText("Riga 1003 · Data");
  await expect(dialog).toContainText("Riga 1004 · Data");
  await expect(dialog).toContainText("Riga 1004 · Categoria");
  await expect(button("Importa movimenti")).toBeDisabled();

  const bulkBook = new ExcelJS.Workbook();
  const bulk = bulkBook.addWorksheet("Movimenti");
  bulk.getRow(1).values = sheet.getRow(1).values;
  for (let i = 0; i < 1000; i++)
    bulk.getRow(i + 10).values = ["Nuoto", -4.25, "10/12/2025", "Sport"];
  await upload(bulkBook);
  await expect(dialog).toContainText("1000 movimenti");
  await expect(button("Importa movimenti")).toBeEnabled();
  bulk.addRow(["Nuoto extra", -4.25, "10/12/2025", "Sport"]);
  await upload(bulkBook);
  await expect(dialog).toContainText(
    "Il file contiene più di 1.000 movimenti.",
  );
  await expect(button("Importa movimenti")).toBeDisabled();
  sheet.getRow(2).values = [
    "Yoga",
    -3.1,
    new Date("2025-12-10"),
    "Senza gruppo/Sport",
    "Sì",
  ];
  sheet.getCell("C1003").value = "10/12/2025";
  sheet.getRow(1004).values = [];
  await upload();
  await expect(dialog).toContainText("Piscina");
  await expect(button("Importa movimenti")).toBeDisabled();
  await dialog.getByRole("combobox").selectOption({ label: "Sport" });
  await button("Importa movimenti").click();
  await expect(dialog).toContainText("2 movimenti importati");
  await button("Fine").click();
  await expect(
    page.getByRole("row").filter({ hasText: "Piscina" }),
  ).toContainText("Sport");
  await expect(button("Yoga")).toBeVisible();
});
