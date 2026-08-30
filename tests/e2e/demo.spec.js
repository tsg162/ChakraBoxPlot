import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".cbp-svg")).toHaveCount(9);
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

async function expectAdaptiveDataLabels(page, chartId, boxCount) {
  const labels = page.locator(`[data-chart-id="${chartId}"] .cbp-data-label`);
  const labelCount = await labels.count();
  expect(labelCount).toBeGreaterThanOrEqual(boxCount);
  expect(labelCount).toBeLessThanOrEqual(boxCount * 5);
}

async function expectLabelsDoNotOverlap(page, chartId) {
  const overlaps = await page
    .locator(`[data-chart-id="${chartId}"] .cbp-box-label, [data-chart-id="${chartId}"] .cbp-data-label`)
    .evaluateAll((labels) => {
      const bounds = labels.map((label) => ({
        text: label.textContent,
        rect: label.getBoundingClientRect()
      }));
      const collisions = [];
      for (let first = 0; first < bounds.length; first += 1) {
        for (let second = first + 1; second < bounds.length; second += 1) {
          const a = bounds[first];
          const b = bounds[second];
          if (
            Math.min(a.rect.right, b.rect.right) > Math.max(a.rect.left, b.rect.left) &&
            Math.min(a.rect.bottom, b.rect.bottom) > Math.max(a.rect.top, b.rect.top)
          ) {
            collisions.push(`${a.text} / ${b.text}`);
          }
        }
      }
      return collisions;
    });
  expect(overlaps).toEqual([]);
}

test("renders the gallery and captures a full-page artifact", async ({ page }, testInfo) => {
  await expect(page.locator('[data-chart-id="category"] .cbp-box')).toHaveCount(4);
  await expectAdaptiveDataLabels(page, "category", 4);
  await expect(page.locator('[data-chart-id="grouped"] .cbp-box')).toHaveCount(9);
  await expectAdaptiveDataLabels(page, "grouped", 9);
  await expect(page.locator('[data-chart-id="labeled"] .cbp-box-label')).toHaveCount(6);
  await expectLabelsDoNotOverlap(page, "labeled");
  await expectAdaptiveDataLabels(page, "labeled", 6);
  await expect(page.locator('[data-chart-id="single"] .cbp-box')).toHaveCount(1);
  await expect(page.locator('[data-chart-id="single"] .cbp-box-label')).toContainText("Current week");
  await expectAdaptiveDataLabels(page, "single", 1);
  await expect(page.locator('[data-chart-id="single"] .cbp-category-tick')).toHaveCount(0);
  await expect(page.locator('[data-chart-id="single-horizontal"] .cbp-box')).toHaveCount(1);
  await expect(page.locator('[data-chart-id="single-horizontal"] .cbp-box-label')).toContainText("Checkout API");
  await expect(page.locator('[data-chart-id="single-horizontal"] .cbp-category-tick')).toHaveCount(0);
  await expectAdaptiveDataLabels(page, "single-horizontal", 1);
  await expect(page.locator('[data-chart-id="raw"] .cbp-raw-point')).toHaveCount(106);
  await expect(page.locator('[data-chart-id="raw"] .cbp-outlier')).toHaveCount(3);
  await expectAdaptiveDataLabels(page, "raw", 6);
  await expect(page.locator('[data-chart-id="horizontal"] .cbp-box')).toHaveCount(4);
  await expectAdaptiveDataLabels(page, "horizontal", 4);
  expect(await page.locator('[data-chart-id="outliers"] .cbp-outlier').count()).toBeGreaterThanOrEqual(3);
  await expectAdaptiveDataLabels(page, "outliers", 8);
  expect(await page.locator('[data-chart-id="swarm"] .cbp-outlier').count()).toBeGreaterThanOrEqual(40);
  await expectAdaptiveDataLabels(page, "swarm", 4);
  await expect(page.locator('[data-chart-id="states"] .cbp-state')).toHaveCount(3);

  await captureGalleryScreenshot(page, testInfo);
});

