import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cbp-svg")).toHaveCount(5);
});

async function captureGalleryScreenshot(page, testInfo) {
  const size = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.scrollHeight
  }));
  await page.setViewportSize(size);
  await page.screenshot({
    path: testInfo.outputPath("demo-gallery.png"),
    scale: "css"
  });
}

test("renders the gallery and captures a full-page artifact", async ({ page }, testInfo) => {
  await expect(page.locator('[data-chart-id="category"] .cbp-box')).toHaveCount(4);
  await expect(page.locator('[data-chart-id="grouped"] .cbp-box')).toHaveCount(9);
  await expect(page.locator('[data-chart-id="raw"] .cbp-raw-point')).toHaveCount(109);
  await expect(page.locator('[data-chart-id="horizontal"] .cbp-box')).toHaveCount(4);
  expect(await page.locator('[data-chart-id="outliers"] .cbp-outlier').count()).toBeGreaterThanOrEqual(3);
  await expect(page.locator('[data-chart-id="states"] .cbp-state')).toHaveCount(3);

  await captureGalleryScreenshot(page, testInfo);
});

test("shows safe tooltips for boxes and outliers", async ({ page }) => {
  await page.locator('[data-chart-id="grouped"] .cbp-box').first().hover();
  const tooltip = page.locator('[data-chart-id="grouped"] .cbp-tooltip');
  await expect(tooltip).toHaveAttribute("data-visible", "true");
  await expect(tooltip).toContainText(/Priority|Median|Whiskers/);

  await page.locator('[data-chart-id="outliers"] .cbp-outlier').first().hover();
  await expect(page.locator('[data-chart-id="outliers"] .cbp-tooltip')).toContainText("Outlier");
});

test("toggles legend series and keeps keyboard exploration working", async ({ page }) => {
  await expect(page.locator('[data-chart-id="grouped"] .cbp-box[data-series-id="West"]')).toHaveCount(3);
  const button = page.locator('[data-chart-id="grouped"] .cbp-legend-item[data-series-id="West"]');
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator('[data-chart-id="grouped"] .cbp-box[data-series-id="West"]')).toHaveCount(0);

  await page.locator('[data-chart-id="raw"] .cbp-root').focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-chart-id="raw"] .cbp-tooltip')).toHaveAttribute("data-visible", "true");
});

test("supports theme switching and persists the choice", async ({ page }) => {
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const panelColor = async () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--panel-bg").trim()
    );
  const lightPanel = await panelColor();

  await page.locator('.theme-option[data-theme-value="midnight"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "midnight");
  expect(await panelColor()).not.toBe(lightPanel);
  await expect(page.locator(".cbp-svg")).toHaveCount(5);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "midnight");

  await page.locator('.theme-option[data-theme-value="copper"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "copper");
});

test("renders usable responsive charts on mobile width", async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 1000 });
  await page.reload();
  await expect(page.locator(".chart-grid")).toBeVisible();
  await expect(page.locator(".cbp-svg")).toHaveCount(5);
  await expect(page.locator('[data-chart-id="grouped"] .cbp-box')).toHaveCount(9);
  await page.locator('[data-chart-id="outliers"] .cbp-outlier').first().hover();
  await expect(page.locator('[data-chart-id="outliers"] .cbp-tooltip')).toHaveAttribute(
    "data-visible",
    "true"
  );
});
