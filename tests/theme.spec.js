const { test, expect } = require("@playwright/test");
const { press, cell, openApp } = require("./helpers");

const THEME_KEY = "nameplate-theme-v1";

function contrastRatio(first, second) {
  const luminance = (color) => {
    const channels = color.match(/\d+/g).slice(0, 3).map((value) => {
      const channel = Number(value) / 255;
      return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

test("the default theme appears before app startup and preserves saved choices", async ({ page }, testInfo) => {
  await page.route("**/app.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" })
  );
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-bench", "mat");
  await expect(root).toHaveAttribute("data-holiday", "");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0a241b");
  await expect(page.locator("#theme-toggle")).toHaveAttribute(
    "aria-label",
    "Theme: Cutting mat, holiday decorations on"
  );

  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ bench: "blueprint", holiday: false }));
  }, THEME_KEY);
  await page.reload();
  await expect(root).toHaveAttribute("data-bench", "blueprint");
  await expect(root).not.toHaveAttribute("data-holiday", /.*/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0040a7");

  await page.evaluate((key) => {
    localStorage.setItem(key, JSON.stringify({ bench: "", holiday: false }));
  }, THEME_KEY);
  await page.reload();
  await expect(root).not.toHaveAttribute("data-bench", /.*/);
  await expect(root).not.toHaveAttribute("data-holiday", /.*/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#f5f6f8");

  await page.unroute("**/app.js");
  await page.reload();
  await expect(page.locator("#theme-toggle")).toHaveAttribute("aria-label", "Theme: Original");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#f5f6f8");
  await press(page.locator("#theme-toggle"), testInfo);
  await expect(page.locator('[data-theme-bench=""]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#holiday-toggle")).toHaveAttribute("aria-checked", "false");
});

test("theme menu switches bench and holiday decorations and remembers them", async ({ page }, testInfo) => {
  await openApp(page);
  const root = page.locator("html");
  const toggle = page.locator("#theme-toggle");
  const menu = page.locator("#theme-menu");

  await expect(root).toHaveAttribute("data-bench", "mat");
  await expect(root).toHaveAttribute("data-holiday", "");
  await expect(menu).toBeHidden();

  await press(toggle, testInfo);
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(menu.locator('[data-theme-bench="mat"]')).toHaveAttribute("aria-pressed", "true");

  await press(menu.getByRole("button", { name: "Blueprint" }), testInfo);
  await expect(root).toHaveAttribute("data-bench", "blueprint");
  await expect(menu.getByRole("button", { name: "Blueprint" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0040a7");

  const holiday = menu.getByRole("switch", { name: "Holiday decorations" });
  await press(holiday, testInfo);
  await expect(root).not.toHaveAttribute("data-holiday", /.*/);
  await expect(holiday).toHaveAttribute("aria-checked", "false");
  await expect(toggle).toHaveAttribute("aria-label", "Theme: Blueprint");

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
  await expect(root).toHaveAttribute("data-bench", "blueprint");
  await expect(root).not.toHaveAttribute("data-holiday", /.*/);
  expect(JSON.parse(await page.evaluate((key) => localStorage.getItem(key), THEME_KEY))).toEqual({
    bench: "blueprint",
    holiday: false,
  });

  await press(toggle, testInfo);
  await press(menu.getByRole("button", { name: "Original" }), testInfo);
  await press(holiday, testInfo);
  await expect(root).not.toHaveAttribute("data-bench", /.*/);
  await expect(root).toHaveAttribute("data-holiday", "");
});

test("holiday lights cast colored glows on the Original theme", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ bench: "", holiday: true }));
  }, THEME_KEY);
  await openApp(page);
  await expect(page.locator("html")).not.toHaveAttribute("data-bench", /.*/);
  await expect(page.locator("html")).toHaveAttribute("data-holiday", "");

  const { background, glows, lights } = await page.evaluate(async () => {
    const style = getComputedStyle(document.body, "::after");
    const source = style.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/);
    if (!source) throw new Error("Holiday string lights are missing");
    const response = await fetch(source[1]);
    if (!response.ok) throw new Error("Could not load holiday string lights");
    const svg = await response.text();
    const staticSvg = svg.replace("</style>", ".halo { animation: none !important; }</style>");
    if (staticSvg === svg) throw new Error("Could not freeze the holiday light animation");
    const imageUrl = URL.createObjectURL(new Blob([staticSvg], { type: "image/svg+xml" }));
    try {
      const image = new Image();
      image.src = imageUrl;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 160;
      canvas.height = 44;
      const context = canvas.getContext("2d");
      context.fillStyle = getComputedStyle(document.body).backgroundColor;
      context.fillRect(0, 0, canvas.width, canvas.height);
      const background = [...context.getImageData(0, 0, 1, 1).data];
      context.drawImage(image, 0, 0);
      return {
        background,
        lights: {
          display: style.display,
          visibility: style.visibility,
          opacity: Number(style.opacity),
          height: parseFloat(style.height),
        },
        glows: Object.fromEntries(
          [["red", 26, 22], ["yellow", 66, 27], ["green", 106, 27], ["blue", 146, 22]]
            .map(([name, x, y]) => [name, [...context.getImageData(x, y, 1, 1).data]])
        ),
      };
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  });

  expect(lights.display).not.toBe("none");
  expect(lights.visibility).toBe("visible");
  expect(lights.opacity).toBeGreaterThan(0);
  expect(lights.height).toBeGreaterThan(0);
  const change = (color, channel) => glows[color][channel] - background[channel];
  expect(change("red", 0)).toBeGreaterThan(change("red", 1) + 15);
  expect(change("red", 0)).toBeGreaterThan(change("red", 2) + 15);
  expect(change("yellow", 0)).toBeGreaterThan(change("yellow", 2) + 15);
  expect(change("yellow", 1)).toBeGreaterThan(change("yellow", 2) + 15);
  expect(change("green", 1)).toBeGreaterThan(change("green", 0) + 15);
  expect(change("green", 1)).toBeGreaterThan(change("green", 2) + 15);
  expect(change("blue", 2)).toBeGreaterThan(change("blue", 0) + 15);
  expect(change("blue", 2)).toBeGreaterThan(change("blue", 1) + 8);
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
  await expect(page.locator("#share-design")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.locator("#clear-all")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#share-design")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(toggle).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#theme-menu")).toBeVisible();
  await expect(page.locator('[data-theme-bench="mat"]')).toBeFocused();

  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-theme-bench="blueprint"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-bench", "blueprint");

  // Tab moves through the menu without changing the dot color.
  const activeSwatch = await page.locator('.swatch[aria-pressed="true"]').getAttribute("data-index");
  await page.keyboard.press("Tab");
  await expect(page.locator('[data-theme-bench="mat"]')).toBeFocused();
  await expect(page.locator('.swatch[aria-pressed="true"]')).toHaveAttribute("data-index", activeSwatch);

  await page.keyboard.press("Escape");
  await expect(page.locator("#theme-menu")).toBeHidden();
  await expect(toggle).toBeFocused();

  const bucket = page.locator("#paint-bucket");
  for (let i = 0; i < 64 && !(await bucket.evaluate((node) => node === document.activeElement)); i += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(bucket).toBeFocused();
  await page.keyboard.press("Space");
  await expect(bucket).toHaveAttribute("aria-pressed", "true");
});

test("paint bucket stays visible when active on each workbench theme", async ({ page }, testInfo) => {
  await openApp(page);
  const toggle = page.locator("#theme-toggle");
  const bucket = page.locator("#paint-bucket");
  const colors = () => bucket.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, foreground: style.color };
  });

  for (const name of ["Blueprint", "Cutting mat"]) {
    await press(toggle, testInfo);
    await press(page.getByRole("button", { name, exact: true }), testInfo);
    await press(toggle, testInfo);
    const inactive = await colors();

    await press(bucket, testInfo);
    await expect(bucket).toHaveAttribute("aria-pressed", "true");
    if (testInfo.project.name === "desktop") await page.mouse.move(0, 0);
    const active = await colors();
    expect(active.background).not.toBe(inactive.background);
    expect(contrastRatio(active.foreground, active.background)).toBeGreaterThanOrEqual(3);

    if (testInfo.project.name === "desktop") {
      await bucket.hover();
      expect(await colors()).toEqual(active);
    }
    await press(bucket, testInfo);
  }
});

