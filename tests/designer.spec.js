const { test, expect } = require("@playwright/test");
const { press, cell, openApp, stubConfirm } = require("./helpers");

test("loads without console errors or failed requests", async ({ page }) => {
  const problems = [];
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      problems.push(`${response.status()} ${response.url()}`);
    }
  });

  await openApp(page);
  await expect(page).toHaveTitle("Nameplate Designer");
  await expect(page.locator(".swatch")).toHaveCount(14);
  expect(problems).toEqual([]);
});

test("layout fits the viewport", async ({ page }, testInfo) => {
  await openApp(page);
  const size = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    scrollWidth: document.documentElement.scrollWidth,
    innerHeight: window.innerHeight,
    innerWidth: window.innerWidth,
    stageBottom: document.getElementById("stage").getBoundingClientRect().bottom,
  }));
  expect(size.scrollWidth).toBeLessThanOrEqual(size.innerWidth);
  // The whole grid is on screen at load in every orientation.
  expect(size.stageBottom).toBeLessThanOrEqual(size.innerHeight);
  // Mobile landscape is too short for every toolbar row, so only it may scroll.
  if (testInfo.project.name !== "mobile-landscape") {
    expect(size.scrollHeight).toBeLessThanOrEqual(size.innerHeight);
  }
});

test("plate shadow stays clear of the color swatches", async ({ page }, testInfo) => {
  await openApp(page);
  const zoomIn = page.locator("#zoom-in");
  if (await zoomIn.isVisible()) {
    // Max zoom gives the largest cells, which used to give the largest shadow.
    while (await zoomIn.isEnabled()) await press(zoomIn, testInfo);
  }
  // Compare the rendered swatch row with and without the plate shadow. Any
  // pixel difference means the shadow, including its blur tail, reaches it.
  const clip = await page.evaluate(() => {
    const tops = [...document.querySelectorAll(".swatch")].map(
      (s) => s.getBoundingClientRect().top
    );
    const top = Math.floor(Math.min(...tops));
    return { x: 0, y: top, width: window.innerWidth, height: 24 };
  });
  const shot = () => page.screenshot({ clip, animations: "disabled" });
  const withShadow = await shot();
  await page.locator("#stage .nameplate").evaluate((plate) => {
    plate.style.boxShadow = "none";
  });
  const withoutShadow = await shot();
  expect(withShadow.equals(withoutShadow)).toBe(true);
});

test("tapping a grid spot places and removes a dot", async ({ page }, testInfo) => {
  await openApp(page);
  const spot = cell(page, 3, 10);
  const firstCount = page.locator('.count[data-count="0"]');

  await expect(spot).not.toHaveClass(/\bfilled\b/);
  await press(spot, testInfo);
  await expect(spot).toHaveClass(/\bfilled\b/);
  await expect(firstCount).toHaveText("1");

  await press(spot, testInfo);
  await expect(spot).not.toHaveClass(/\bfilled\b/);
  await expect(firstCount).toHaveText("0");
});

test("selected color is used for new dots", async ({ page }, testInfo) => {
  await openApp(page);
  const red = page.locator('.swatch[data-index="1"]');
  await press(red, testInfo);
  await expect(red).toHaveAttribute("aria-pressed", "true");

  await press(cell(page, 0, 0), testInfo);
  await expect(page.locator('.count[data-count="1"]')).toHaveText("1");
  await expect(page.locator('.count[data-count="0"]')).toHaveText("0");
});

test("undo and redo restore dots", async ({ page }, testInfo) => {
  await openApp(page);
  const undo = page.locator("#undo");
  const redo = page.locator("#redo");
  const spot = cell(page, 2, 5);

  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  await press(spot, testInfo);
  await expect(spot).toHaveClass(/\bfilled\b/);
  await expect(undo).toBeEnabled();

  await press(undo, testInfo);
  await expect(spot).not.toHaveClass(/\bfilled\b/);
  await expect(redo).toBeEnabled();

  await press(redo, testInfo);
  await expect(spot).toHaveClass(/\bfilled\b/);
  await expect(redo).toBeDisabled();
});

test("Reset clears all dots after confirming", async ({ page }, testInfo) => {
  await openApp(page);
  const spot = cell(page, 1, 1);
  await press(spot, testInfo);

  await stubConfirm(page, false);
  await press(page.locator("#clear-all"), testInfo);
  await expect(spot).toHaveClass(/\bfilled\b/);

  await stubConfirm(page, true);
  await press(page.locator("#clear-all"), testInfo);
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(0);
  expect(await page.evaluate(() => window.confirmCalls)).toBe(1);
});

test("shape buttons draw dots", async ({ page }, testInfo) => {
  await openApp(page);
  await press(page.locator('.shape-btn[data-shape="heart"]'), testInfo);
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(34);
});

test("dots persist across reloads", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 4, 20), testInfo);
  await expect(cell(page, 4, 20)).toHaveClass(/\bfilled\b/);

  await page.reload();
  await expect(cell(page, 4, 20)).toHaveClass(/\bfilled\b/);
});

test("buttons are large enough to tap", async ({ page }) => {
  await openApp(page);
  // Every control must meet the 44px touch target guideline. Bounding boxes
  // include CSS transforms, so this checks the real hit area.
  const selectors = [
    "#plate-theme",
    "#clear-all",
    "#shift-left",
    "#shift-right",
    "#undo",
    "#redo",
    ".shape-btn",
    ".swatch",
    ".size-btn",
    ".align-btn",
    "#zoom-out",
    "#zoom-label",
    "#zoom-in",
  ];

  const sizes = await page.evaluate((list) => {
    const results = [];
    for (const selector of list) {
      for (const node of document.querySelectorAll(selector)) {
        const rect = node.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        results.push({
          name: node.id || node.getAttribute("aria-label") || selector,
          size: Math.min(rect.width, rect.height),
        });
      }
    }
    return results;
  }, selectors);

  expect(sizes.length).toBeGreaterThan(0);
  for (const { name, size } of sizes) {
    expect(size, `${name} is ${size}px`).toBeGreaterThanOrEqual(44);
  }
});
