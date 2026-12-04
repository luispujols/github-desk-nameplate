const { test, expect } = require("@playwright/test");
const { cell, isMobile, openApp } = require("./helpers");

async function strokePoints(page, row, firstCol, lastCol) {
  const first = cell(page, row, firstCol);
  const last = cell(page, row, lastCol);
  await first.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  const firstBox = await first.boundingBox();
  const lastBox = await last.boundingBox();
  if (!firstBox || !lastBox) throw new Error("Stroke cells must be visible");
  return [
    { x: firstBox.x + firstBox.width / 2, y: firstBox.y + firstBox.height / 2 },
    { x: lastBox.x + lastBox.width / 2, y: lastBox.y + lastBox.height / 2 },
  ];
}

// Playwright's touchscreen API only supports taps, so CDP supplies touch moves.
async function sendTouch(cdp, type, point) {
  await cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: point ? [{ ...point, id: 1 }] : [],
  });
}

async function endTouch(cdp) {
  // Linux Chromium can consume the next tap after an instantaneous CDP swipe.
  await new Promise((resolve) => setTimeout(resolve, 150));
  await sendTouch(cdp, "touchEnd");
}

async function expectStroke(page, row, firstCol, lastCol, filled) {
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(
    filled ? lastCol - firstCol + 1 : 0
  );
  for (let col = firstCol; col <= lastCol; col++) {
    if (filled) await expect(cell(page, row, col)).toHaveClass(/\bfilled\b/);
    else await expect(cell(page, row, col)).not.toHaveClass(/\bfilled\b/);
  }
  await expect(page.locator('.count[data-count="0"]')).toHaveText(
    String(filled ? lastCol - firstCol + 1 : 0)
  );
}