test("modified shortcuts work while the theme picker has focus", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "keyboard flow is desktop only");
  await openApp(page);
  const spot = cell(page, 2, 5);
  await spot.click();
  await expect(spot).toHaveClass(/\bfilled\b/);

  await page.locator("#theme-toggle").click();
  const selected = page.locator('[data-theme-bench="mat"]');
  await expect(selected).toBeFocused();

  await page.keyboard.press("Control+z");
  await expect(spot).not.toHaveClass(/\bfilled\b/);
  await page.keyboard.press("Control+y");
  await expect(spot).toHaveClass(/\bfilled\b/);
  await page.keyboard.press("Meta+z");
  await expect(spot).not.toHaveClass(/\bfilled\b/);
  await page.keyboard.press("Meta+Shift+z");
  await expect(spot).toHaveClass(/\bfilled\b/);
  await expect(page.locator("#theme-menu")).toBeVisible();
  await expect(selected).toBeFocused();

  await page.keyboard.press("End");
  const holiday = page.locator("#holiday-toggle");
  await expect(holiday).toBeFocused();
  for (const modifier of ["altKey", "ctrlKey", "metaKey"]) {
    const result = await holiday.evaluate((element, key) => {
      const event = new KeyboardEvent("keydown", {
        key: "Home",
        [key]: true,
        bubbles: true,
        cancelable: true,
      });
      element.dispatchEvent(event);
      return { prevented: event.defaultPrevented, stillFocused: document.activeElement === element };
    }, modifier);
    expect(result).toEqual({ prevented: false, stillFocused: true });
  }
});

