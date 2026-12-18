import { test, expect } from "@playwright/test";

test("account, categories, movements, optional budgets and persistent theme", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-17T12:00:00Z"));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "budd_get" })).toBeVisible();
  await page.screenshot({
    path: "../docs/login-preview.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByLabel("Nome utente").fill("browser-test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("synthetic-test-password");
  await page.getByRole("button", { name: "Accedi al tuo account" }).click();
  await expect(page.getByRole("heading", { name: "Panoramica" })).toBeVisible();
  await page.getByRole("button", { name: "Riduci navigazione" }).click();
  await expect(
    page.getByRole("button", { name: "Espandi navigazione" }),
  ).toHaveAttribute("aria-expanded", "false");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Categorie", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Categorie", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Nuovo movimento", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Nuovo movimento" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Annulla", exact: true }).click();
  await page.getByRole("button", { name: "Espandi navigazione" }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  async function save() {
    await button("Salva").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  async function addGroup(name: string) {
    await button("Nuovo gruppo").click();
    await expect(button("Scegli emoji")).toHaveCount(0);
    await page.getByLabel("Nome del gruppo").fill(name);
    await page.getByLabel("Tipo", { exact: true }).selectOption("expense");
    await save();
  }
  await addGroup("Casa");
  await addGroup("Vuoto");
  await button("Aggiungi categoria a Casa").click();
  await expect(page.getByLabel("Ordine")).toHaveCount(0);
  await expect(page.getByLabel("Gruppo", { exact: true })).not.toHaveValue("");
  await expect(page.getByLabel("Tipo", { exact: true })).toHaveCount(0);
  await page.getByLabel("Nome", { exact: true }).fill("Affitto");
  await button("Scegli emoji").click();
  await button("Emoji Casa").click();
  await save();
  await button("Modifica categoria Casa/🏠 Affitto").click();
  await expect(page.getByLabel("Nome", { exact: true })).toHaveValue("Affitto");
  await expect(button("Scegli emoji")).toContainText("🏠");
  await button("Scegli emoji").click();
  await button("Rimuovi emoji").click();
  await save();
  await page
    .getByRole("searchbox", { name: "Cerca categorie" })
    .fill("Affitto");
  await expect(page.getByText("Affitto", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vuoto" })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Cerca categorie" }).fill("");
  await page.getByRole("button", { name: "Movimenti", exact: true }).click();
  await page.getByRole("button", { name: "Nuovo movimento" }).click();
  await page.getByLabel("Descrizione").fill("Affitto del mese");
  await page.getByLabel("Importo (€)").fill("700,50");
  await page.getByLabel("Movimento ricorrente").check();
  const picker = page.getByRole("combobox", { name: "Categoria", exact: true });
  await picker.fill("Vuoto");
  await expect(page.getByRole("dialog").getByRole("option")).toHaveCount(0);
  await expect(page.getByText("Nessuna categoria trovata.")).toBeVisible();
  await picker.fill("AFFIT");
  await expect(
    page.getByRole("option", { name: "Casa/Affitto" }),
  ).toBeVisible();
  await picker.press("Enter");
  await expect(picker).toHaveValue("Casa/Affitto");
  await page.getByRole("button", { name: "Salva", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Affitto del mese", exact: true }),
  ).toBeVisible();
  const categoriesPage = page
    .getByRole("navigation")
    .getByRole("button", { name: "Categorie" });
  await categoriesPage.click();
  await button("Modifica gruppo Casa").click();
  await page.getByLabel("Tipo", { exact: true }).selectOption("income");
  await button("Salva").click();
  await expect(page.getByRole("dialog")).toContainText(
    "Non puoi cambiare il tipo",
  );
  await page.getByLabel("Tipo", { exact: true }).selectOption("expense");
  await page.getByLabel("Colore personalizzato").check();
  await page.getByLabel("Colore del gruppo").fill("#8a44aa");
  await save();
  await button("Modifica gruppo Vuoto").click();
  await page.getByLabel("Nome del gruppo").fill("Viaggi");
  await save();
  await button("Modifica categoria Casa/Affitto").click();
  await page
    .getByLabel("Gruppo", { exact: true })
    .selectOption({ label: "Viaggi · Uscita" });
  await save();
  await button("Movimenti").click();
  await expect(page.getByText("Viaggi/Affitto", { exact: true })).toBeVisible();
  await categoriesPage.click();
  await button("Modifica categoria Viaggi/Affitto").click();
  await page
    .getByLabel("Gruppo", { exact: true })
    .selectOption({ label: "Casa · Uscita" });
  await save();
  await button("Aggiungi categoria a Viaggi").click();
  await page.getByLabel("Nome", { exact: true }).fill("Affitto");
  await save();
  await button("Movimenti").click();
  const tag = page.getByText("Casa/Affitto", { exact: true });
  await expect(tag).toHaveCSS("border-left-color", "rgb(138, 68, 170)");
  await button("Affitto del mese").click();
  await expect(picker).toHaveValue("Casa/Affitto");
  await picker.fill("Affitto");
  await expect(
    page.getByRole("option", { name: "Casa/Affitto" }),
  ).toBeVisible();
  await expect(
    page.getByRole("option", { name: "Viaggi/Affitto" }),
  ).toBeVisible();
  await button("Annulla").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Budget", exact: true }).click();
  await expect(page.getByText("Nessun budget impostato")).toBeVisible();
  await page.getByRole("button", { name: "Imposta budget" }).click();
  await page
    .getByLabel("Gruppo o categoria", { exact: true })
    .selectOption({ label: "Gruppo · Casa" });
  await page.getByLabel("Budget (€)").fill("1000");
  await page.getByRole("button", { name: "Salva", exact: true }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await expect(page.getByText(/Disponibile:/)).toContainText("299,50");
  await page.getByRole("button", { name: "Panoramica", exact: true }).click();
  const filters = page.getByRole("region", { name: "Periodo e filtri" });
  const categoryFilter = filters.getByRole("button", { name: "Categorie" });
  const comparison = page.getByRole("region", { name: "Confronto temporale" });
  const compare = comparison.getByRole("checkbox");
  const previousMonth = comparison.getByText("01/11/2026 – 30/11/2026");
  await expect(filters.getByText("01/12/2026 – 31/12/2026")).toBeVisible();
  await expect(compare).not.toBeChecked();
  await expect(previousMonth).toHaveCount(0);
  await compare.check();
  await expect(previousMonth).toBeVisible();
  await button("Movimenti").click();
  await button("Panoramica").click();
  await expect(compare).toBeChecked();
  await expect(previousMonth).toBeVisible();
  await page.reload();
  await expect(compare).toBeChecked();
  await expect(previousMonth).toBeVisible();
  await button("Ripristina filtri").click();
  await expect(compare).toBeChecked();
  await compare.uncheck();
  await button("Budget").click();
  await button("Panoramica").click();
  await expect(compare).not.toBeChecked();
  await expect(previousMonth).toHaveCount(0);
  await categoryFilter.click();
  await expect(categoryFilter).toHaveAttribute("aria-expanded", "true");
  await filters.getByRole("checkbox", { name: "Viaggi/Affitto" }).check();
  await expect(page.getByText("Nessun movimento nel periodo")).toBeVisible();
  await filters.getByRole("checkbox", { name: "Viaggi/Affitto" }).uncheck();
  await filters.getByRole("checkbox", { name: "Casa", exact: true }).check();
  await expect(
    filters.getByRole("checkbox", { name: "Casa/Affitto" }),
  ).toBeChecked();
  await expect(button("Affitto del mese")).toBeVisible();
  await filters.getByRole("checkbox", { name: "Casa", exact: true }).uncheck();
  await page.keyboard.press("Escape");
  await expect(categoryFilter).toHaveAttribute("aria-expanded", "false");
  await categoryFilter.click();
  await page.getByRole("heading", { name: "Panoramica" }).click();
  await expect(categoryFilter).toHaveAttribute("aria-expanded", "false");
  const bars = page.getByRole("button", { name: "Barre di entrate e uscite" });
  await bars.click();
  await expect(bars).toHaveAttribute("aria-pressed", "false");
  await bars.click();
  await expect(
    page.getByRole("button", { name: "Mese", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("heading", { name: "Andamento per giorno" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Affitto del mese", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Ricorrenza" })
    .selectOption("false");
  await expect(page.getByText("Nessun movimento nel periodo")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Affitto del mese", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Ripristina filtri" }).click();
  await page.getByRole("button", { name: "Anno", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Andamento per mese" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Periodo precedente" }).click();
  await expect(page.getByText("Nessun movimento nel periodo")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Affitto del mese", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Tutto", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Affitto del mese", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Periodo precedente" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Personalizzato", exact: true })
    .click();
  await page.getByLabel("Data iniziale", { exact: true }).fill("2026-03-10");
  await page.getByLabel("Data finale", { exact: true }).fill("2026-03-09");
  await page.getByRole("button", { name: "Applica periodo" }).click();
  await expect(page.getByText(/^Scegli un intervallo valido/)).toBeVisible();
  await page.getByRole("combobox", { name: "Modalità" }).selectOption("month");
  await page.getByLabel("Mese e anno", { exact: true }).fill("2024-02");
  await page.getByRole("button", { name: "Applica periodo" }).click();
  await expect(
    filters.getByText("01/02/2024 – 29/02/2024", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Periodo successivo" }).click();
  await expect(
    filters.getByText("01/03/2024 – 31/03/2024", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Ripristina filtri" }).click();
  await page.getByRole("button", { name: "Impostazioni", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Nuovo movimento", exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Tema", { exact: true }).selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Panoramica", exact: true }).click();
  await page.screenshot({
    path: "../docs/dark-preview.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Impostazioni", exact: true }).click();
  await page.getByLabel("Tema", { exact: true }).selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Panoramica", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Riduci navigazione" }).click();
  await expect(page.getByRole("navigation")).not.toBeVisible();
  await page.getByRole("button", { name: "Espandi navigazione" }).click();
  await expect(page.getByRole("navigation")).toBeVisible();
  // Check visible layout bounds; clipped table content may have a larger scrollWidth.
  expect(
    await page.evaluate(() => document.body.getBoundingClientRect().width),
  ).toBe(390);
  await expect(
    page.getByRole("button", { name: "Nuovo movimento" }),
  ).toBeVisible();
  await page.screenshot({
    path: "../docs/mobile-preview.png",
    animations: "disabled",
    fullPage: false,
  });
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((e) => {
        if (e.getBoundingClientRect().right <= window.innerWidth + 1)
          return false;
        let parent = e.parentElement;
        while (parent && parent !== document.body) {
          if (
            ["auto", "hidden", "scroll", "clip"].includes(
              getComputedStyle(parent).overflowX,
            )
          )
            return false;
          parent = parent.parentElement;
        }
        return true;
      })
      .map((e) => ({
        tag: e.tagName,
        class: String(e.className),
        width: e.getBoundingClientRect().width,
        position: getComputedStyle(e).position,
      }))
      .slice(0, 20),
  );
  expect(overflow).toEqual([]);
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Movimenti", exact: true }).click();
  const movementRow = page.getByRole("button", {
    name: "Affitto del mese",
    exact: true,
  });
  await expect(movementRow).toBeVisible();
  await page
    .getByRole("combobox", { name: "Tipo di movimento" })
    .selectOption("income");
  await expect(page.getByText("Nessun movimento nel periodo")).toBeVisible();
  await page.getByRole("button", { name: "Ripristina filtri" }).click();
  await expect(movementRow).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Seleziona tutti nel periodo" }),
  ).not.toBeVisible();
  await page.getByRole("button", { name: "Seleziona movimenti" }).click();
  await page
    .getByRole("button", { name: "Seleziona tutti nel periodo" })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Seleziona Affitto del mese" }),
  ).toBeChecked();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Elimina selezionati (1)" }).click();
  await expect(
    page.getByRole("button", { name: "Affitto del mese", exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("button", { name: "Seleziona movimenti" }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Categorie", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Elimina categoria Casa/Affitto" })
    .click();
  await page.getByRole("button", { name: "Conferma eliminazione" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Unknown", { exact: true })).toHaveCount(0);
  await page
    .getByRole("button", { name: "Nuovo movimento", exact: true })
    .click();
  const categoryPicker = page.getByRole("combobox", {
    name: "Categoria",
    exact: true,
  });
  await categoryPicker.fill("Unknown");
  await expect(page.getByText("Nessuna categoria trovata.")).toBeVisible();
  await page.getByRole("button", { name: "Annulla", exact: true }).click();
  await page.getByRole("button", { name: "Esci", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Accedi al tuo account" }),
  ).toBeVisible();
});
