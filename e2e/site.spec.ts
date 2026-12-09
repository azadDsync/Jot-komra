import { expect, test } from "@playwright/test";

test("public landing page links into the workspace", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle("Jot Komra — Visual Learning Workspace");
  await expect(
    page.getByRole("heading", {
      name: "Make learning visual, organized, and yours.",
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Open Jot Komra" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(
    page.getByRole("button", { name: "Collapse sidebar" }),
  ).toBeVisible({ timeout: 30_000 });
});

test("a selected favorite is highlighted in only its clicked sidebar section", async ({
  page,
}) => {
  await page.goto("/app");
  const itemName = "Welcome to Jot Komra";
  const favoriteRow = page.getByText(itemName, { exact: true }).first().locator("..");
  const organizeRow = page
    .locator('[role="treeitem"][data-item-type="text"]')
    .filter({ hasText: itemName });

  await expect(organizeRow).toHaveAttribute("aria-selected", "true");

  await favoriteRow.click();
  await expect(favoriteRow).toHaveClass(/komra-nav-active/);
  await expect(organizeRow).toHaveAttribute("aria-selected", "false");

  await organizeRow.click();
  await expect(organizeRow).toHaveAttribute("aria-selected", "true");
  await expect(favoriteRow).not.toHaveClass(/komra-nav-active/);
});

test("legacy item links still open the workspace", async ({ page }) => {
  await page.goto("/?id=legacy-item");
  await expect(page).toHaveURL(/\/app\?id=legacy-item$/);
});

test("public information pages expose contact and crawl metadata", async ({
  page,
  request,
}) => {
  await page.goto("/privacy");
  await expect(page).toHaveTitle("Privacy Policy | Jot Komra");
  await expect(
    page.getByRole("link", { name: "komra.contact@gmail.com" }).first(),
  ).toHaveAttribute("href", "mailto:komra.contact@gmail.com");

  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBeTruthy();
  expect(await robots.text()).toContain("/sitemap.xml");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBeTruthy();
  expect(await sitemap.text()).toContain("/about");

  const workspace = await request.get("/app");
  expect(workspace.ok()).toBeTruthy();
  expect(await workspace.text()).toMatch(/name="robots" content="noindex/);
});

test("landing page fits a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await expect(
    page.getByRole("heading", {
      name: "Make learning visual, organized, and yours.",
    }),
  ).toBeVisible();
  const pageWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(pageWidth).toBeLessThanOrEqual(390);
});

test("the workspace shell is available offline after its first visit", async ({
  page,
  context,
}) => {
  await page.goto("/app");
  await expect(
    page.getByRole("button", { name: "Collapse sidebar" }),
  ).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
  );

  await context.setOffline(true);
  await page.goto("/app");
  await expect(
    page.getByRole("button", { name: "Collapse sidebar" }),
  ).toBeVisible({ timeout: 30_000 });
});