test("selected theme has a visible contrasting keyboard focus outline", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "keyboard flow is desktop only");
  await openApp(page);
  await page.keyboard.press("h");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");

  for (const [index, bench] of ["", "blueprint", "mat"].entries()) {
    if (index) {
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
    }
    const option = page.locator(`[data-theme-bench="${bench}"]`);
    await expect(option).toBeFocused();
    await expect(option).toHaveAttribute("aria-pressed", "true");
    const style = await option.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        background: computed.backgroundColor,
        outline: computed.outlineColor,
        outlineStyle: computed.outlineStyle,
        outlineWidth: parseFloat(computed.outlineWidth),
      };
    });
    expect(style.outlineStyle).toBe("solid");
    expect(style.outlineWidth).toBeGreaterThanOrEqual(2);
    expect(contrastRatio(style.outline, style.background)).toBeGreaterThanOrEqual(3);
  }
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

test("short landscape keeps the menu scrollable inside the viewport", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-landscape", "uses a short touch viewport");
  await page.setViewportSize({ width: 667, height: 250 });
  await openApp(page);
  await page.evaluate(() => window.scrollTo(0, 20));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(20);
  const toggle = await page.locator("#theme-toggle").boundingBox();
  await page.touchscreen.tap(toggle.x + toggle.width / 2, toggle.y + toggle.height / 2);
  const menu = page.locator("#theme-menu");
  const holiday = page.locator("#holiday-toggle");
  await expect(menu).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(20);

  const dimensions = async () => menu.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      bottom: rect.bottom,
      viewportHeight: window.innerHeight,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
      overflowY: getComputedStyle(element).overflowY,
    };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => {
    const current = await dimensions();
    return current.bottom - current.viewportHeight;
  }).toBeLessThanOrEqual(0);
  const initialPageScroll = await page.evaluate(() => window.scrollY);
  const size = await dimensions();
  expect(size.bottom).toBeLessThanOrEqual(size.viewportHeight);
  expect(size.scrollHeight).toBeGreaterThan(size.clientHeight);
  expect(size.overflowY).toBe("auto");

  await menu.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  const hitArea = await holiday.evaluate((element) => {
    const option = element.getBoundingClientRect();
    const menu = element.parentElement.getBoundingClientRect();
    return { top: option.top, bottom: option.bottom, height: option.height, menuTop: menu.top, menuBottom: menu.bottom };
  });
  expect(hitArea.height).toBeGreaterThanOrEqual(44);
  expect(hitArea.top).toBeGreaterThanOrEqual(hitArea.menuTop);
  expect(hitArea.bottom).toBeLessThanOrEqual(hitArea.menuBottom);
  await holiday.tap();
  await expect(holiday).toHaveAttribute("aria-checked", "false");
  expect(await page.evaluate(() => window.scrollY)).toBe(initialPageScroll);

  await page.setViewportSize({ width: 667, height: 220 });
  await expect.poll(async () => {
    const current = await dimensions();
    return current.bottom - current.viewportHeight;
  }).toBeLessThanOrEqual(0);
});
