import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const control = (page, name) => page.getByRole("button", { name, exact: true });
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  const failures = [];
  errors.set(page, failures);
  page.on("pageerror", (e) => failures.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") failures.push(m.text());
  });
  await page.goto("/");
});
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

test("keyboard play, pause, retry and a persisted best score", async ({
  page,
}) => {
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(page.locator("#lines")).toHaveText("03");
  await page.keyboard.press("p");
  await expect(control(page, "Resume")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.locator("#score")).toHaveText("001174");
  await page.keyboard.press("p");
  for (let i = 0; i < 22; i++) await page.keyboard.press("Space");
  await expect(control(page, "Retry")).toBeVisible();
  const best = await page.locator("#best").textContent();
  await control(page, "Retry").click();
  await expect(page.locator("#score")).toHaveText("000000");
  await page.reload();
  await expect(page.locator("#best")).toHaveText(best);
});

test("switching scenes, music and effects persists across reloads", async ({
  page,
}) => {
  for (const theme of ["Aurora Lake", "Orbit Sands"]) {
    await control(page, "Choose theme").click();
    await control(page, theme).click();
    await expect(page.locator("#world")).toHaveText(theme);
  }
  for (const name of ["Music", "Sound effects"])
    await control(page, name).click();
  await page.reload();
  await expect(page.locator("#world")).toHaveText("Orbit Sands");
  for (const name of ["Music", "Sound effects"])
    await expect(control(page, name)).toHaveAttribute("aria-pressed", "false");
});

test("accessibility on the opening screen and help dialog", async ({
  page,
}) => {
  for (const open of [false, true]) {
    if (open) await control(page, "How to play").click();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
      .analyze();
    expect(violations).toEqual([]);
  }
});

test.describe("touch", () => {
  test.use({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  test("tap controls and drag on the playfield", async ({ page }) => {
    await control(page, "Play").tap();
    await control(page, "Hard drop").tap();
    await expect(page.locator("#lines")).toHaveText("03");
    await control(page, "Hold").tap();
    const box = await page.locator("#board").boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 3;
    const score = Number(await page.locator("#score").textContent());
    await page.touchscreen.tap(x, y);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 90, { steps: 5 });
    await page.mouse.up();
    await control(page, "Pause").tap();
    await expect(control(page, "Resume")).toBeVisible();
    expect(Number(await page.locator("#score").textContent())).toBeGreaterThan(
      score,
    );
  });
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [600, 580],
    [844, 390],
    [820, 1180],
  ]) {
    test(
      "fits " + width + " by " + height + " without scrolling",
      async ({ page }) => {
        await page.setViewportSize({ width, height });
        await control(page, "Play").tap();
        expect(
          await page.evaluate(() => [
            document.documentElement.scrollWidth,
            document.documentElement.scrollHeight,
          ]),
        ).toEqual([width, height]);
        for (const name of ["Pause", "Move left", "Hold", "Hard drop"])
          await expect(control(page, name)).toBeInViewport({ ratio: 1 });
        const title = await page.locator("h1").boundingBox();
        for (const panel of [
          control(page, "Choose theme"),
          page.locator(".tools"),
        ]) {
          const box = await panel.boundingBox();
          expect(
            box.y + box.height <= title.y ||
              box.x + box.width <= title.x ||
              box.x >= title.x + title.width,
          ).toBe(true);
        }
      },
    );
  }
});
