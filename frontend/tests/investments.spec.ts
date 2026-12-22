import { expect, test } from "@playwright/test";

test("Calcola le quote e consente di modificare ed eliminare un acquisto", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Nome utente").fill("browser-test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("synthetic-test-password");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Accedi al tuo account");
  await click("Investimenti");

  await page.getByLabel("Capitale investito").fill("1000");
  await page.getByLabel("Data di acquisto").fill("2020-01-01");
  await page.getByLabel("Guadagno lordo").fill("60");
  await page
    .getByLabel("Commissioni di vendita (€)", { exact: true })
    .fill("1");
  await page.getByLabel("Imposte (%)").fill("26");
  await page.getByLabel("Inflazione media annua").fill("5");
  await click("Calcola risultato");
  const result = page.getByRole("region", { name: "Risultato del calcolo" });
  await expect(result).toContainText("Perdita reale");
  await expect(result).toContainText("+43,66");
  await expect(result).toContainText("15,34");

  const register = page.getByRole("region", { name: "Registro acquisti" });
  await register.getByLabel("Importo investito").fill("999999999999,99");
  await register.getByLabel("Prezzo per azione").fill("0,07");
  await expect(register.locator("output")).toContainText(
    "14.285.714.285.714,142857",
  );
  await register.getByLabel("Importo investito").fill("500");
  await register.getByLabel("Prezzo per azione").fill("80,13");
  await register.getByLabel("Commissioni di acquisto").fill("1");
  await expect(register.locator("output")).toContainText("6,239860");
  await click("Salva acquisto");
  const list = register.getByRole("list", { name: "Acquisti salvati" });
  await expect(list).toContainText("6,239860");
  await expect(list).toContainText("1,00 € di commissioni");

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 960 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await page.screenshot({
      path: "test-results/investments-" + width + ".png",
      fullPage: true,
    });
  }
  const edit = list.getByRole("button", { name: /Modifica acquisto/ });
  await edit.press("Enter");
  const editor = page.getByRole("dialog", { name: "Modifica acquisto" });
  await expect(editor.getByLabel("Importo investito")).toHaveValue("500,00");
  await expect(editor.locator("output")).toContainText("6,239860");
  await editor.getByLabel("Prezzo per azione").fill("100");
  await editor.getByRole("button", { name: "Annulla" }).click();
  await expect(list).toContainText("6,239860");

  await edit.click();
  await editor.getByLabel("Data", { exact: true }).fill("2020-06-15");
  await editor.getByLabel("Importo investito").fill("1");
  await editor.getByLabel("Prezzo per azione").fill("128");
  await editor.getByLabel("Commissioni di acquisto").fill("0,50");
  await expect(editor.locator("output")).toContainText("0,007813");
  await page.screenshot({ path: "test-results/investments-edit-390.png" });
  await editor.getByRole("button", { name: "Salva modifiche" }).click();
  await expect(editor).toBeHidden();

  await page.reload();
  await click("Investimenti");
  await expect(list).toContainText("0,007813");
  await expect(list).toContainText("15 giugno 2020");
  await expect(list).toContainText("1,00 € a 128,00 €");
  await expect(list).toContainText("0,50 € di commissioni");

  const remove = list.getByRole("button", { name: /Elimina acquisto/ });
  page.once("dialog", (dialog) => dialog.dismiss());
  await remove.click();
  await expect(list).toContainText("0,007813");
  page.once("dialog", (dialog) => dialog.accept());
  await remove.click();
  await expect(list).toBeHidden();
  await page.reload();
  await click("Investimenti");
  await expect(list).toBeHidden();
});
