const { test, expect } = require("@playwright/test");
const {
  STORAGE_KEY,
  ZOOM_HINT_KEY,
  isMobile,
  orientationDefaultZoom,
  openApp,
  cell,
  stubConfirm,
} = require("./helpers");

test.describe("desktop", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(isMobile(testInfo), "Desktop only");
  });

  test("zoom control is hidden", async ({ page }) => {
    await openApp(page);
    await expect(page.locator(".zoom-control")).toBeHidden();
    await expect(page.locator("#zoom-in")).toBeHidden();
  });
});

test.describe("mobile zoom", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!isMobile(testInfo), "Mobile only");
  });

  test("starts at the orientation default", async ({ page }, testInfo) => {
    await openApp(page);
    const label = page.locator("#zoom-label");
    await expect(page.locator(".zoom-control")).toBeVisible();
    await expect(page.locator("#zoom-value")).toHaveText(
      orientationDefaultZoom(testInfo)
    );
    await expect(label).not.toHaveClass(/\bis-off\b/);
    await expect(label).toHaveAttribute("aria-disabled", "true");
  });

  test("plus and minus step by 25% and stay within limits", async ({ page }, testInfo) => {
    await openApp(page);
    const value = page.locator("#zoom-value");
    const zoomIn = page.locator("#zoom-in");
    const zoomOut = page.locator("#zoom-out");
    const start = parseInt(orientationDefaultZoom(testInfo), 10);

    await zoomIn.tap();
    await expect(value).toHaveText(`${start + 25}%`);
    await zoomOut.tap();
    await expect(value).toHaveText(`${start}%`);

    while (!(await zoomOut.isDisabled())) await zoomOut.tap();
    await expect(value).toHaveText("100%");

    while (!(await zoomIn.isDisabled())) await zoomIn.tap();
    await expect(value).toHaveText("600%");
  });

  test("zooming in enlarges the dots", async ({ page }) => {
    await openApp(page);
    const firstCell = page.locator(".nameplate-cell").first();
    const before = (await firstCell.boundingBox()).width;
    await page.locator("#zoom-in").tap();
    await expect
      .poll(async () => (await firstCell.boundingBox()).width)
      .toBeGreaterThan(before);
  });

  test("tapping the percentage resets to the orientation default", async ({ page }, testInfo) => {
    await openApp(page);
    const label = page.locator("#zoom-label");
    const defaultZoom = orientationDefaultZoom(testInfo);
    const firstCell = page.locator(".nameplate-cell").first();
    const defaultWidth = (await firstCell.boundingBox()).width;

    // Tapping while already at the default does nothing. force skips the
    // aria-disabled actionability check so the tap still happens.
    await label.tap({ force: true });
    await expect(page.locator("#zoom-value")).toHaveText(defaultZoom);

    await page.locator("#zoom-in").tap();
    await page.locator("#zoom-in").tap();
    await expect(label).toHaveClass(/\bis-off\b/);
    await expect(label).toHaveAttribute("aria-disabled", "false");
    await expect(label).toHaveAttribute(
      "aria-label",
      new RegExp(`Reset zoom to ${defaultZoom}`)
    );

    await label.tap();
    await expect(page.locator("#zoom-value")).toHaveText(defaultZoom);
    await expect(label).not.toHaveClass(/\bis-off\b/);
    await expect
      .poll(async () => (await firstCell.boundingBox()).width)
      .toBeCloseTo(defaultWidth, 1);
  });

  test("zoom is remembered across reloads", async ({ page }, testInfo) => {
    await openApp(page);
    const expected = `${parseInt(orientationDefaultZoom(testInfo), 10) + 25}%`;
    await page.locator("#zoom-in").tap();
    await expect(page.locator("#zoom-value")).toHaveText(expected);
    await expect
      .poll(() =>
        page.evaluate((key) => JSON.parse(localStorage.getItem(key)).zooms, STORAGE_KEY)
      )
      .toBeTruthy();

    await page.reload();
    await expect(page.locator("#zoom-value")).toHaveText(expected);
    await expect(page.locator("#zoom-label")).toHaveClass(/\bis-off\b/);
  });
});