test.describe("mobile Draw mode", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(!isMobile(testInfo), "Mobile only");
    await openApp(page);
    const draw = page.locator("#draw-mode");
    await expect(draw).toHaveAttribute("aria-pressed", "false");
    await draw.tap();
    await expect(draw).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".nameplate-grid")).toHaveCSS("touch-action", "none");
  });

  test("a touch tap toggles once and keyboard activation still works", async ({ page }) => {
    await page.evaluate(() => {
      window.drawGridClicks = [];
      document.addEventListener("click", (event) => {
        if (event.target instanceof Element && event.target.closest(".nameplate-cell")) {
          window.drawGridClicks.push({
            detail: event.detail,
            pointerType: event.pointerType,
            trusted: event.isTrusted,
          });
        }
      }, true);
    });

    const spot = cell(page, 2, 2);
    const [point] = await strokePoints(page, 2, 2, 2);
    await page.touchscreen.tap(point.x, point.y);
    await expect.poll(() => page.evaluate(() => window.drawGridClicks)).toContainEqual({
      detail: 1,
      pointerType: "touch",
      trusted: true,
    });
    await expect(spot).toHaveClass(/\bfilled\b/);
    await expect(page.locator('.count[data-count="0"]')).toHaveText("1");

    await page.touchscreen.tap(point.x, point.y);
    await expect(spot).not.toHaveClass(/\bfilled\b/);
    await expect(page.locator('.count[data-count="0"]')).toHaveText("0");

    await spot.focus();
    await page.keyboard.press("Space");
    await expect(spot).toHaveClass(/\bfilled\b/);
    await expect(page.locator('.count[data-count="0"]')).toHaveText("1");
  });

  test("touch painting dismisses the theme menu without interrupting the stroke", async ({ page }) => {
    const toggle = page.locator("#theme-toggle");
    const menu = page.locator("#theme-menu");
    const spot = cell(page, 2, 2);

    await toggle.tap();
    await expect(menu).toBeVisible();
    await spot.tap();
    await expect(menu).toBeHidden();
    await expect(spot).toHaveClass(/\bfilled\b/);

    await spot.tap();
    await toggle.tap();
    await expect(menu).toBeVisible();
    const [start, end] = await strokePoints(page, 2, 2, 8);
    const cdp = await page.context().newCDPSession(page);
    await sendTouch(cdp, "touchStart", start);
    await expect(menu).toBeHidden();
    await sendTouch(cdp, "touchMove", end);
    await endTouch(cdp);
    await expectStroke(page, 2, 2, 8, true);
  });

  test("touch strokes interpolate fill and erase as single undoable actions", async ({ page }) => {
    await page.evaluate(() => {
      window.drawPointerEvents = [];
      const grid = document.querySelector(".nameplate-grid");
      for (const type of ["gotpointercapture", "pointermove"]) {
        grid.addEventListener(type, (event) => {
          window.drawPointerEvents.push({
            type: event.type,
            pointerType: event.pointerType,
            trusted: event.isTrusted,
            targetCol: event.target.dataset.c,
            captured: event.target.hasPointerCapture(event.pointerId),
          });
        }, true);
      }
    });

    const cdp = await page.context().newCDPSession(page);
    let [start, end] = await strokePoints(page, 2, 2, 8);
    await sendTouch(cdp, "touchStart", start);
    await sendTouch(cdp, "touchMove", end);
    await sendTouch(cdp, "touchMove", start);
    await endTouch(cdp);
    await expectStroke(page, 2, 2, 8, true);

    const pointerEvents = await page.evaluate(() => window.drawPointerEvents);
    expect(pointerEvents).toContainEqual({
      type: "gotpointercapture",
      pointerType: "touch",
      trusted: true,
      targetCol: "2",
      captured: true,
    });
    expect(pointerEvents).toContainEqual({
      type: "pointermove",
      pointerType: "touch",
      trusted: true,
      targetCol: "2",
      captured: true,
    });

    await page.locator("#undo").tap();
    await expectStroke(page, 2, 2, 8, false);
    await expect(page.locator("#undo")).toBeDisabled();
    await page.locator("#redo").tap();
    await expectStroke(page, 2, 2, 8, true);

    [start, end] = await strokePoints(page, 2, 2, 8);
    await sendTouch(cdp, "touchStart", start);
    await sendTouch(cdp, "touchMove", end);
    await endTouch(cdp);
    await expectStroke(page, 2, 2, 8, false);

    await page.locator("#undo").tap();
    await expectStroke(page, 2, 2, 8, true);
    await page.locator("#redo").tap();
    await expectStroke(page, 2, 2, 8, false);
  });

  test("a canceled touch stroke is recorded once", async ({ page }) => {
    await page.evaluate(() => {
      window.drawCancelEvents = [];
      document.querySelector(".nameplate-grid").addEventListener("pointercancel", (event) => {
        window.drawCancelEvents.push({ pointerType: event.pointerType, trusted: event.isTrusted });
      }, true);
    });

    const cdp = await page.context().newCDPSession(page);
    const [start, end] = await strokePoints(page, 2, 2, 8);
    await sendTouch(cdp, "touchStart", start);
    await sendTouch(cdp, "touchMove", end);
    await sendTouch(cdp, "touchCancel");
    await expect.poll(() => page.evaluate(() => window.drawCancelEvents)).toContainEqual({
      pointerType: "touch",
      trusted: true,
    });
    await expectStroke(page, 2, 2, 8, true);

    await page.locator("#undo").tap();
    await expectStroke(page, 2, 2, 8, false);
    await expect(page.locator("#undo")).toBeDisabled();
    await page.locator("#redo").tap();
    await expectStroke(page, 2, 2, 8, true);

    const next = cell(page, 2, 9);
    await next.focus();
    await page.keyboard.press("Space");
    await expect(next).toHaveClass(/\bfilled\b/);
    await expect(page.locator('.count[data-count="0"]')).toHaveText("8");
  });

  test("disabling Draw mode finishes an active stroke only once", async ({ page }) => {
    const draw = page.locator("#draw-mode");
    await draw.focus();
    const cdp = await page.context().newCDPSession(page);
    const [start, end] = await strokePoints(page, 2, 2, 8);
    await sendTouch(cdp, "touchStart", start);
    await sendTouch(cdp, "touchMove", end);
    await expect(draw).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(draw).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".nameplate-grid")).toHaveCSS("touch-action", "manipulation");
    await endTouch(cdp);
    await expectStroke(page, 2, 2, 8, true);

    await page.locator("#undo").tap();
    await expectStroke(page, 2, 2, 8, false);
    await expect(page.locator("#undo")).toBeDisabled();
    await page.locator("#redo").tap();
    await expectStroke(page, 2, 2, 8, true);
  });
});
