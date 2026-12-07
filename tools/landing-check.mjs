import { chromium } from "playwright";
import { mkdirSync } from "fs";

const outDir = "tools/device-check-out/landing";
mkdirSync(outDir, { recursive: true });

const widths = [375, 768, 1440];

const browser = await chromium.launch();
let anyError = false;

for (const width of widths) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", (err) => consoleErrors.push(String(err)));

  await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
  await page.waitForTimeout(1200); // deja correr la animación de entrada

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  const clientWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const overflow = scrollWidth > clientWidth;

  await page.screenshot({ path: `${outDir}/hero_${width}.png`, fullPage: false });

  console.log(`--- ${width}px ---`);
  console.log(`scrollWidth=${scrollWidth} clientWidth=${clientWidth} overflow=${overflow}`);
  if (consoleErrors.length) {
    anyError = true;
    console.log("console errors:", consoleErrors);
  } else {
    console.log("console errors: none");
  }

  await context.close();
}

// prefers-reduced-motion check
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${outDir}/hero_reduced-motion.png` });
  await context.close();
  console.log("--- reduced-motion screenshot taken ---");
}

await browser.close();
process.exit(anyError ? 1 : 0);