test.describe("zoom reset hint", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!isMobile(testInfo), "Mobile only");
  });

  test("shows once, hides on reset, and stays hidden after reload", async ({ page }) => {
    await openApp(page);
    const hint = page.locator("#zoom-hint");
    const label = page.locator("#zoom-label");
    const zoomIn = page.locator("#zoom-in");

    await expect(hint).toBeHidden();
    await zoomIn.tap();
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText("Tap to reset zoom");

    await label.tap();
    await expect(hint).toBeHidden();
    expect(
      await page.evaluate((key) => localStorage.getItem(key), ZOOM_HINT_KEY)
    ).toBe("1");

    // Leaving the default again in the same page does not bring it back.
    await zoomIn.tap();
    await expect(label).toHaveClass(/\bis-off\b/);
    await expect(hint).toBeHidden();

    await label.tap();
    await page.reload();
    await zoomIn.tap();
    await expect(label).toHaveClass(/\bis-off\b/);
    await expect(hint).toBeHidden();
  });

  test("hides on its own after 2.5 seconds", async ({ page }) => {
    await page.clock.install();
    await openApp(page);
    // Freeze time so a slow runner cannot use up the hint's timeout.
    await page.clock.pauseAt(new Date(Date.now() + 60_000));
    const hint = page.locator("#zoom-hint");

    await page.locator("#zoom-in").tap();
    await expect(hint).toBeVisible();
    await page.clock.runFor(2000);
    await expect(hint).toBeVisible();
    await page.clock.runFor(600);
    await expect(hint).toBeHidden();
  });

  test("shows only once per page when storage is blocked", async ({ page }) => {
    await page.addInitScript(() => {
      const blocked = () => {
        throw new DOMException("Blocked", "SecurityError");
      };
      Storage.prototype.getItem = blocked;
      Storage.prototype.setItem = blocked;
    });
    await openApp(page);
    const hint = page.locator("#zoom-hint");
    const label = page.locator("#zoom-label");

    await page.locator("#zoom-in").tap();
    await expect(hint).toBeVisible();
    await label.tap();
    await expect(hint).toBeHidden();

    await page.locator("#zoom-in").tap();
    await expect(label).toHaveClass(/\bis-off\b/);
    await expect(hint).toBeHidden();
  });

  test("Reset re-arms the hint and restores the default zoom", async ({ page }, testInfo) => {
    await openApp(page);
    const hint = page.locator("#zoom-hint");
    const value = page.locator("#zoom-value");
    const zoomIn = page.locator("#zoom-in");
    const reset = page.locator("#clear-all");
    const readHintKey = () =>
      page.evaluate((key) => localStorage.getItem(key), ZOOM_HINT_KEY);

    await cell(page, 0, 0).tap();
    await zoomIn.tap();
    await expect(hint).toBeVisible();
    expect(await readHintKey()).toBe("1");

    await stubConfirm(page, true);
    await reset.tap();
    await expect(page.locator(".nameplate-cell.filled")).toHaveCount(0);
    await expect(value).toHaveText(orientationDefaultZoom(testInfo));
    await expect(hint).toBeHidden();
    expect(await readHintKey()).toBeNull();

    await zoomIn.tap();
    await expect(hint).toBeVisible();
  });

  test("canceling Reset keeps the zoom and hint state", async ({ page }, testInfo) => {
    await openApp(page);
    const value = page.locator("#zoom-value");
    const expected = `${parseInt(orientationDefaultZoom(testInfo), 10) + 25}%`;

    await cell(page, 0, 0).tap();
    await page.locator("#zoom-in").tap();
    await expect(value).toHaveText(expected);

    await stubConfirm(page, false);
    await page.locator("#clear-all").tap();
    expect(await page.evaluate(() => window.confirmCalls)).toBe(1);
    await expect(cell(page, 0, 0)).toHaveClass(/\bfilled\b/);
    await expect(value).toHaveText(expected);
    expect(
      await page.evaluate((key) => localStorage.getItem(key), ZOOM_HINT_KEY)
    ).toBe("1");
  });

  test("Reset on an empty plate re-arms the hint without asking", async ({ page }, testInfo) => {
    await openApp(page);
    const hint = page.locator("#zoom-hint");
    const zoomIn = page.locator("#zoom-in");

    await zoomIn.tap();
    await expect(hint).toBeVisible();

    await stubConfirm(page, false);
    await page.locator("#clear-all").tap();
    expect(await page.evaluate(() => window.confirmCalls)).toBe(0);
    await expect(page.locator("#zoom-value")).toHaveText(
      orientationDefaultZoom(testInfo)
    );
    await expect(hint).toBeHidden();
    expect(
      await page.evaluate((key) => localStorage.getItem(key), ZOOM_HINT_KEY)
    ).toBeNull();

    await zoomIn.tap();
    await expect(hint).toBeVisible();
  });
});
