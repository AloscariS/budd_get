import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("pagination preserves filters, selection and complete exports", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2025-12-18T12:00:00Z"));
  const origin = "http://localhost:3001";
  const login = await page.request.post("/api/auth/login", {
    headers: { origin },
    data: { username: "pagination-test", password: "synthetic-test-password" },
  });
  const { csrf } = await login.json();
  const headers = { origin, "X-CSRF-Token": csrf };
  const category = await page.request.post("/api/categories", {
    headers,
    data: { name: "Spesa", kind: "expense" },
  });
  const { id } = await category.json();
  const result = await page.request.post("/api/transactions/import", {
    headers,
    data: {
      rows: Array.from({ length: 52 }, (_, i) => ({
        row: i + 2,
        category_id: id,
        kind: "expense",
        date: i === 51 ? "2025-11-30" : "2025-12-01",
        description: "Spesa " + (i + 1),
        amount_cents: 500,
      })),
    },
  });
  expect(result.ok()).toBeTruthy();

  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Movimenti").click();
  const list = page.locator(".movements");
  await expect(list.locator("tbody tr")).toHaveCount(50);
  await expect(list).toContainText("Pagina 1 di 2 · 51 movimenti");
  await expect(button("Spesa 1")).toHaveCount(0);

  await button("Seleziona movimenti").click();
  await page
    .getByRole("checkbox", { name: "Seleziona Spesa 51", exact: true })
    .check();
  await button("Successiva").click();
  await expect(list.locator("tbody tr")).toHaveCount(1);
  await expect(button("Spesa 1")).toBeVisible();
  await expect(button("Elimina selezionati (1)")).toBeEnabled();

  await button("Esporta movimenti").click();
  const pending = page.waitForEvent("download");
  await button("CSV").click();
  const csv = await readFile(await (await pending).path(), "utf8");
  expect(csv).toContain('"Spesa 1"');
  expect(csv).toContain('"Spesa 51"');
  expect(csv).not.toContain('"Spesa 52"');

  await button("Seleziona tutti nel periodo").click();
  await expect(button("Elimina selezionati (51)")).toBeEnabled();

  await button("Anno").click();
  await expect(list).toContainText("Pagina 1 di 2 · 52 movimenti");
  await expect(button("Elimina selezionati (51)")).toHaveCount(0);
  await button("Successiva").click();
  await expect(button("Spesa 52")).toBeVisible();
  await button("Mese").click();
  await button("Successiva").click();
  await expect(button("Spesa 1")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await button("Elimina Spesa 1").click();
  await expect(button("Successiva")).toHaveCount(0);
  await expect(list.locator("tbody tr")).toHaveCount(50);
});
