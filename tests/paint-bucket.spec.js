const { test, expect } = require("@playwright/test");
const { isMobile, openApp, press, cell } = require("./helpers");

test("bucket recolors a diagonal mixed-color region as one undoable change", async ({
  page,
}, testInfo) => {
  await openApp(page);
  const bucket = page.locator("#paint-bucket");

  await expect(bucket).toHaveAttribute("aria-pressed", "false");
  await press(bucket, testInfo);
  await expect(bucket).toHaveAttribute("aria-pressed", "true");

  const empty = cell(page, 0, 0);
  await press(empty, testInfo);
  await expect(empty).not.toHaveClass(/\bfilled\b/);
  await expect(page.locator("#undo")).toBeDisabled();

  await press(bucket, testInfo);
  await expect(bucket).toHaveAttribute("aria-pressed", "false");
  await press(page.locator('.swatch[data-index="1"]'), testInfo);
  await press(cell(page, 0, 0), testInfo);
  await press(page.locator('.swatch[data-index="8"]'), testInfo);
  await press(cell(page, 1, 1), testInfo);
  await press(page.locator('.swatch[data-index="3"]'), testInfo);
  await press(cell(page, 1, 2), testInfo);
  await press(page.locator('.swatch[data-index="8"]'), testInfo);
  await press(cell(page, 5, 5), testInfo);

  await press(page.locator('.swatch[data-index="2"]'), testInfo);
  await press(bucket, testInfo);
  await press(cell(page, 0, 0), testInfo);

  const orange = "rgb(255, 144, 22)";
  const red = "rgb(193, 46, 31)";
  const blue = "rgb(0, 86, 184)";
  const yellow = "rgb(244, 238, 42)";
  for (const [row, column] of [[0, 0], [1, 1], [1, 2]]) {
    await expect(cell(page, row, column)).toHaveCSS("background-color", orange);
  }
  await expect(cell(page, 5, 5)).toHaveCSS("background-color", blue);
  await expect(cell(page, 0, 1)).not.toHaveClass(/\bfilled\b/);
  await expect(page.locator('.count[data-count="2"]')).toHaveText("3");
  await expect(page.locator('.count[data-count="1"]')).toHaveText("0");
  await expect(page.locator('.count[data-count="8"]')).toHaveText("1");
  await expect(page.locator('.count[data-count="3"]')).toHaveText("0");

  await press(page.locator("#undo"), testInfo);
  await expect(cell(page, 0, 0)).toHaveCSS("background-color", red);
  await expect(cell(page, 1, 1)).toHaveCSS("background-color", blue);
  await expect(cell(page, 1, 2)).toHaveCSS("background-color", yellow);
  await expect(cell(page, 5, 5)).toHaveCSS("background-color", blue);

  await press(page.locator("#redo"), testInfo);
  await expect(cell(page, 1, 1)).toHaveCSS("background-color", orange);
  await page.reload();
  await expect(cell(page, 1, 1)).toHaveCSS("background-color", orange);
  await expect(bucket).toHaveAttribute("aria-pressed", "false");
});

test("no-op fills preserve redo history", async ({ page }, testInfo) => {
  await openApp(page);
  await press(page.locator('.swatch[data-index="2"]'), testInfo);
  await press(cell(page, 1, 1), testInfo);
  await press(cell(page, 1, 2), testInfo);

  await press(page.locator('.swatch[data-index="8"]'), testInfo);
  await press(cell(page, 5, 5), testInfo);
  await press(page.locator("#undo"), testInfo);
  await expect(page.locator("#redo")).toBeEnabled();

  await press(page.locator("#paint-bucket"), testInfo);
  await press(page.locator('.swatch[data-index="2"]'), testInfo);
  await press(cell(page, 1, 1), testInfo);
  await expect(page.locator("#redo")).toBeEnabled();

  await press(page.locator("#redo"), testInfo);
  await expect(cell(page, 5, 5)).toHaveCSS("background-color", "rgb(0, 86, 184)");
});

