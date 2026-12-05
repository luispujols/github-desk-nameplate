const { test, expect } = require("@playwright/test");
const { cell, openApp, press } = require("./helpers");

test("only filled dots can be selected and taps toggle groups", async ({ page }, testInfo) => {
  await openApp(page);
  await press(page.locator('.swatch[data-index="13"]'), testInfo);
  await press(cell(page, 3, 10), testInfo);
  await press(page.locator('.swatch[data-index="12"]'), testInfo);
  await press(cell(page, 3, 13), testInfo);
  await expect(page.locator("#select-mode")).toHaveAttribute("title", "Move elements");
  await press(page.locator("#select-mode"), testInfo);

  const blackDot = cell(page, 3, 10);
  const whiteDot = cell(page, 3, 13);
  await press(blackDot, testInfo);
  await expect(blackDot).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(1);

  await press(cell(page, 2, 10), testInfo);
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(0);

  await press(blackDot, testInfo);
  await press(whiteDot, testInfo);
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(2);
  await press(blackDot, testInfo);
  await expect(blackDot).not.toHaveAttribute("aria-pressed", "true");
  await expect(whiteDot).toHaveAttribute("aria-pressed", "true");
});

test("tapping Select on shows a brief Move elements tooltip", async ({ page }, testInfo) => {
  await openApp(page);
  const button = page.locator("#select-mode");
  const tipText = () =>
    button.evaluate((node) => getComputedStyle(node, "::after").content);

  await press(button, testInfo);
  await expect(button).toHaveClass(/show-tip/);
  expect(await tipText()).toBe('"Move elements"');
  await expect(button).not.toHaveClass(/show-tip/, { timeout: 3000 });

  await press(button, testInfo);
  await press(button, testInfo);
  await expect(button).toHaveClass(/show-tip/);
  await press(button, testInfo);
  await expect(button).not.toHaveClass(/show-tip/);

  await press(button, testInfo);
  await expect(button).toHaveClass(/show-tip/);
  await press(page.locator("#paint-bucket"), testInfo);
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(button).not.toHaveClass(/show-tip/);
});

test("Contribution Greens turns Select mode off and clears its cell states", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(cell(page, 3, 10), testInfo);

  await press(page.getByRole("button", { name: "Contribution greens" }), testInfo);

  await expect(page.locator("#select-mode")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "Contribution greens" })).toHaveAttribute("aria-pressed", "true");
  await expect(cell(page, 3, 10)).not.toHaveAttribute("aria-pressed", "true");
  await expect(cell(page, 3, 10)).not.toHaveClass(/\bselected\b/);
});

test("Paint bucket removes selection-only cell accessibility state", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(page.locator("#paint-bucket"), testInfo);

  await expect(page.locator("#select-mode")).toHaveAttribute("aria-pressed", "false");
  await expect(cell(page, 3, 10)).not.toHaveAttribute("aria-pressed", "false");
  await expect(cell(page, 3, 10)).toHaveAttribute("aria-label", "Row 4, column 11");
});

test("double-clicking a group preserves other selected groups", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(cell(page, 3, 13), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(cell(page, 3, 13), testInfo);
  await cell(page, 3, 10).dblclick();

  await expect(cell(page, 3, 10)).not.toHaveAttribute("aria-pressed", "true");
  await expect(cell(page, 3, 13)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(1);
});

test("moves a selected group, blocks at a neighbor, and undoes the move", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(cell(page, 3, 13), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(cell(page, 3, 10), testInfo);

  await press(page.locator("#shift-right"), testInfo);
  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 11)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 13)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 11)).toHaveAttribute("aria-pressed", "true");

  await press(page.locator("#shift-right"), testInfo);
  await expect(cell(page, 3, 11)).toHaveClass(/\bfilled\b/);
  await expect(page.locator("#selection-status")).toContainText("blocks it");

  await press(page.locator("#undo"), testInfo);
  await expect(cell(page, 3, 10)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 11)).not.toHaveClass(/\bfilled\b/);
});

test("moves multiple selected groups together without changing their gap", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(cell(page, 3, 15), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(cell(page, 3, 10), testInfo);
  await press(cell(page, 3, 15), testInfo);
  await press(page.locator("#shift-right"), testInfo);

  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 11)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 15)).not.toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 16)).toHaveClass(/\bfilled\b/);
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(2);
});

test("blocks movement past the plate edge", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 0), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(cell(page, 3, 0), testInfo);
  await press(page.locator("#shift-left"), testInfo);

  await expect(cell(page, 3, 0)).toHaveClass(/\bfilled\b/);
  await expect(page.locator("#selection-status")).toContainText("plate edge");
});

test("double-tapping typed text selects every dot group in the name", async ({ page }, testInfo) => {
  await openApp(page);
  const input = page.locator("#text-input");
  await input.fill("Mona");
  await input.press("Enter");
  const dots = page.locator(".nameplate-cell.filled");
  await expect(dots.first()).toBeVisible();
  const dotCount = await dots.count();

  await press(page.locator("#select-mode"), testInfo);
  const firstDot = dots.first();
  if (testInfo.project.name.startsWith("mobile")) {
    await firstDot.tap();
    await firstDot.tap();
  } else {
    await firstDot.dblclick();
  }
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(dotCount);
  await expect(page.locator("#selection-status")).toContainText("whole name");
});

