const { test, expect } = require("@playwright/test");
const { STORAGE_KEY, cell, openApp, press } = require("./helpers");

const SHARE_GRID = "166.i197.";

async function seedSavedDesign(page) {
  await openApp(page);
  await page.evaluate((key) => {
    const grid = Array(7 * 52).fill(null);
    grid[1 * 52 + 1] = 2;
    localStorage.setItem(
      key,
      JSON.stringify({
        g: grid,
        active: 0,
        plate: "#000000",
        logo: "#ffffff",
        text: "old",
        textSize: "regular",
        textAlign: "left",
        zooms: { portrait: 2, landscape: 1 },
      })
    );
  }, STORAGE_KEY);
}

test("shared design overrides local work and undo restores it", async ({
  page,
}) => {
  await seedSavedDesign(page);
  await page.goto(`/?v=1&p=w&g=${SHARE_GRID}`);

  await expect(cell(page, 3, 10)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 1, 1)).not.toHaveClass(/\bfilled\b/);
  await expect(page.locator(".nameplate")).toHaveCSS(
    "--nameplate-plate-color",
    "#ffffff"
  );
  await expect(page.locator("#text-input")).toHaveValue("");
  expect(new URL(page.url()).searchParams.has("v")).toBe(false);

  await page.locator("#undo").click();
  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);
  await expect(page.locator("#text-input")).toHaveValue("old");
});

test("undo can recover the saved design after a reload", async ({ page }) => {
  await seedSavedDesign(page);
  await page.goto(`/?v=1&p=w&g=${SHARE_GRID}`);
  await expect(cell(page, 3, 10)).toHaveClass(/\bfilled\b/);

  await page.reload();
  await page.locator("#undo").click();

  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
  await expect(page.locator("#text-input")).toHaveValue("old");
});

test("undo can recover the default design after a reload", async ({ page }) => {
  await page.goto(`/?v=1&p=w&g=${SHARE_GRID}`);
  await page.reload();
  await page.locator("#undo").click();

  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(0);
});

test("editing an identical shared design clears its saved undo snapshot", async ({
  page,
}) => {
  await page.goto("/?v=1&p=k&g=364.");
  await cell(page, 0, 0).click();
  await cell(page, 0, 1).click();
  await page.reload();

  await expect(page.locator("#undo")).toBeDisabled();
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(2);
});

test("editing after restoring a shared design clears its saved undo snapshot", async ({
  page,
}) => {
  await page.goto(`/?v=1&p=w&g=${SHARE_GRID}`);
  await page.locator("#undo").click();
  await page.reload();
  await cell(page, 0, 0).click();
  await page.reload();

  await expect(page.locator("#undo")).toBeDisabled();
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(1);
});

test("invalid shared design leaves the saved design unchanged", async ({
  page,
}) => {
  await seedSavedDesign(page);
  await page.goto("/?v=1&p=w&g=invalid");

  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);
  expect(new URL(page.url()).searchParams.get("g")).toBe("invalid");
});

test("Share copies a link that restores the current grid and theme", async (
  { page },
  testInfo
) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value) => {
          window.copiedDesignUrl = value;
        },
      },
    });
  });
  await openApp(page);
  await press(page.locator("#plate-theme"), testInfo);
  await press(cell(page, 2, 7), testInfo);
  await press(page.locator("#share-design"), testInfo);

  await expect(page.locator("#share-status")).toHaveText("Design link copied.");
  const sharedUrl = await page.evaluate(() => window.copiedDesignUrl);
  expect(sharedUrl).toContain("?v=1&p=w&g=");

  await press(cell(page, 2, 7), testInfo);
  await press(page.locator("#plate-theme"), testInfo);
  await page.goto(sharedUrl);

  await expect(cell(page, 2, 7)).toHaveClass(/\bfilled\b/);
  await expect(page.locator(".nameplate")).toHaveCSS(
    "--nameplate-plate-color",
    "#ffffff"
  );
});

test("Share uses the native share sheet when available", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (payload) => {
        window.nativeSharePayload = payload;
      },
    });
  });
  await openApp(page);
  await page.locator("#share-design").click();

  await expect
    .poll(() => page.evaluate(() => window.nativeSharePayload?.url))
    .toContain("?v=1&p=k&g=");
  expect(
    await page.evaluate(() => window.nativeSharePayload.title)
  ).toBe("Nameplate Designer");
});
