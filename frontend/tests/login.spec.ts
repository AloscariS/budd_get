import { expect, test } from "@playwright/test";

test("Distingue un guasto del servizio dalle credenziali errate", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Nome utente").fill("browser-test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("wrong-test-password");
  const submit = page.getByRole("button", { name: "Accedi al tuo account" });
  await page.route(
    "**/api/auth/login",
    (route) => route.fulfill({ status: 500, body: "Internal Server Error" }),
    { times: 1 },
  );
  await submit.click();
  await expect(
    page.getByText(/Il servizio di accesso non è disponibile/),
  ).toBeVisible();
  await submit.click();
  await expect(page.getByText("Nome utente o password errati")).toBeVisible();
});
