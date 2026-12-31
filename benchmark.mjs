// Run with node benchmark.mjs [path/to/index.html ...]. No production hooks.
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const browser = await chromium.launch({ channel: "chrome" });
const paths = process.argv.length > 2 ? process.argv.slice(2) : ["index.html"];
const samples = paths.map(() => []);
const rectangles = [];
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 688 } });
  await page.addInitScript(() => {
    let calls = 0, rectangles = 0, frame, time = 0;
    for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) {
      const proto = WebGL2RenderingContext.prototype, draw = proto[name];
      proto[name] = function (...args) {
        calls++;
        return draw.apply(this, args);
      };
    }
    // Only instrument Canvas during warm-up to avoid timing the counter itself.
    if (location.hash === "#count") {
      const canvas = CanvasRenderingContext2D.prototype, fill = canvas.fillRect;
      canvas.fillRect = function (...args) {
        rectangles++;
        return fill.apply(this, args);
      };
    }
    window.requestAnimationFrame = (f) => {
      if (!frame) window.startup = performance.now();
      frame = f;
    };
    window.tick = (n) => {
      for (let i = 0; i < n; i++) {
        calls = 0;
        frame(time += 50);
      }
      return { calls, rectangles };
    };
  });
  // Alternate builds after one warm-up per build. Time to schedule the first frame excludes GPU work.
  for (let run = 0; run < 6; run++) {
    for (const [i, path] of paths.entries()) {
      await page.goto(pathToFileURL(resolve(path)).href + (run ? "" : "#count"));
      await page.waitForFunction(() => window.startup, null, { polling: 25, timeout: 10000 });
      const result = await page.evaluate(() => {
        const { calls, rectangles } = tick(1);
        tick(1);
        window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " " }));
        const charge = tick(19).calls;
        window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", key: " " }));
        const flight = tick(16).calls;
        const impact = tick(13).calls;
        return { setupMs: Math.round(startup), rectangles, aim: calls, charge, flight, impact };
      });
      if (!run) rectangles[i] = result.rectangles;
      else samples[i].push({ ...result, rectangles: rectangles[i] });
    }
  }
  for (const [i, runs] of samples.entries()) {
    runs.sort((a, b) => a.setupMs - b.setupMs);
    console.log(paths[i], runs[2], "setup ms", runs.map(r => r.setupMs));
  }
} finally {
  await browser.close();
}
