import { expect, test } from "@playwright/test";

test("Calcola il risultato reale e conserva un acquisto", async ({ page }) => {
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
  await page.reload();
  await click("Investimenti");
  await expect(list).toContainText("6,239860");
});