test("keyboard navigation and color shortcuts fill the connected region", async ({
  page,
}) => {
  await openApp(page);
  await page.locator('.swatch[data-index="1"]').click();
  await cell(page, 2, 2).click();
  await page.locator('.swatch[data-index="8"]').click();
  await cell(page, 3, 3).click();
  await page.locator('.swatch[data-index="2"]').click();
  await page.locator("#paint-bucket").click();

  await page.locator("#stage").focus();
  await page.keyboard.press("ArrowRight");
  await expect(cell(page, 3, 3)).toHaveClass(/\bhighlight\b/);
  await page.keyboard.press("Enter");
  await expect(cell(page, 2, 2)).toHaveCSS("background-color", "rgb(255, 144, 22)");
  await expect(cell(page, 3, 3)).toHaveCSS("background-color", "rgb(255, 144, 22)");

  await page.keyboard.press("r");
  await expect(cell(page, 2, 2)).toHaveCSS("background-color", "rgb(193, 46, 31)");
  await expect(cell(page, 3, 3)).toHaveCSS("background-color", "rgb(193, 46, 31)");
});

test("keyboard users can tab to and activate the paint bucket", async ({ page }) => {
  await openApp(page);
  const bucket = page.locator("#paint-bucket");

  let reachedBucket = false;
  for (let i = 0; i < 64; i += 1) {
    await page.keyboard.press("Tab");
    reachedBucket = await bucket.evaluate(
      (button) => button === document.activeElement
    );
    if (reachedBucket) break;
  }

  expect(reachedBucket).toBe(true);
  await page.keyboard.press("Space");
  await expect(bucket).toHaveAttribute("aria-pressed", "true");
});

test("dragging with the bucket on does not activate a cell", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Mouse drag only");
  await openApp(page);
  const seed = cell(page, 6, 2);
  const secondSeed = cell(page, 6, 5);

  await page.locator('.swatch[data-index="1"]').click();
  await seed.click();
  await secondSeed.click();
  await page.locator('.swatch[data-index="2"]').click();
  await page.locator("#paint-bucket").click();

  const start = await seed.boundingBox();
  const grid = await page.locator(".nameplate-grid").boundingBox();
  const outsideY = grid.y + grid.height + 20;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, outsideY);
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.up();
  await expect(seed).toHaveCSS("background-color", "rgb(193, 46, 31)");

  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, outsideY);
  await page.mouse.up();
  await expect(seed).toHaveCSS("background-color", "rgb(193, 46, 31)");

  await secondSeed.click();
  await expect(secondSeed).toHaveCSS("background-color", "rgb(255, 144, 22)");
});

test("touch scrolling with the bucket on does not recolor a dot", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-portrait", "Touch scrolling only");
  await openApp(page);
  const seed = cell(page, 3, 0);

  await press(page.locator('.swatch[data-index="1"]'), testInfo);
  await press(seed, testInfo);
  await press(page.locator('.swatch[data-index="8"]'), testInfo);
  await press(page.locator("#paint-bucket"), testInfo);

  await seed.evaluate((element) =>
    element.scrollIntoView({ block: "center", inline: "center" })
  );
  const start = await seed.boundingBox();
  const before = await page.locator("#stage").evaluate((stage) => stage.scrollLeft);
  const x = start.x + start.width / 2;
  const y = start.y + start.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ id: 1, x, y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ id: 1, x: x - 80, y }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });

  await expect
    .poll(() => page.locator("#stage").evaluate((stage) => stage.scrollLeft))
    .toBeGreaterThan(before);
  await expect(seed).toHaveCSS("background-color", "rgb(193, 46, 31)");
  await cdp.detach();
});

test("bucket and mobile Draw modes stay exclusive", async ({ page }, testInfo) => {
  test.skip(!isMobile(testInfo), "Mobile only");
  await openApp(page);

  const drawMode = page.locator("#draw-mode");
  const bucket = page.locator("#paint-bucket");
  await press(drawMode, testInfo);
  await expect(drawMode).toHaveAttribute("aria-pressed", "true");
  await expect(bucket).toHaveAttribute("aria-pressed", "false");

  await press(bucket, testInfo);
  await expect(bucket).toHaveAttribute("aria-pressed", "true");
  await expect(drawMode).toHaveAttribute("aria-pressed", "false");
});

