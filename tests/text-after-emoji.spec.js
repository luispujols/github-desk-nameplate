const { test, expect } = require("@playwright/test");
const { press, cell, openApp, STORAGE_KEY } = require("./helpers");

async function filledColumns(page) {
  return page.$$eval(".nameplate-cell.filled", (cells) =>
    [...new Set(cells.map((c) => Number(c.dataset.c)))].sort((a, b) => a - b)
  );
}

async function emojiCells(page) {
  return page.$$eval(".nameplate-cell.filled", (cells) =>
    cells.map((c) => `${c.dataset.r},${c.dataset.c}`)
  );
}

test("typing a name keeps an emoji and writes the name after it", async ({ page }, testInfo) => {
  await openApp(page);
  await press(page.locator('.shape-btn[data-shape="heart"]'), testInfo);
  const heart = await emojiCells(page);
  const heartRight = Math.max(...(await filledColumns(page)));

  const input = page.locator("#text-input");
  await input.fill("Al");
  await input.press("Enter");

  const after = await emojiCells(page);
  for (const key of heart) expect(after).toContain(key);
  const nameColumns = (await filledColumns(page)).filter((c) => c > heartRight);
  expect(nameColumns.length).toBeGreaterThan(0);
  expect(Math.min(...nameColumns)).toBe(heartRight + 2);

  // Editing the name replaces the old letters instead of stacking copies.
  await input.fill("A");
  await input.press("Enter");
  const shorter = await emojiCells(page);
  for (const key of heart) expect(shorter).toContain(key);
  const shorterName = (await filledColumns(page)).filter((c) => c > heartRight);
  expect(Math.min(...shorterName)).toBe(heartRight + 2);
  expect(Math.max(...shorterName)).toBeLessThan(Math.max(...nameColumns));

  // After a reload, editing the name still keeps the emoji and replaces the word.
  await page.reload();
  await expect(cell(page, heart[0].split(",")[0], heart[0].split(",")[1])).toHaveClass(/\bfilled\b/);
  await page.locator("#text-input").fill("Al");
  await page.locator("#text-input").press("Enter");
  expect((await emojiCells(page)).sort()).toEqual(after.sort());

  // Undo restores the previous word without losing the emoji.
  await press(page.locator("#undo"), testInfo);
  expect((await emojiCells(page)).sort()).toEqual(shorter.sort());
});

test("typing a name on an empty plate still starts at the left edge", async ({ page }) => {
  await openApp(page);
  const input = page.locator("#text-input");
  await input.fill("Al");
  await input.press("Enter");
  expect(Math.min(...(await filledColumns(page)))).toBe(0);
});

test("deleting a letter dot with the keyboard releases it from the name", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "keyboard editing is desktop only");
  await openApp(page);
  const input = page.locator("#text-input");
  await input.fill("A");
  await input.press("Enter");
  await input.blur();

  const [row, col] = await page.$eval(".nameplate-cell.filled", (c) => [
    Number(c.dataset.r),
    Number(c.dataset.c),
  ]);
  await page.keyboard.press("ArrowRight"); // starts the cursor at 0,0
  for (let i = 0; i < row; i++) await page.keyboard.press("ArrowDown");
  for (let i = 0; i < col; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Delete");
  await expect(cell(page, row, col)).not.toHaveClass(/\bfilled\b/);

  // The deleted dot must no longer belong to the name, or retyping would later
  // erase whatever emoji dot ends up in that spot.
  const owned = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)).textCells,
    STORAGE_KEY
  );
  expect(owned).not.toContain(row * 52 + col);
  expect(owned.length).toBeGreaterThan(0);
});

async function dropTextCells(page) {
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    delete data.textCells;
    localStorage.setItem(key, JSON.stringify(data));
  }, STORAGE_KEY);
}

test("editing a name from an older save replaces the saved letters", async ({ page }) => {
  await openApp(page);
  const input = page.locator("#text-input");
  await input.fill("A");
  await input.press("Enter");
  const onlyA = await emojiCells(page);
  await input.fill("Al");
  await input.press("Enter");

  // Saves made before this change have no textCells.
  await dropTextCells(page);
  await page.reload();
  await page.locator("#text-input").fill("A");
  await page.locator("#text-input").press("Enter");
  expect((await emojiCells(page)).sort()).toEqual(onlyA.sort());
});

test("an older save keeps drawings that no longer match its text", async ({ page }, testInfo) => {
  await openApp(page);
  await press(page.locator('.shape-btn[data-shape="heart"]'), testInfo);
  const heart = await emojiCells(page);

  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key));
    data.text = "Al";
    localStorage.setItem(key, JSON.stringify(data));
  }, STORAGE_KEY);
  await dropTextCells(page);
  await page.reload();
  await page.locator("#text-input").fill("B");
  await page.locator("#text-input").press("Enter");
  const after = await emojiCells(page);
  for (const key of heart) expect(after).toContain(key);
});

test("undoing a shared link restores an older save's name as editable", async ({ page }) => {
  await openApp(page);
  const input = page.locator("#text-input");
  await input.fill("A");
  await input.press("Enter");
  const onlyA = await emojiCells(page);
  await input.fill("Al");
  await input.press("Enter");
  await dropTextCells(page);

  await page.goto("/?v=1&p=w&g=166.i197.");
  await page.reload();
  await page.locator("#undo").click();
  await expect(page.locator("#text-input")).toHaveValue("Al");
  await page.locator("#text-input").fill("A");
  await page.locator("#text-input").press("Enter");
  expect((await emojiCells(page)).sort()).toEqual(onlyA.sort());
});
