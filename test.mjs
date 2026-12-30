import { chromium } from "playwright";
import assert from "node:assert/strict";
import { charge, flight, shotTime, height, perfect } from "./src/physics.js";
import {
  paneCenter,
  hitIndex,
  columns,
  rows,
  row,
  layout,
} from "./src/world.js";
assert.equal(columns, 10);
assert.equal(rows, 6);
for (let i = 0; i < columns * rows; i++) {
  const [x, y] = paneCenter(i);
  assert.equal(hitIndex(x, y), i);
  assert.equal(hitIndex(x + layout.step / 2, y), -1);
  assert.equal(hitIndex(x, y + row / 2), -1);
  assert.ok(Math.abs(height(y, flight, shotTime(perfect)) - y) < 1e-8);
  assert.ok(height(y, shotTime(0.4), shotTime(0.4)) < y - 3);
}
assert.equal(charge(1), 1);
assert.ok(charge(0.5) < perfect);
const browser = await chromium.launch({ channel: "chrome" });
const url = process.env.GAME_URL || new URL("index.html", import.meta.url).href;
try {
  const page = await browser.newPage({
    viewport: { width: 1100, height: 688 },
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err));
  // Drive the animation loop at a fixed timestep, leaving DOM and WebGL real.
  await page.addInitScript(() => {
    // A real controller can also send input to Chrome during the scripted shots.
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [],
    });
    let cb,
      t = 0;
    window.requestAnimationFrame = (f) => (cb = f);
    window.advance = (n) => {
      for (let i = 0; i < n; i++) cb((t += 50));
    };
  });
  const advance = (n) => page.evaluate((n) => window.advance(n), n);
  await page.goto(url);
  await page.waitForFunction(
    () => document.querySelector("#tip").textContent.length > 0,
    undefined,
    { polling: 100, timeout: 6000 },
  );
  await advance(2);
  const click = (selector) =>
    page.locator(selector).evaluate((el) => el.click());
  const remaining = () => page.locator("#balls").textContent();
  assert.equal(await remaining(), "50");
  assert.equal(await page.locator("#ballTotal").textContent(), " / 50");
  await click("#info");
  assert.match(
    await page.locator("dialog").textContent(),
    /50 balles.*60 vitres/,
  );
  assert.match(await page.locator("dialog").textContent(), /100 points.*300/);
  assert.equal(await page.locator("dialog").isVisible(), true);
  await click("#action");
  await click("#audio");
  const score = () => page.locator("#score").textContent();
  async function shoot(x, y, n = 19) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await advance(n);
    await page.mouse.up();
    await advance(84);
  }
  const intact = () =>
    page
      .locator("#reticle")
      .evaluate((el) => el.classList.contains("on-glass"));
  assert.ok(await intact());
  await shoot(467, 238);
  assert.equal(await score(), "00300");
  assert.equal(await intact(), false);
  await shoot(522, 277);
  assert.equal(await score(), "00425");
  assert.equal(await intact(), false);
  await shoot(522, 277);
  assert.equal(await score(), "00425");
  await shoot(578, 277, 1);
  assert.equal(await score(), "00425");
  // Include all four outermost panes at 1100 × 688.
  for (const [x, y] of [
    [302, 198],
    [798, 198],
    [305, 394],
    [795, 394],
    [357, 198],
    [413, 198],
  ])
    await shoot(x, y);
  assert.equal(await score(), "01400");
  assert.equal(await remaining(), "40");
  assert.equal(await page.locator("dialog").isVisible(), false);
  for (let i = 0; i < 8; i++) await shoot(304 + i * 54.5, 316);
  await shoot(359, 394);
  for (const y of [238, 277, 355]) {
    for (let x = 0; x < columns; x++) await shoot(304 + x * 54.5, y);
  }
  assert.equal(await remaining(), "01");
  assert.equal(await page.locator("dialog").isVisible(), false);
  await shoot(413, 394);
  assert.match(await page.locator("dialog").textContent(), /sur 50 tirs/);
  assert.equal(await page.locator("dialog").isVisible(), true);
  assert.equal(await remaining(), "00");
  await click("#action");
  await advance(1);
  assert.ok(await intact());
  assert.equal(await score(), "00000");
  assert.equal(await remaining(), "50");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await advance(1);
  await page.keyboard.down("Space");
  await advance(20);
  await page.keyboard.up("Space");
  await advance(65);
  assert.equal(await score(), "00100");
  await click("#reset");
  assert.equal(await score(), "00000");
  const client = await page.context().newCDPSession(page);
  await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: 145, y: 347 }],
  });
  await advance(19);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await advance(65);
  assert.equal(await score(), "00300");
  await click("#reset");
  await page.setViewportSize({ width: 1100, height: 688 });
  await page.waitForTimeout(100);
  await page.evaluate(() => {
    window.pad = {
      connected: true,
      id: "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)",
      mapping: "standard",
      index: 1,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [null, pad.connected ? pad : null],
    });
  });
  const control = (buttons = {}, frames = 1, axes = [0, 0]) =>
    page.evaluate(
      ({ buttons, frames, axes }) => {
        pad.axes = axes;
        pad.buttons.forEach((button, i) => {
          button.value = buttons[i] ?? 0;
          button.pressed = button.value > 0.5;
        });
        advance(frames);
      },
      { buttons, frames, axes },
    );
  const position = () =>
    page
      .locator("#reticle")
      .evaluate((el) => [parseFloat(el.style.left), parseFloat(el.style.top)]);
  const power = () => page.locator("#percent").textContent();
  await control();
  assert.match(await page.locator("#tip").textContent(), /R2/);
  const center = await position();
  await control({}, 20, [0.1, -0.1]);
  assert.deepEqual(await position(), center);
  await control({}, 4, [1, -0.5]);
  const moved = await position();
  assert.ok(moved[0] > center[0] && moved[1] < center[1]);

  // OPTIONS opens help, triangle restarts only from the menu.
  await control({ 9: 1 }, 4);
  assert.ok(await page.locator("dialog").isVisible());
  await control({ 3: 1 });
  assert.deepEqual(await position(), center);
  await control({ 7: 1 }, 10);
  assert.notEqual(await power(), "0 %");
  await control({ 7: 1, 1: 1 });
  await control({ 7: 1 }, 4);
  await control();
  assert.equal(await power(), "0 %");
  assert.equal(await remaining(), "50");
  await control({ 0: 1 }, 8);
  await page.evaluate(() => {
    pad.connected = false;
    advance(5);
  });
  assert.equal(await power(), "0 %");
  assert.doesNotMatch(await page.locator("#tip").textContent(), /R2/);
  await page.evaluate(() => {
    pad.connected = true;
  });
  await control({ 0: 1 }, 10);
  await control();
  assert.equal(await remaining(), "50");
  await control({ 7: 1 }, 10);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await control({ 7: 1 }, 10);
  await control();
  assert.equal(await power(), "0 %");
  assert.equal(await remaining(), "50");

  // Walk the entire grid in a serpentine pattern using the D-pad.
  async function step(direction) {
    await control({ [direction]: 1 });
    await control();
  }
  for (let i = 0; i < 5; i++) await step(14);
  for (let i = 0; i < 3; i++) await step(12);
  const visited = new Set();
  for (let y = 0; y < rows; y++) {
    if (y) await step(13);
    for (let x = 0; x < columns; x++) {
      if (x) await step(y % 2 ? 14 : 15);
      const [left, upper] = await position();
      assert.ok(left > 275 && left < 825 && upper > 180 && upper < 415);
      visited.add(left + "," + upper);
    }
  }
  assert.equal(visited.size, 60);
  await control({ 9: 1 });
  await control({ 3: 1 });
  await control();

  // Move one pane up and left onto a star. Test analog trigger hysteresis.
  await control({ 12: 1, 14: 1 });
  await control({ 7: 0.45 }, 17);
  await control({ 7: 0.2 }, 2);
  assert.equal(await power(), "100 %");
  await control({}, 70);
  assert.equal(await score(), "00300");
  assert.equal(await remaining(), "49");
  // Sweep the bottom five rows, skipping the first star we already hit.
  for (let i = 0; i < 3; i++) await step(14);
  for (let y = 1; y < rows; y++) {
    if (y > 1) await step(13);
    for (let x = 0; x < columns; x++) {
      if (x) await step(y % 2 ? 15 : 14);
      if (y === 1 && x === 3) continue;
      await control({ 0: 1 }, 19);
      await control({}, 70);
    }
  }
  assert.equal(await remaining(), "00");
  assert.equal(await score(), "36225");
  assert.match(await page.locator("dialog").textContent(), /50 vitres brisées sur 50 tirs/);
  assert.ok(await page.locator("dialog").isVisible());
  await control({ 0: 1 }, 10);
  await control();
  assert.equal(await remaining(), "50");
  assert.equal(await power(), "0 %");
  assert.equal(await score(), "00000");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "getGamepads", {
      value: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    });
    advance(2);
  });
  await shoot(467, 238);
  assert.equal(await score(), "00300");
  // Use native fullscreen, including a browser-initiated exit.
  const full = page.locator("#fullscreen");
  async function checkScreen(active) {
    await page.waitForFunction(
      (active) =>
        (document.fullscreenElement === document.documentElement) === active &&
        document.querySelector("#fullscreen use").getAttribute("href") ===
          (active ? "#shrink" : "#expand"),
      active,
      { polling: 50, timeout: 3500 },
    );
    assert.equal(
      await full.getAttribute("aria-label"),
      active ? "Quitter le plein écran" : "Plein écran",
    );
    assert.equal(await score(), "00300");
    assert.equal(await remaining(), "49");
  }
  async function pressButton() {
    const { x, y, width, height } = await full.boundingBox();
    await page.mouse.click(x + width / 2, y + height / 2);
  }
  const aimBefore = await position();
  await page.keyboard.down("f");
  await checkScreen(true);
  await page.keyboard.down("f");
  await page.keyboard.up("f");
  await checkScreen(true);
  await page.keyboard.press("f");
  await checkScreen(false);
  assert.deepEqual(await position(), aimBefore);
  await pressButton();
  await checkScreen(true);
  await pressButton();
  await checkScreen(false);
  await page.keyboard.press("f");
  await checkScreen(true);
  await page.evaluate(() => document.exitFullscreen());
  await checkScreen(false);
  assert.deepEqual(errors, []);
  console.log(
    "OK · Physics, 60 panes, 50-ball rounds, bonus, streak, miss, replay, keyboard, touch, simulated DualShock 4 and fullscreen",
  );
} finally {
  await browser.close();
}