test("paint bucket stays tappable on a narrow phone across themes", async ({ page }, testInfo) => {
  await openApp(page);

  for (const width of [320, 361, 375, 378, 390]) {
    await page.setViewportSize({ width, height: 740 });
    for (const name of ["Original", "Blueprint", "Cutting mat"]) {
      await press(page.locator("#theme-toggle"), testInfo);
      await press(page.getByRole("button", { name, exact: true }), testInfo);
      await press(page.locator("#theme-toggle"), testInfo);

      const { controls, tray } = await page.evaluate(() => {
        const element = document.querySelector(".toolbar");
        const tray = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return {
          tray: {
            left: tray.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft),
            right: tray.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight),
          },
          controls: [...document.querySelectorAll(".shape-tools button")].map((button) => {
            const rect = button.getBoundingClientRect();
            return {
              name: button.id || button.getAttribute("aria-label"),
              width: rect.width,
              height: rect.height,
              left: rect.left,
              right: rect.right,
            };
          }),
        };
      });
      expect(controls.length).toBeGreaterThan(0);
      for (const control of controls) {
        const label = `${width}px ${name}: ${control.name}`;
        expect(control.width, `${label} width`).toBeGreaterThanOrEqual(44);
        expect(control.height, `${label} height`).toBeGreaterThanOrEqual(44);
        expect(control.left, `${label} left edge`).toBeGreaterThanOrEqual(0);
        expect(control.right, `${label} right edge`).toBeLessThanOrEqual(width);
        expect(control.left, `${label} tray left edge`).toBeGreaterThanOrEqual(tray.left);
        expect(control.right, `${label} tray right edge`).toBeLessThanOrEqual(tray.right);
      }
    }
  }
});

test("workbench controls stay compact and tappable in landscape", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-landscape", "uses landscape touch viewports");
  await openApp(page);

  const viewports = [
    { width: 360, height: 250, rows: 2 },
    { width: 480, height: 320, rows: 1 },
    { width: 568, height: 360, rows: 1 },
    { width: 667, height: 360, rows: 1 },
    { width: 720, height: 360, rows: 1 },
    { width: 844, height: 390, rows: 1 },
  ];
  for (const { width, height, rows } of viewports) {
    await page.setViewportSize({ width, height });
    for (const name of ["Blueprint", "Cutting mat"]) {
      await press(page.locator("#theme-toggle"), testInfo);
      await press(page.getByRole("button", { name, exact: true }), testInfo);
      await press(page.locator("#theme-toggle"), testInfo);

      const layout = await page.evaluate(() => {
        const trayElement = document.querySelector(".toolbar");
        const tray = trayElement.getBoundingClientRect();
        const trayStyle = getComputedStyle(trayElement);
        const group = document.querySelector(".shape-tools").getBoundingClientRect();
        const zoom = document.querySelector(".zoom-control").getBoundingClientRect();
        const buttons = [...document.querySelectorAll(".shape-tools button")].map((button) => {
          const rect = button.getBoundingClientRect();
          return { top: rect.top, width: rect.width, height: rect.height, left: rect.left, right: rect.right };
        });
        return {
          tray: {
            left: tray.left + parseFloat(trayStyle.borderLeftWidth) + parseFloat(trayStyle.paddingLeft),
            right: tray.right - parseFloat(trayStyle.borderRightWidth) - parseFloat(trayStyle.paddingRight),
          },
          group: { top: group.top, right: group.right, bottom: group.bottom },
          zoom: { top: zoom.top, left: zoom.left },
          rows: [...new Set(buttons.map((button) => Math.round(button.top)))],
          buttons,
        };
      });

      expect(layout.rows, `${width}px ${name} rows`).toHaveLength(rows);
      expect(layout.buttons).toHaveLength(7);
      for (const button of layout.buttons) {
        expect(button.width).toBeGreaterThanOrEqual(44);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(button.left).toBeGreaterThanOrEqual(layout.tray.left);
        expect(button.right).toBeLessThanOrEqual(layout.tray.right);
      }
      if (width <= 662) {
        expect(layout.zoom.top).toBeGreaterThanOrEqual(layout.group.bottom);
      } else {
        expect(Math.abs(layout.zoom.top - layout.group.top)).toBeLessThan(1);
        expect(layout.group.right).toBeLessThanOrEqual(layout.zoom.left);
      }
    }
  }
});
