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
  await expect(page.locator(".swatch[data-index]")).toHaveCount(14);
  await expect(page.locator(".contribution-swatch")).toHaveCount(1);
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
    bucket: document.getElementById("paint-bucket").getBoundingClientRect().toJSON(),
  }));
  expect(size.scrollWidth).toBeLessThanOrEqual(size.innerWidth);
  expect(size.bucket.left).toBeGreaterThanOrEqual(0);
  expect(size.bucket.right).toBeLessThanOrEqual(size.innerWidth);
  // The whole grid is on screen at load in every orientation.
  expect(size.stageBottom).toBeLessThanOrEqual(size.innerHeight);
  // Mobile landscape is too short for every toolbar row, so only it may scroll.
  if (testInfo.project.name !== "mobile-landscape") {
    expect(size.scrollHeight).toBeLessThanOrEqual(size.innerHeight);
  }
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

test("Reset clears text with the dots and preserves both when canceled", async ({ page }, testInfo) => {
  await openApp(page);
  const input = page.locator("#text-input");
  const dots = page.locator(".nameplate-cell.filled");
  await input.fill("@octocat");
  await input.press("Enter");
  const count = await dots.count();
  expect(count).toBeGreaterThan(0);

  await stubConfirm(page, false);
  await press(page.locator("#clear-all"), testInfo);
  await expect(input).toHaveValue("@octocat");
  await expect(dots).toHaveCount(count);
  expect(await page.evaluate(() => window.confirmMessages.at(-1))).toBe(
    "Clear all dots and the text you entered?",
  );
  await expect(page.locator("#clear-all")).toHaveAttribute(
    "aria-label",
    "Reset: clear all dots and text",
  );
  await expect(page.locator("#clear-all")).toHaveAttribute(
    "title",
    "Clear all dots and text",
  );

  await stubConfirm(page, true);
  await press(page.locator("#clear-all"), testInfo);
  await expect(input).toHaveValue("");
  await expect(dots).toHaveCount(0);

  await press(page.locator("#undo"), testInfo);
  await expect(input).toHaveValue("@octocat");
  await expect(dots).toHaveCount(count);
  await press(page.locator("#redo"), testInfo);
  await expect(input).toHaveValue("");
  await expect(dots).toHaveCount(0);

  await page.reload();
  await expect(input).toHaveValue("");
  await expect(dots).toHaveCount(0);
});

test("Reset clears pending text on an empty board without confirming", async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await openApp(page);
  await page.clock.pauseAt(new Date("2026-01-01T01:00:00Z"));
  await stubConfirm(page, true);
  await page.locator("#text-input").fill("@octocat");
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(0);

  await press(page.locator("#clear-all"), testInfo);
  await expect(page.locator("#text-input")).toHaveValue("");
  await page.clock.runFor(400);
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(0);
  expect(await page.evaluate(() => window.confirmCalls)).toBe(0);

  await press(page.locator("#undo"), testInfo);
  await expect(page.locator("#text-input")).toHaveValue("@octocat");
  await press(page.locator("#redo"), testInfo);
  await expect(page.locator("#text-input")).toHaveValue("");

  await page.reload();
  await expect(page.locator("#text-input")).toHaveValue("");
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(0);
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
    "#share-design",
    "#clear-all",
    "#theme-toggle",
    "#shift-left",
    "#shift-right",
    "#undo",
    "#redo",
    "#paint-bucket",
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
