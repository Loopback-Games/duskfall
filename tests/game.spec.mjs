import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const control = (page, name) => page.getByRole("button", { name, exact: true });
async function chooseTheme(page, name) {
  await control(page, "Choose theme").click();
  await control(page, name).click();
}
async function beginDrag(page) {
  const box = await page.locator("#board").boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 3;
  await page.mouse.move(x, y);
  await page.mouse.down();
  return { x, y };
}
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
    await chooseTheme(page, theme);
    await expect(page.locator("#world")).toHaveText(theme);
  }
  for (const name of ["Music", "Sound effects"])
    await control(page, name).click();
  await page.reload();
  await expect(page.locator("#world")).toHaveText("Orbit Sands");
  for (const name of ["Music", "Sound effects"])
    await expect(control(page, name)).toHaveAttribute("aria-pressed", "false");
});

test("resizing and switching themes preserve a paused board and resume play", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await control(page, "Play").click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("p");
  await page.setViewportSize({ width: 390, height: 844 });
  await chooseTheme(page, "Aurora Lake");
  await expect(control(page, "Resume")).toBeVisible();
  await expect(page.locator("#score")).toHaveText("000001");
  await control(page, "Resume").click();
  await page.keyboard.press("Space");
  await expect(page.locator("#score")).toHaveText("001173");
  await expect(page.locator("#lines")).toHaveText("03");
});

test("mouse clicks on the toolbar leave keyboard shortcuts available", async ({
  page,
}) => {
  await control(page, "Play").click();
  await control(page, "Music").click();
  await page.keyboard.press("Space");
  await expect(control(page, "Music")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#lines")).toHaveText("03");
  await chooseTheme(page, "Aurora Lake");
  await page.keyboard.press("Enter");
  await expect(control(page, "Pause")).toBeVisible();
});

test("keyboard navigation can still activate a focused toolbar button", async ({
  page,
}) => {
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(control(page, "Music")).toHaveAttribute("aria-pressed", "false");
  await expect(control(page, "Play")).toBeVisible();
});

test("a held soft drop keeps its cadence across a sideways tap and stops on release", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.reload();
  await page.clock.pauseAt(new Date("2026-01-01T00:00:05Z"));
  await page.keyboard.press("Enter");
  await page.keyboard.down("ArrowDown");
  await page.clock.runFor(160);
  await expect(page.locator("#score")).toHaveText("000004");
  await page.keyboard.press("ArrowRight");
  await page.clock.runFor(128);
  await page.keyboard.up("ArrowDown");
  await expect(page.locator("#score")).toHaveText("000008");
  await page.clock.runFor(160);
  await expect(page.locator("#score")).toHaveText("000008");
});

test("a drag back to its starting point is not a tap", async ({ page }) => {
  await control(page, "Play").click();
  const { x, y } = await beginDrag(page);
  await page.mouse.move(x + 50, y);
  await page.mouse.move(x, y);
  await page.mouse.up();
  await page.keyboard.press("Space");
  await expect(page.locator("#lines")).toHaveText("03");
});

test("a flick earns the same drop score as Space", async ({ page }) => {
  await control(page, "Play").click();
  const { x, y } = await beginDrag(page);
  await page.mouse.move(x, y + 120, { steps: 3 });
  await page.mouse.up();
  await expect(page.locator("#score")).toHaveText("001174");
});

test("swapping a piece cancels the previous gesture", async ({ page }) => {
  await control(page, "Play").click();
  await beginDrag(page);
  await page.keyboard.press("c");
  await page.mouse.up();
  await page.keyboard.press("Space");
  await expect(page.locator("#score")).toHaveText("000026");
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
    const score = Number(await page.locator("#score").textContent());
    await page.locator("#board").tap();
    const { x, y } = await beginDrag(page);
    await page.mouse.move(x + 40, y + 90, { steps: 5 });
    await page.mouse.up();
    await control(page, "Pause").tap();
    await expect(control(page, "Resume")).toBeVisible();
    expect(Number(await page.locator("#score").textContent())).toBeGreaterThan(
      score,
    );
  });
  test("secondary clicks cannot rotate or drop a piece", async ({ page }) => {
    await control(page, "Play").tap();
    await page.locator("#board").click({ button: "right" });
    await control(page, "Hard drop").click({ button: "right" });
    await expect(page.locator("#score")).toHaveText("000000");
    await control(page, "Hard drop").tap();
    await expect(page.locator("#lines")).toHaveText("03");
  });
  for (const [width, height] of [
    [320, 480],
    [380, 350],
    [390, 390],
    [320, 568],
    [390, 844],
    [450, 360],
    [568, 320],
    [540, 480],
    [600, 580],
    [844, 390],
    [820, 1180],
    [960, 1024],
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
        const collisions = await page
          .locator("h1, .panel:visible")
          .evaluateAll((nodes) => {
            const boxes = nodes.map((node) => ({
              label: node.id || node.getAttribute("aria-label") || node.tagName,
              bounds: node.getBoundingClientRect(),
            }));
            return boxes.flatMap(({ label, bounds: a }, i) =>
              boxes
                .slice(i + 1)
                .flatMap(({ label: other, bounds: b }) =>
                  a.left < b.right &&
                  b.left < a.right &&
                  a.top < b.bottom &&
                  b.top < a.bottom
                    ? [label + " overlaps " + other]
                    : [],
                ),
            );
          });
        expect(collisions).toEqual([]);
        const board = await page.locator("#board").boundingBox();
        expect(await page.locator("#stack").boundingBox()).toEqual(board);
      },
    );
  }
});
