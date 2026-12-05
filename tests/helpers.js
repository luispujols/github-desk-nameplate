const { expect } = require("@playwright/test");

const STORAGE_KEY = "nameplate-planner-v2";
const ZOOM_HINT_KEY = "nameplate-zoom-hint-seen";

function isMobile(testInfo) {
  return testInfo.project.name.startsWith("mobile");
}

function orientationDefaultZoom(testInfo) {
  return testInfo.project.name === "mobile-portrait" ? "200%" : "100%";
}

// Tap on touch projects so the real mobile code path runs; click elsewhere.
async function press(locator, testInfo) {
  if (isMobile(testInfo)) await locator.tap();
  else await locator.click();
}

function cell(page, row, col) {
  return page.locator(`.nameplate-cell[data-r="${row}"][data-c="${col}"]`);
}

// Replace window.confirm with a fixed answer and count how often it is asked.
async function stubConfirm(page, answer) {
  await page.evaluate((value) => {
    window.confirmCalls = 0;
    window.confirmMessages = [];
    window.confirm = (message) => {
      window.confirmCalls += 1;
      window.confirmMessages.push(message);
      return value;
    };
  }, answer);
}

async function openApp(page) {
  await page.goto("/");
  await expect(page.locator(".nameplate-cell")).toHaveCount(7 * 52);
}

module.exports = {
  STORAGE_KEY,
  ZOOM_HINT_KEY,
  isMobile,
  orientationDefaultZoom,
  press,
  cell,
  openApp,
  stubConfirm,
};