test("moving a whole typed name preserves its range after reload", async ({ page }, testInfo) => {
  await openApp(page);
  const input = page.locator("#text-input");
  await input.fill("Mona");
  await input.press("Enter");
  const dots = page.locator(".nameplate-cell.filled");
  await expect(dots.first()).toBeVisible();
  const dotCount = await dots.count();

  await press(page.locator("#select-mode"), testInfo);
  const firstDot = dots.first();
  if (testInfo.project.name.startsWith("mobile")) {
    await firstDot.tap();
    await firstDot.tap();
  } else {
    await firstDot.dblclick();
  }
  const originalFirstColumn = Number(await dots.first().getAttribute("data-c"));
  await press(page.locator("#shift-right"), testInfo);
  await expect(dots.first()).toHaveAttribute(
    "data-c",
    String(originalFirstColumn + 1)
  );
  await page.reload();
  await press(page.locator("#select-mode"), testInfo);
  const movedFirstDot = page.locator(".nameplate-cell.filled").first();
  if (testInfo.project.name.startsWith("mobile")) {
    await movedFirstDot.tap();
    await movedFirstDot.tap();
  } else {
    await movedFirstDot.dblclick();
  }
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(dotCount);
});

test("manual edits disable whole-name selection", async ({ page }, testInfo) => {
  await openApp(page);
  const input = page.locator("#text-input");
  await input.fill("Mona");
  await input.press("Enter");
  const dots = page.locator(".nameplate-cell.filled");
  await expect(dots.first()).toBeVisible();
  const dotCount = await dots.count();
  await press(cell(page, 3, 45), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  const firstDot = dots.first();
  await press(firstDot, testInfo);

  const selectedCount = await page.locator(".nameplate-cell.selected").count();
  const firstColumn = Number(await firstDot.getAttribute("data-c"));
  const expectedGroupCount = await page.evaluate((column) => {
    const filledColumns = new Set(
      [...document.querySelectorAll(".nameplate-cell.filled")].map((node) =>
        Number(node.dataset.c)
      )
    );
    let start = column;
    let end = column;
    while (filledColumns.has(start - 1)) start--;
    while (filledColumns.has(end + 1)) end++;
    return [...document.querySelectorAll(".nameplate-cell.filled")].filter(
      (node) => {
        const col = Number(node.dataset.c);
        return col >= start && col <= end;
      }
    ).length;
  }, firstColumn);
  expect(selectedCount).toBe(expectedGroupCount);
  expect(expectedGroupCount).toBeLessThan(dotCount);
  await expect(page.locator("#selection-status")).not.toContainText("whole name");
});

test("dragging moves the selected group as one undoable action", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(cell(page, 3, 10), testInfo);

  const start = await cell(page, 3, 10).boundingBox();
  const target = await cell(page, 3, 13).boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, {
    steps: 8,
  });
  await page.mouse.up();

  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 13)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 13)).toHaveAttribute("aria-pressed", "true");
  await press(page.locator("#undo"), testInfo);
  await expect(cell(page, 3, 10)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 13)).not.toHaveClass(/\bfilled\b/);
});

test("touch dragging moves a selected group", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith("mobile"));
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await press(cell(page, 3, 10), testInfo);

  const start = await cell(page, 3, 10).boundingBox();
  const target = await cell(page, 3, 13).boundingBox();
  const startX = start.x + start.width / 2;
  const startY = start.y + start.height / 2;
  const endX = target.x + target.width / 2;
  const endY = target.y + target.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ id: 1, x: startX, y: startY }],
  });
  for (let step = 1; step <= 6; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          id: 1,
          x: startX + ((endX - startX) * step) / 6,
          y: startY + ((endY - startY) * step) / 6,
        },
      ],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });

  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 13)).toHaveClass(/\bfilled\b/);
});

test("keyboard users can add a second group while keeping the first selected", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(cell(page, 3, 13), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await page.locator("#stage").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Enter");

  await expect(cell(page, 3, 10)).toHaveAttribute("aria-pressed", "true");
  await expect(cell(page, 3, 13)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".nameplate-cell.selected")).toHaveCount(2);
});

test("arrow keys move the selected group and empty selections keep the old shift behavior", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await page.locator("#stage").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(cell(page, 3, 10)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ArrowRight");
  await expect(cell(page, 3, 11)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);

  await press(page.locator("#select-mode"), testInfo);
  await press(page.locator("#shift-left"), testInfo);
  await expect(cell(page, 3, 10)).toHaveClass(/\bfilled\b/);
});

test("each keyboard move is a separate undo step", async ({ page }, testInfo) => {
  await openApp(page);
  await press(cell(page, 3, 10), testInfo);
  await press(page.locator("#select-mode"), testInfo);
  await page.locator("#stage").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await press(page.locator("#undo"), testInfo);
  await expect(cell(page, 3, 11)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 12)).not.toHaveClass(/\bfilled\b/);
  await press(page.locator("#undo"), testInfo);
  await expect(cell(page, 3, 10)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 11)).not.toHaveClass(/\bfilled\b/);
});
