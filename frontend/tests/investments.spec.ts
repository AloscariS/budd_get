import { test, expect } from "@playwright/test";
test("Simulazione con totali e quote frazionarie", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Nome utente").fill("browser-test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("synthetic-test-password");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Accedi al tuo account");
  await click("Investimenti");
  await page.getByLabel("Valore attuale").fill("1100");
  await page.getByLabel("Guadagno o perdita").fill("100");
  await page.getByLabel("Mesi dall’acquisto").fill("24");
  await page.getByLabel("Inflazione annua").fill("5");
  await click("Simula vendita");
  const output = page.getByRole("region", {
    name: "Risultato della simulazione",
  });
  await expect(output).toContainText("-2,50");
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
  await click("Quantità e prezzi");
  await expect(output).not.toContainText("-2,50");
  await page.getByLabel("Azioni o quote").fill("2.634085");
  await page.getByLabel("Acquisto medio").fill("100");
  await page.getByLabel("Prezzo attuale").fill("90");
  await click("Simula vendita");
  await expect(output).toContainText("-26,34");
});
