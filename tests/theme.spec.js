const { test, expect } = require("@playwright/test");
const { press, openApp } = require("./helpers");

const THEME_KEY = "nameplate-theme-v1";

test("theme menu switches bench and holiday decorations and remembers them", async ({ page }, testInfo) => {
  await openApp(page);
  const root = page.locator("html");
  const toggle = page.locator("#theme-toggle");
  const menu = page.locator("#theme-menu");

  await expect(root).not.toHaveAttribute("data-bench", /.*/);
  await expect(menu).toBeHidden();

  await press(toggle, testInfo);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(menu.locator('[data-theme-bench=""]')).toHaveAttribute("aria-pressed", "true");

  await press(menu.getByRole("button", { name: "Cutting mat" }), testInfo);
  await expect(root).toHaveAttribute("data-bench", "mat");
  await expect(menu.getByRole("button", { name: "Cutting mat" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0a241b");

  const holiday = menu.getByRole("switch", { name: "Holiday decorations" });
  await press(holiday, testInfo);
  await expect(root).toHaveAttribute("data-holiday", "");
  await expect(holiday).toHaveAttribute("aria-checked", "true");
  await expect(toggle).toHaveAttribute("aria-label", "Theme: Cutting mat, holiday decorations on");

  // Tapping outside closes the menu; decorations then never block a control.
  await press(page.locator(".nameplate-cell").first(), testInfo);
  await expect(menu).toBeHidden();
  const blocked = await page.evaluate(() =>
    [...document.querySelectorAll(".toolbar button, .app-header button")]
      .filter((node) => {
        const r = node.getBoundingClientRect();
        if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) return false;
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return top !== node && !node.contains(top);
      })
      .map((node) => node.id || node.className)
  );
  expect(blocked).toEqual([]);

  await page.reload();
  await expect(root).toHaveAttribute("data-bench", "mat");
  await expect(root).toHaveAttribute("data-holiday", "");
  expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY))).toEqual({
    bench: "mat",
    holiday: true,
  });

  await press(toggle, testInfo);
  await press(menu.getByRole("button", { name: "Original" }), testInfo);
  await expect(root).not.toHaveAttribute("data-bench", /.*/);
  await expect(root).toHaveAttribute("data-holiday", "");
});

test("theme menu works from the keyboard", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "keyboard flow is desktop only");
  await openApp(page);
  const toggle = page.locator("#theme-toggle");
  // T still selects Bright Green; it is not the theme shortcut.
  await page.keyboard.press("t");
  await expect(page.locator('.swatch[data-index="4"]')).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).not.toBeFocused();

  // H reaches the Theme button, and Tab moves normally within the header.
  await page.keyboard.press("h");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#clear-all")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#theme-menu")).toBeVisible();
  await expect(page.locator('[data-theme-bench=""]')).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-theme-bench="blueprint"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-bench", "blueprint");

  // Tab moves through the menu instead of cycling the dot color.
  const activeSwatch = await page.locator('.swatch[aria-pressed="true"]').getAttribute("data-index");
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-theme-bench="mat"]')).toBeFocused();
  await expect(page.locator('.swatch[aria-pressed="true"]')).toHaveAttribute("data-index", activeSwatch);

  await page.keyboard.press("Escape");
  await expect(page.locator("#theme-menu")).toBeHidden();
  await expect(toggle).toBeFocused();
});

test("theme menu fits on screen with tappable options", async ({ page }, testInfo) => {
  await openApp(page);
  await press(page.locator("#theme-toggle"), testInfo);
  const boxes = await page.evaluate(() => {
    const menu = document.getElementById("theme-menu").getBoundingClientRect();
    return {
      menu: { left: menu.left, right: menu.right, bottom: menu.bottom },
      viewport: { width: innerWidth, height: innerHeight },
      small: [...document.querySelectorAll(".theme-option, #theme-toggle")]
        .map((node) => node.getBoundingClientRect())
        .filter((r) => r.height < 44 || r.width < 44).length,
    };
  });
  expect(boxes.small).toBe(0);
  expect(boxes.menu.left).toBeGreaterThanOrEqual(0);
  expect(boxes.menu.right).toBeLessThanOrEqual(boxes.viewport.width);
  expect(boxes.menu.bottom).toBeLessThanOrEqual(boxes.viewport.height);
});
