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

async function seedSharedUndoSnapshot(page) {
  return page.evaluate((key) => {
    const snapshot = JSON.parse(localStorage.getItem(key));
    snapshot.g = Array(7 * 52).fill(null);
    snapshot.g[2 * 52 + 2] = 3;
    snapshot.plate = "#ffffff";
    snapshot.logo = "#000000";
    snapshot.text = "previous";
    const serialized = JSON.stringify(snapshot);
    localStorage.setItem(`${key}-shared-undo`, serialized);
    return serialized;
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

test("a failed backup preserves the earlier undo snapshot", async ({ page }) => {
  await seedSavedDesign(page);
  const previousUndo = await seedSharedUndoSnapshot(page);
  await page.evaluate(() => sessionStorage.setItem("reject-backup", "yes"));
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "nameplate-planner-v2-shared-undo" &&
        sessionStorage.getItem("reject-backup") === "yes"
      ) {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });

  await page.goto("/?v=1&p=w&g=364.");
  await expect(page.locator("#undo")).toBeEnabled();
  expect(
    await page.evaluate((key) => localStorage.getItem(`${key}-shared-undo`), STORAGE_KEY)
  ).toBe(previousUndo);
  await page.locator("#undo").click();

  await expect(cell(page, 2, 2)).toHaveClass(/\bfilled\b/);
  await expect(page.locator("#text-input")).toHaveValue("previous");
});

test("a failed second shared import restores the earlier undo snapshot", async ({
  page,
}) => {
  await seedSavedDesign(page);
  await page.goto(`/?v=1&p=w&g=${SHARE_GRID}`);
  const previousUndo = await page.evaluate((key) =>
    localStorage.getItem(`${key}-shared-undo`), STORAGE_KEY
  );
  const currentDesign = await page.evaluate((key) =>
    localStorage.getItem(key), STORAGE_KEY
  );

  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "nameplate-planner-v2" &&
        sessionStorage.getItem("reject-shared-save") === "yes"
      ) {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });
  await page.evaluate(() =>
    sessionStorage.setItem("reject-shared-save", "yes")
  );
  await page.goto("/?v=1&p=k&g=364.");

  await expect(cell(page, 3, 10)).toHaveClass(/\bfilled\b/);
  await expect(page.locator("#undo")).toBeEnabled();
  expect(new URL(page.url()).searchParams.get("g")).toBe("364.");
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBe(
    currentDesign
  );
  expect(
    await page.evaluate((key) => localStorage.getItem(`${key}-shared-undo`), STORAGE_KEY)
  ).toBe(previousUndo);
  await page.locator("#undo").click();

  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
  await expect(cell(page, 3, 10)).not.toHaveClass(/\bfilled\b/);
  await expect(page.locator("#text-input")).toHaveValue("old");
});

test("a failed backup leaves the saved design and link intact", async ({ page }) => {
  await seedSavedDesign(page);
  await page.evaluate(() => sessionStorage.setItem("reject-backup", "yes"));
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (
        key === "nameplate-planner-v2-shared-undo" &&
        sessionStorage.getItem("reject-backup") === "yes"
      ) {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });

  await page.goto("/?v=1&p=w&g=364.");
  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
  await expect(page.locator(".nameplate")).toHaveCSS(
    "--nameplate-plate-color",
    "#000000"
  );
  await expect(page.locator("#text-input")).toHaveValue("old");
  await expect(page.getByRole("status")).toHaveText(
    "Could not open shared design. Check browser storage, then reload."
  );
  expect(new URL(page.url()).searchParams.get("g")).toBe("364.");

  await page.reload();
  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).g[53], STORAGE_KEY)
  ).toBe(2);

  await page.evaluate(() => sessionStorage.removeItem("reject-backup"));
  await page.reload();
  await expect(page.locator(".nameplate-cell.filled")).toHaveCount(0);
  await expect(page.locator(".nameplate")).toHaveCSS(
    "--nameplate-plate-color",
    "#ffffff"
  );
  expect(new URL(page.url()).searchParams.has("g")).toBe(false);
  await page.locator("#undo").click();
  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
});

test("a failed shared design save leaves the saved design and link intact", async ({
  page,
}) => {
  await seedSavedDesign(page);
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "nameplate-planner-v2") {
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      }
      return setItem.call(this, key, value);
    };
  });

  await page.goto("/?v=1&p=w&g=364.");
  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
  await expect(page.getByRole("status")).toHaveText(
    "Could not open shared design. Check browser storage, then reload."
  );
  expect(new URL(page.url()).searchParams.get("g")).toBe("364.");
  await page.reload();
  await expect(cell(page, 1, 1)).toHaveClass(/\bfilled\b/);
});

test("the share status stays accessible when empty and announces copy failure", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new DOMException("Clipboard denied", "NotAllowedError");
        },
      },
    });
  });
  await openApp(page);
  const status = page.getByRole("status");
  await expect(status).toHaveAttribute("aria-live", "polite");
  await expect(status).toHaveText("");
  await expect(status).toHaveCSS("opacity", "0");

  await page.locator("#share-design").click();
  await expect(status).toHaveText(
    "Could not copy link. Check clipboard permissions."
  );
  await expect(status).toHaveCSS("opacity", "1");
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
