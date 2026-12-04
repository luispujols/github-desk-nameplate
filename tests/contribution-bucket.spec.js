const { test, expect } = require("@playwright/test");
const { openApp, press, cell } = require("./helpers");

const greens = [
  "rgb(97, 198, 128)",
  "rgb(0, 174, 66)",
  "rgb(63, 142, 67)",
];

test("Contribution mode randomizes a filled connected region and undo restores it", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    const values = [0.01, 0.34, 0.68];
    let index = 0;
    Math.random = () => values[index++ % values.length];
  });
  await openApp(page);

  const cells = [[1, 1], [2, 2], [3, 3]].map(([row, column]) =>
    cell(page, row, column)
  );
  await press(page.locator('.swatch[data-index="1"]'), testInfo);
  for (const spot of cells) await press(spot, testInfo);

  const contribution = page.locator(".contribution-swatch");
  await press(contribution, testInfo);
  await expect(contribution).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#paint-bucket")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await press(cells[0], testInfo);
  for (let index = 0; index < cells.length; index += 1) {
    await expect(cells[index]).toHaveCSS("background-color", greens[index]);
  }

  const firstPattern = await Promise.all(
    cells.map((spot) =>
      spot.evaluate((element) => getComputedStyle(element).backgroundColor)
    )
  );
  await press(page.locator("#undo"), testInfo);
  for (const spot of cells) {
    await expect(spot).toHaveCSS("background-color", "rgb(193, 46, 31)");
  }
  await press(page.locator("#redo"), testInfo);
  for (let index = 0; index < cells.length; index += 1) {
    await expect(cells[index]).toHaveCSS(
      "background-color",
      firstPattern[index]
    );
  }

  await press(cells[0], testInfo);
  const afterFill = await Promise.all(
    cells.map((spot) =>
      spot.evaluate((element) => getComputedStyle(element).backgroundColor)
    )
  );
  expect(afterFill.every((color) => greens.includes(color))).toBe(true);
  for (let index = 0; index < cells.length; index += 1) {
    expect(afterFill[index]).not.toBe(firstPattern[index]);
  }
  await press(page.locator("#undo"), testInfo);
  for (let index = 0; index < cells.length; index += 1) {
    await expect(cells[index]).toHaveCSS(
      "background-color",
      firstPattern[index]
    );
  }
  await press(page.locator("#redo"), testInfo);

  await page.reload();
  await expect(contribution).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#paint-bucket")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  for (let index = 0; index < cells.length; index += 1) {
    await expect(cells[index]).toHaveCSS("background-color", afterFill[index]);
  }
});

test("Contribution mode fills only a four-connected empty area", async ({
  page,
}, testInfo) => {
  await openApp(page);
  await press(page.locator('.swatch[data-index="1"]'), testInfo);
  const border = [];
  for (let column = 3; column <= 4; column += 1) {
    border.push(cell(page, 2, column), cell(page, 4, column));
  }
  border.push(cell(page, 4, 2), cell(page, 3, 2), cell(page, 3, 4));
  for (const spot of border) await press(spot, testInfo);

  await press(page.locator(".contribution-swatch"), testInfo);
  const center = cell(page, 3, 3);
  await press(center, testInfo);

  await expect(center).toHaveClass(/\bfilled\b/);
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(8);
  for (const spot of border) {
    await expect(spot).toHaveCSS("background-color", "rgb(193, 46, 31)");
  }
  await expect(cell(page, 2, 1)).not.toHaveClass(/\bfilled\b/);

  const centerColor = await center.evaluate(
    (element) => getComputedStyle(element).backgroundColor
  );
  await press(cell(page, 0, 0), testInfo);
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(7 * 52);
  await expect(center).toHaveCSS("background-color", centerColor);
  for (const spot of border) {
    await expect(spot).toHaveCSS("background-color", "rgb(193, 46, 31)");
  }
});

test("turning off the bucket clears Contribution mode", async ({ page }, testInfo) => {
  await openApp(page);
  await press(page.locator(".contribution-swatch"), testInfo);
  await expect(page.locator(".contribution-swatch")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await press(page.locator("#paint-bucket"), testInfo);
  await expect(page.locator("#paint-bucket")).toHaveAttribute(
    "aria-pressed",
    "false"
  );
  await expect(page.locator(".contribution-swatch")).toHaveAttribute(
    "aria-pressed",
    "false"
  );

  await press(cell(page, 1, 1), testInfo);
  await expect(cell(page, 1, 1)).toHaveCSS("background-color", "rgb(245, 90, 116)");
  await expect(cell(page, 1, 2)).not.toHaveClass(/\bfilled\b/);

  if (testInfo.project.name.startsWith("mobile")) {
    await press(page.locator(".contribution-swatch"), testInfo);
    await press(page.locator("#draw-mode"), testInfo);
    await expect(page.locator(".contribution-swatch")).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    await expect(page.locator("#paint-bucket")).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  }
});

test("opening a shared design turns off Contribution mode only after a successful import", async ({
  page,
}, testInfo) => {
  await openApp(page);
  await press(page.locator(".contribution-swatch"), testInfo);

  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "nameplate-planner-v2-shared-undo" &&
          sessionStorage.getItem("reject-shared-import") === "yes") {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });
  await page.evaluate(() => sessionStorage.setItem("reject-shared-import", "yes"));
  await page.goto("/?v=1&p=k&g=364.");
  await expect(page.locator(".contribution-swatch")).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(page.locator("#paint-bucket")).toHaveAttribute("aria-pressed", "true");

  await page.evaluate(() => sessionStorage.removeItem("reject-shared-import"));
  await page.reload();
  await expect(page.locator(".contribution-swatch")).toHaveAttribute(
    "aria-pressed",
    "false"
  );
  await expect(page.locator("#paint-bucket")).toHaveAttribute("aria-pressed", "false");
  await press(cell(page, 0, 0), testInfo);
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(1);
});

test("Contribution swatch supports keyboard activation and stays tappable in both mobile orientations", async ({
  page,
}, testInfo) => {
  await openApp(page);
  const contribution = page.locator(".contribution-swatch");
  await contribution.focus();
  await page.keyboard.press("Enter");
  await expect(contribution).toHaveAttribute("aria-pressed", "true");
  await expect(
    await contribution
      .locator(".contribution-mark span")
      .evaluateAll((dots) =>
        dots.map((dot) => getComputedStyle(dot).backgroundColor)
      )
  ).toEqual([greens[0], greens[1], greens[2], greens[0]]);

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    const paletteBounds = await page.locator(".swatch").evaluateAll((swatches) =>
      swatches.map((swatch) => {
        const bounds = swatch.getBoundingClientRect();
        return {
          x: bounds.x,
          right: bounds.right,
          row: swatch.parentElement.offsetTop,
          width: bounds.width,
          height: bounds.height,
        };
      })
    );
    expect(paletteBounds).toHaveLength(15);
    const rows = new Set(paletteBounds.map((bounds) => bounds.row));
    expect(rows.size).toBeLessThanOrEqual(3);
    for (const bounds of paletteBounds) {
      expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(viewport.width);
    }
  }

  await press(contribution, testInfo);
  await expect(contribution).toHaveAttribute("aria-pressed", "false");
});