test("shows safe tooltips for boxes and outliers", async ({ page }) => {
  await page.locator('[data-chart-id="grouped"] .cbp-box').first().hover();
  const tooltip = page.locator('[data-chart-id="grouped"] .cbp-tooltip');
  await expect(tooltip).toHaveAttribute("data-visible", "true");
  await expect(tooltip).toContainText(/Priority|Median|Whiskers/);
  await expect(tooltip.locator(".cbp-tt-spark-area")).toHaveCount(1);
  await expect(tooltip).toContainText("KDE bandwidth");
  await expect(tooltip.locator(".cbp-tt-probe")).toHaveAttribute("data-active", "true");
  await expect(tooltip).toContainText(/percentile.*below.*above/);

  const boxBounds = await page.locator('[data-chart-id="grouped"] .cbp-box').first().boundingBox();
  await page.mouse.move(boxBounds.x + boxBounds.width / 2, boxBounds.y + 2);
  const firstReading = await tooltip.locator(".cbp-tt-probe-value").textContent();
  await page.mouse.move(
    boxBounds.x + boxBounds.width / 2,
    boxBounds.y + boxBounds.height - 2
  );
  await expect
    .poll(async () => tooltip.locator(".cbp-tt-probe-value").textContent())
    .not.toBe(firstReading);

  await page.locator('[data-chart-id="outliers"] .cbp-outlier').first().hover();
  await expect(page.locator('[data-chart-id="outliers"] .cbp-tooltip')).toContainText("Outlier");
});

test("tracks horizontal pointer position through the value axis", async ({ page }) => {
  await page.evaluate(async () => {
    const { createBoxPlot } = await import("/src/index.js");
    const target = document.createElement("div");
    target.id = "horizontal-probe-test";
    target.style.width = "min(680px, 100%)";
    document.body.append(target);
    createBoxPlot(target, {
      data: [0, 2, 4, 6, 8, 10],
      orientation: "horizontal",
      height: 180,
      valueScale: { domain: [0, 10] }
    });
  });

  const box = page.locator("#horizontal-probe-test .cbp-box");
  await box.scrollIntoViewIfNeeded();
  const bounds = await box.boundingBox();
  await page.mouse.move(bounds.x + 2, bounds.y + bounds.height / 2);
  const tooltip = page.locator("#horizontal-probe-test .cbp-tooltip");
  await expect(tooltip.locator(".cbp-tt-probe")).toHaveAttribute("data-active", "true");
  const firstReading = await tooltip.locator(".cbp-tt-probe-value").textContent();
  await page.mouse.move(bounds.x + bounds.width - 2, bounds.y + bounds.height / 2);
  await expect
    .poll(async () => tooltip.locator(".cbp-tt-probe-value").textContent())
    .not.toBe(firstReading);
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
  await expect(page.locator(".cbp-svg")).toHaveCount(9);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "midnight");

  await page.locator('.theme-option[data-theme-value="copper"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "copper");
});

test("uses theme text colors unless foreground is explicitly overridden", async ({ page }) => {
  const colors = await page.evaluate(async () => {
    const { createBoxPlot } = await import("/src/index.js");
    const mount = () => {
      const element = document.createElement("div");
      element.style.width = "500px";
      document.body.append(element);
      return element;
    };

    const legendTarget = mount();
    createBoxPlot(legendTarget, {
      data: [
        ...[1, 2, 3].map((value) => ({ category: "A", team: "North", value })),
        ...[4, 5, 6].map((value) => ({ category: "A", team: "South", value }))
      ],
      seriesKey: "team",
      theme: { colors: { text: "#ffffff" } }
    });

    const stateTarget = mount();
    createBoxPlot(stateTarget, {
      theme: { colors: { text: "#ffffff" } },
      states: { loading: { enabled: true, message: "Loading themed rows" } }
    });

    const overrideTarget = mount();
    createBoxPlot(overrideTarget, {
      data: [1, 2, 3, 4, 5],
      style: { foreground: "#123456" },
      theme: { colors: { text: "#ffffff" } }
    });

    return {
      legend: getComputedStyle(legendTarget.querySelector(".cbp-legend-item")).color,
      state: getComputedStyle(stateTarget.querySelector(".cbp-state")).color,
      override: getComputedStyle(overrideTarget.querySelector(".cbp-root")).color
    };
  });

  expect(colors).toEqual({
    legend: "rgb(255, 255, 255)",
    state: "rgb(255, 255, 255)",
    override: "rgb(18, 52, 86)"
  });
});

test("renders usable responsive charts on mobile width", async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 1000 });
  await page.reload();
  await expect(page.locator(".chart-grid")).toBeVisible();
  await expect(page.locator(".cbp-svg")).toHaveCount(9);
  await expect(page.locator('[data-chart-id="grouped"] .cbp-box')).toHaveCount(9);
  await expectLabelsDoNotOverlap(page, "labeled");
  await page.locator('[data-chart-id="outliers"] .cbp-outlier').first().hover();
  await expect(page.locator('[data-chart-id="outliers"] .cbp-tooltip')).toHaveAttribute(
    "data-visible",
    "true"
  );
});
